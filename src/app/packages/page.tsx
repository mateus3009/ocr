"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Tesseract from "tesseract.js";
import { parseText } from "@/lib/ocr-utils";
import {
  CameraIcon,
  UploadIcon,
  LightningBoltIcon,
  UpdateIcon,
  Cross2Icon,
  CheckIcon,
  ImageIcon,
  ReaderIcon
} from "@radix-ui/react-icons";
import EnhancedSmartInput from "@/components/EnhancedSmartInput";

interface FormData {
  building: string;
  apartment: string;
  recipient: string;
  deliverer: string;
  code: string;
  description: string;
}

interface CapturedImage {
  id: string;
  url: string;
  type: "camera" | "upload";
  timestamp: number;
}

export default function PackagesPage() {
  // --- State ---
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Camera
  const [isStreamActive, setIsStreamActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [hasTorch, setHasTorch] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [images, setImages] = useState<CapturedImage[]>([]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  // OCR & Data
  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrContext, setOcrContext] = useState<Set<string>>(new Set());
  const [formData, setFormData] = useState<FormData>({
    building: "",
    apartment: "",
    recipient: "",
    deliverer: "",
    code: "",
    description: "",
  });

  // --- Camera Logic ---

  const initCamera = useCallback(async () => {
    if (videoRef.current?.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach(t => t.stop());
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsStreamActive(true);
      }

      // Check Torch capability
      const track = stream.getVideoTracks()[0];
      const caps = track.getCapabilities();
      // @ts-ignore - 'torch' is not in standard TS lib yet
      if (caps.torch) {
        setHasTorch(true);
      } else {
        setHasTorch(false);
        setIsTorchOn(false);
      }

    } catch (err) {
      console.error("Camera Error:", err);
      alert("Camera access denied or not available.");
    }
  }, [facingMode]);

  // Start camera on mount
  useEffect(() => {
    initCamera();
    return () => {
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    };
  }, [initCamera]);

  const toggleTorch = async () => {
    if (!videoRef.current?.srcObject || !hasTorch) return;
    const track = (videoRef.current.srcObject as MediaStream).getVideoTracks()[0];
    try {
      // @ts-ignore
      await track.applyConstraints({ advanced: [{ torch: !isTorchOn }] });
      setIsTorchOn(!isTorchOn);
    } catch (e) {
      console.error("Torch toggle failed", e);
    }
  };

  const switchCamera = () => {
    setFacingMode(prev => prev === "environment" ? "user" : "environment");
    setIsTorchOn(false);
  };

  const takePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const vid = videoRef.current;
      const cvs = canvasRef.current;
      cvs.width = vid.videoWidth;
      cvs.height = vid.videoHeight;
      const ctx = cvs.getContext('2d');
      if (ctx) {
        ctx.drawImage(vid, 0, 0);
        const url = cvs.toDataURL('image/jpeg', 0.9);
        const newImage: CapturedImage = {
          id: `camera-${Date.now()}`,
          url,
          type: "camera",
          timestamp: Date.now()
        };
        setImages(prev => [...prev, newImage]);

        // Process the captured image for OCR
        processImageForOCR(url);
      }
    }
  };

  // --- Image Upload ---

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const url = event.target?.result as string;
        const newImage: CapturedImage = {
          id: `upload-${Date.now()}-${Math.random()}`,
          url,
          type: "upload",
          timestamp: Date.now()
        };
        setImages(prev => [...prev, newImage]);

        // Process uploaded image for OCR
        processImageForOCR(url);
      };
      reader.readAsDataURL(file);
    });

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeImage = (id: string) => {
    setImages(prev => prev.filter(img => img.id !== id));
    if (selectedImage === id) {
      setSelectedImage(null);
    }
  };

  // --- OCR Processing ---

  const processImageForOCR = async (imageUrl: string) => {
    try {
      const result = await Tesseract.recognize(imageUrl, "eng", {
        logger: () => {}
      });

      const text = result.data.text;

      // Update OCR context
      if (text.length > 5) {
        const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 2);
        setOcrContext(prev => {
          const next = new Set(prev);
          lines.forEach(l => next.add(l));
          return next;
        });
      }

      // Auto-fill logic
      const extracted = parseText(text);
      setFormData(prev => {
        const next = { ...prev };
        if (extracted.building && !prev.building) {
          next.building = extracted.building;
        }
        if (extracted.apartment && !prev.apartment) {
          next.apartment = extracted.apartment;
        }
        if (extracted.name && !prev.recipient) {
          next.recipient = extracted.name;
        }
        return next;
      });
    } catch (e) {
      console.error("OCR Error", e);
    }
  };

  // --- Background OCR Loop (Real-time camera OCR) ---

  const processFrame = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !isStreamActive || isProcessing) return;

    setIsProcessing(true);
    try {
      const vid = videoRef.current;
      const cvs = canvasRef.current;
      const ctx = cvs.getContext('2d');

      if (vid.readyState === vid.HAVE_ENOUGH_DATA && ctx) {
        const scale = 0.5;
        cvs.width = vid.videoWidth * scale;
        cvs.height = vid.videoHeight * scale;
        ctx.drawImage(vid, 0, 0, cvs.width, cvs.height);

        const result = await Tesseract.recognize(cvs, "eng", {
          logger: () => {}
        });

        const text = result.data.text;

        // Update Buffer
        if (text.length > 5) {
          const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 2);
          setOcrContext(prev => {
            const next = new Set(prev);
            lines.forEach(l => next.add(l));
            return next;
          });
        }

        // Auto-fill Logic
        const extracted = parseText(text);
        setFormData(prev => {
          const next = { ...prev };
          if (extracted.building && !prev.building) {
            next.building = extracted.building;
          }
          if (extracted.apartment && !prev.apartment) {
            next.apartment = extracted.apartment;
          }
          return next;
        });
      }
    } catch (e) {
      console.error("OCR Error", e);
    } finally {
      setIsProcessing(false);
    }
  }, [isStreamActive, isProcessing]);

  // Trigger Loop
  useEffect(() => {
    const id = setInterval(processFrame, 1500);
    return () => clearInterval(id);
  }, [processFrame]);

  // --- Submit Handler ---

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    if (!formData.building || !formData.apartment) {
      alert("Please fill in Building and Apartment fields");
      return;
    }

    // Here you would typically send the data to your backend
    console.log("Submitting package data:", {
      ...formData,
      images: images.map(img => ({ id: img.id, type: img.type }))
    });

    alert(`Package saved!\nBuilding: ${formData.building}\nApartment: ${formData.apartment}\nImages: ${images.length}`);
  };

  // --- Render ---

  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-gray-50 to-gray-100">

      {/* TOP: Camera Viewport */}
      <div className="relative w-full bg-black flex-shrink-0" style={{ height: "40vh", minHeight: "280px" }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Camera Overlays */}
        <div className="absolute inset-0 flex flex-col">
          {/* Top Bar */}
          <div className="flex justify-between items-start p-4">
            <div className="flex items-center gap-2">
              <div className={`px-3 py-1.5 rounded-full backdrop-blur-md transition-all ${
                isProcessing
                  ? 'bg-blue-500/90 text-white'
                  : 'bg-black/60 text-gray-200'
              }`}>
                <div className="flex items-center gap-2 text-xs font-medium">
                  {isProcessing ? (
                    <>
                      <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                      Scanning...
                    </>
                  ) : (
                    <>
                      <ReaderIcon className="w-3 h-3" />
                      Ready
                    </>
                  )}
                </div>
              </div>
              <div className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md text-gray-200 text-xs font-medium">
                {ocrContext.size} lines
              </div>
            </div>

            <div className="flex gap-2">
              {hasTorch && (
                <button
                  onClick={toggleTorch}
                  className={`p-3 rounded-full backdrop-blur-md transition-all shadow-lg ${
                    isTorchOn
                      ? 'bg-yellow-400 text-gray-900'
                      : 'bg-black/60 text-white hover:bg-black/70'
                  }`}
                  aria-label="Toggle flash"
                >
                  <LightningBoltIcon className="w-5 h-5" />
                </button>
              )}
              <button
                onClick={switchCamera}
                className="p-3 rounded-full bg-black/60 text-white backdrop-blur-md hover:bg-black/70 transition-all shadow-lg"
                aria-label="Switch camera"
              >
                <UpdateIcon className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Bottom Controls */}
          <div className="mt-auto p-6 flex items-end justify-between">
            {/* Photo Gallery Preview */}
            <div className="flex gap-2 overflow-x-auto max-w-[120px] pb-2">
              {images.slice(-3).reverse().map((img) => (
                <div
                  key={img.id}
                  className="relative flex-shrink-0 cursor-pointer group"
                  onClick={() => setSelectedImage(img.id)}
                >
                  <img
                    src={img.url}
                    className="h-14 w-14 object-cover rounded-lg border-2 border-white/80 shadow-lg group-hover:border-blue-400 transition-all"
                    alt="Capture"
                  />
                  {img.type === "upload" && (
                    <div className="absolute top-0 right-0 -mt-1 -mr-1 bg-blue-500 rounded-full p-0.5">
                      <UploadIcon className="w-2.5 h-2.5 text-white" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Center Controls */}
            <div className="flex flex-col items-center gap-3">
              {/* Shutter Button */}
              <button
                onClick={takePhoto}
                className="h-16 w-16 rounded-full bg-white border-4 border-gray-300 shadow-xl active:scale-95 transition-transform flex items-center justify-center hover:border-blue-400"
                aria-label="Take photo"
              >
                <CameraIcon className="w-6 h-6 text-gray-700" />
              </button>

              {/* Upload Button */}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-full bg-white/90 backdrop-blur-md text-gray-700 text-xs font-medium shadow-lg hover:bg-white transition-all flex items-center gap-2"
                aria-label="Upload image"
              >
                <UploadIcon className="w-4 h-4" />
                Upload
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            {/* Right Spacer */}
            <div className="w-[120px] flex justify-end">
              {images.length > 0 && (
                <div className="px-3 py-2 rounded-full bg-blue-500 text-white text-xs font-bold shadow-lg">
                  {images.length} {images.length === 1 ? 'photo' : 'photos'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM: Form (Scrollable) */}
      <div className="flex-1 overflow-y-auto bg-white rounded-t-3xl -mt-6 relative z-10 shadow-[0_-4px_30px_rgba(0,0,0,0.1)]">
        <form onSubmit={handleSubmit} className="p-6 space-y-6 pb-32">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 pb-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Package Registration</h1>
              <p className="text-sm text-gray-500 mt-1">Fill in the package details below</p>
            </div>
            <ImageIcon className="w-8 h-8 text-gray-400" />
          </div>

          {/* Main Required Fields */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <EnhancedSmartInput
                label="Building"
                required
                value={formData.building}
                onChange={v => setFormData({...formData, building: v})}
                ocrContext={ocrContext}
                placeholder="e.g., Tower A"
              />
              <EnhancedSmartInput
                label="Apartment"
                required
                value={formData.apartment}
                onChange={v => setFormData({...formData, apartment: v})}
                ocrContext={ocrContext}
                placeholder="e.g., 301"
              />
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
              <div className="bg-blue-500 rounded-full p-1.5 mt-0.5">
                <ReaderIcon className="w-4 h-4 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-blue-900 mb-1">Smart OCR Active</h3>
                <p className="text-xs text-blue-700">
                  Point the camera at the package label. The system will automatically recognize and suggest text as you type.
                </p>
              </div>
            </div>
          </div>

          {/* Optional Fields */}
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wider">Additional Information (Optional)</h2>

            <EnhancedSmartInput
              label="Recipient Name (Destinatário)"
              value={formData.recipient}
              onChange={v => setFormData({...formData, recipient: v})}
              ocrContext={ocrContext}
              placeholder="Start typing the recipient's name..."
            />

            <EnhancedSmartInput
              label="Deliverer Name"
              value={formData.deliverer}
              onChange={v => setFormData({...formData, deliverer: v})}
              ocrContext={ocrContext}
              placeholder="Name of the person who delivered"
            />

            <EnhancedSmartInput
              label="Order / Package Code"
              value={formData.code}
              onChange={v => setFormData({...formData, code: v})}
              ocrContext={ocrContext}
              placeholder="Tracking number or order ID"
            />

            <div className="space-y-2">
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                Description
              </label>
              <textarea
                className="w-full p-4 bg-gray-50 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
                rows={4}
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                placeholder="Any damage, special instructions, or additional notes..."
              />
            </div>
          </div>

          {/* Image Gallery */}
          {images.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wider">
                Attached Images ({images.length})
              </h2>
              <div className="grid grid-cols-3 gap-3">
                {images.map((img) => (
                  <div key={img.id} className="relative group">
                    <img
                      src={img.url}
                      className={`w-full aspect-square object-cover rounded-lg border-2 transition-all cursor-pointer ${
                        selectedImage === img.id
                          ? 'border-blue-500 ring-2 ring-blue-200'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                      onClick={() => setSelectedImage(selectedImage === img.id ? null : img.id)}
                      alt={`${img.type} image`}
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      className="absolute top-1 right-1 p-1.5 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg hover:bg-red-600"
                      aria-label="Remove image"
                    >
                      <Cross2Icon className="w-3 h-3" />
                    </button>
                    <div className="absolute bottom-1 left-1 px-2 py-0.5 bg-black/60 text-white text-[10px] rounded-full backdrop-blur-sm">
                      {img.type === "camera" ? "📷" : "📁"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            className="w-full py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white font-bold rounded-xl shadow-lg hover:shadow-xl active:scale-[0.99] transition-all flex items-center justify-center gap-2 text-base"
          >
            <CheckIcon className="w-5 h-5" />
            Save Package
          </button>
        </form>
      </div>

      {/* Image Preview Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedImage(null)}
        >
          <div className="relative max-w-4xl w-full">
            <button
              onClick={() => setSelectedImage(null)}
              className="absolute top-4 right-4 p-3 bg-white/10 backdrop-blur-md text-white rounded-full hover:bg-white/20 transition-all"
            >
              <Cross2Icon className="w-6 h-6" />
            </button>
            <img
              src={images.find(img => img.id === selectedImage)?.url}
              className="w-full h-auto max-h-[90vh] object-contain rounded-lg"
              alt="Preview"
            />
          </div>
        </div>
      )}
    </div>
  );
}

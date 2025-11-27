"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Tesseract from "tesseract.js";
import { parseText } from "@/lib/ocr-utils";
import SmartInput from "@/components/SmartInput";

interface FormData {
  building: string;
  apartment: string;
  recipient: string;
  deliverer: string;
  code: string;
  description: string;
}

export default function ProductionPage() {
  // --- State ---
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Camera
  const [isStreamActive, setIsStreamActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [hasTorch, setHasTorch] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);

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
            // Request high resolution for better OCR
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
      setIsTorchOn(false); // Torch usually resets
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
              const url = cvs.toDataURL('image/jpeg');
              setPhotos(prev => [...prev, url]);
          }
      }
  };

  // --- Background OCR Loop ---

  const processFrame = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !isStreamActive || isProcessing) return;

    setIsProcessing(true);
    try {
        const vid = videoRef.current;
        const cvs = canvasRef.current;
        const ctx = cvs.getContext('2d');

        if (vid.readyState === vid.HAVE_ENOUGH_DATA && ctx) {
            // Use a smaller resolution for real-time OCR to save battery/CPU
            // Maintain aspect ratio
            const scale = 0.5; 
            cvs.width = vid.videoWidth * scale;
            cvs.height = vid.videoHeight * scale;
            ctx.drawImage(vid, 0, 0, cvs.width, cvs.height);

            const result = await Tesseract.recognize(cvs, "eng", {
                logger: () => {} // Silence logger for background
            });

            const text = result.data.text;
            
            // 1. Update Buffer (Fuzzy Search Context)
            if (text.length > 5) {
                const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 2);
                setOcrContext(prev => {
                    const next = new Set(prev);
                    lines.forEach(l => next.add(l));
                    return next;
                });
            }

            // 2. Auto-fill Logic
            const extracted = parseText(text);
            setFormData(prev => {
                const next = { ...prev };
                let changed = false;

                // Only auto-fill if currently empty to avoid fighting the user
                if (extracted.building && !prev.building) {
                    next.building = extracted.building;
                    changed = true;
                }
                if (extracted.apartment && !prev.apartment) {
                    next.apartment = extracted.apartment;
                    changed = true;
                }
                // Optional: Auto-fill name if confident?
                // if (extracted.name && !prev.recipient) { ... }

                return changed ? next : prev;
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
      const id = setInterval(processFrame, 1500); // Run every 1.5s
      return () => clearInterval(id);
  }, [processFrame]);


  // --- Render ---

  return (
    <div className="flex flex-col h-screen bg-gray-100">
      
      {/* TOP: Camera Viewport (Fixed Height) */}
      <div className="relative w-full bg-black flex-shrink-0" style={{ height: "35vh", minHeight: "250px" }}>
        <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Overlays */}
        <div className="absolute inset-0 p-4 flex flex-col justify-between pointer-events-none">
            {/* Top Controls */}
            <div className="flex justify-between items-start pointer-events-auto">
                <div className="bg-black/50 text-white text-[10px] px-2 py-1 rounded-full backdrop-blur-sm">
                    {isProcessing ? "Scanning..." : "Ready"}
                </div>
                <div className="flex gap-2">
                    {hasTorch && (
                        <button onClick={toggleTorch} className={`p-2 rounded-full backdrop-blur-sm transition ${isTorchOn ? 'bg-yellow-400 text-black' : 'bg-black/50 text-white'}`}>
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                        </button>
                    )}
                    <button onClick={switchCamera} className="p-2 rounded-full bg-black/50 text-white backdrop-blur-sm">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                    </button>
                </div>
            </div>

            {/* Bottom Controls */}
            <div className="flex items-center justify-center gap-4 pointer-events-auto">
                {/* Photo Strip */}
                <div className="flex-1 flex gap-2 overflow-x-auto max-w-[100px] no-scrollbar">
                    {photos.map((src, i) => (
                        <img key={i} src={src} className="h-12 w-12 object-cover rounded-md border border-white/50" alt="Capture" />
                    ))}
                </div>

                {/* Shutter */}
                <button 
                    onClick={takePhoto}
                    className="h-16 w-16 rounded-full bg-white border-4 border-gray-300 shadow-lg active:scale-95 transition-transform flex-shrink-0"
                />
                
                {/* Spacer for balance */}
                <div className="flex-1"></div>
            </div>
        </div>
      </div>

      {/* BOTTOM: Form (Scrollable) */}
      <div className="flex-1 overflow-y-auto bg-white rounded-t-2xl -mt-4 relative z-10 shadow-[0_-4px_20px_rgba(0,0,0,0.1)]">
        <div className="p-6 space-y-6 pb-32">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-800">Package Details</h2>
                <div className="text-xs text-gray-500">
                    {ocrContext.size} lines detected
                </div>
            </div>

            {/* Main Required Fields */}
            <div className="grid grid-cols-2 gap-4">
                <SmartInput 
                    label="Building" 
                    required 
                    value={formData.building} 
                    onChange={v => setFormData({...formData, building: v})}
                    ocrContext={ocrContext}
                    placeholder="e.g. 18"
                />
                <SmartInput 
                    label="Apartment" 
                    required 
                    value={formData.apartment} 
                    onChange={v => setFormData({...formData, apartment: v})}
                    ocrContext={ocrContext}
                    placeholder="e.g. 101"
                />
            </div>

            <hr className="border-gray-100" />

            {/* Optional Fields */}
            <div className="space-y-4">
                <SmartInput 
                    label="Recipient (Destinatário)" 
                    value={formData.recipient} 
                    onChange={v => setFormData({...formData, recipient: v})}
                    ocrContext={ocrContext}
                    placeholder="Start typing name..."
                />
                
                <SmartInput 
                    label="Package Code" 
                    value={formData.code} 
                    onChange={v => setFormData({...formData, code: v})}
                    ocrContext={ocrContext}
                    placeholder="Tracking or Order ID"
                />

                <SmartInput 
                    label="Deliverer Name" 
                    value={formData.deliverer} 
                    onChange={v => setFormData({...formData, deliverer: v})}
                    ocrContext={ocrContext}
                    placeholder="Who delivered it?"
                />

                <div className="mb-4">
                    <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
                        Description
                    </label>
                    <textarea 
                        className="w-full p-3 bg-gray-50 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                        rows={3}
                        value={formData.description}
                        onChange={e => setFormData({...formData, description: e.target.value})}
                        placeholder="Any damage? Special instructions?"
                    />
                </div>
            </div>

            {/* Submit Action */}
            <button className="w-full py-4 bg-gray-900 text-white font-bold rounded-xl shadow-lg active:scale-[0.98] transition-transform">
                Save Package ({photos.length} photos)
            </button>
        </div>
      </div>
    </div>
  );
}

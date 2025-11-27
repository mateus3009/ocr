"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Tesseract from "tesseract.js";
import { getSuggestions } from "@/lib/ocr-utils";

export default function LiveScanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [isStreamActive, setIsStreamActive] = useState(false);
  const [scannedLines, setScannedLines] = useState<Set<string>>(new Set()); // New: Store unique lines
  const [isProcessing, setIsProcessing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);

  const rawText = Array.from(scannedLines).join("\n"); // Derived state

  // --- Camera Logic ---

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }, // Prefer back camera
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsStreamActive(true);
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      alert("Could not access camera. Please allow permissions.");
    }
  };

  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
      setIsStreamActive(false);
    }
  }, []);

  const clearText = () => {
    setScannedLines(new Set());
    setSearchQuery("");
  };

  // --- OCR Loop ---

  const processFrame = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !isStreamActive) return;
    if (isProcessing) return; // Drop frame if busy

    setIsProcessing(true);

    try {
      // 1. Draw video frame to canvas
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      
      if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // 2. Run Tesseract on the canvas
        const result = await Tesseract.recognize(canvas, "por+eng", {
          logger: (m) => {}
        });
        
        const newText = result.data.text;
        if (newText && newText.trim().length > 3) {
             // Add unique lines only
             const lines = newText.split("\n").map(l => l.trim()).filter(l => l.length > 3);
             setScannedLines(prev => {
                 const next = new Set(prev);
                 lines.forEach(line => next.add(line));
                 return next;
             });
        }
      }
    } catch (err) {
      console.error("OCR Loop Error:", err);
    } finally {
      setIsProcessing(false);
    }
  }, [isStreamActive, isProcessing]);

  // --- Effects ---

  // Loop Trigger
  useEffect(() => {
    let intervalId: NodeJS.Timeout;
    if (isStreamActive) {
      // Try to scan every 500ms (or slower if processing takes longer)
      intervalId = setInterval(() => {
         processFrame();
      }, 1000);
    }
    return () => clearInterval(intervalId);
  }, [isStreamActive, processFrame]);

  // Search Suggestions
  useEffect(() => {
    if (rawText && searchQuery) {
        setSuggestions(getSuggestions(rawText, searchQuery));
    } else {
        setSuggestions([]);
    }
  }, [rawText, searchQuery]);

  // Cleanup on unmount
  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);


  // --- Handlers ---

  const handleSuggestionClick = (suggestion: string) => {
    const words = searchQuery.split(" ");
    words.pop(); // Remove partial word
    words.push(suggestion);
    setSearchQuery(words.join(" ") + " "); // Add space for next word
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {/* Top Bar */}
      <div className="bg-white p-4 shadow-sm flex justify-between items-center z-10">
        <h1 className="font-bold text-gray-800">Live Scanner</h1>
        <button 
          onClick={isStreamActive ? stopCamera : startCamera}
          className={`px-4 py-2 rounded-full text-sm font-semibold text-white transition-colors ${
             isStreamActive ? 'bg-red-500 hover:bg-red-600' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isStreamActive ? "Stop Camera" : "Start Camera"}
        </button>
      </div>

      {/* Camera Viewport */}
      <div className="relative bg-black flex-grow flex items-center justify-center overflow-hidden">
        {!isStreamActive && (
            <p className="text-gray-400 p-4 text-center">
                Camera is stopped. Tap "Start Camera" to begin scanning.
            </p>
        )}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`max-w-full max-h-full object-contain ${!isStreamActive ? 'hidden' : ''}`}
        />
        {/* Hidden canvas for frame capture */}
        <canvas ref={canvasRef} className="hidden" />
        
        {/* Processing Indicator Overlay */}
        {isProcessing && isStreamActive && (
            <div className="absolute top-4 right-4 bg-black/50 text-white text-xs px-2 py-1 rounded-full animate-pulse">
                Scanning...
            </div>
        )}
      </div>

      {/* Bottom Sheet: Results & Search */}
      <div className="bg-white p-6 border-t border-gray-200 shadow-lg rounded-t-2xl -mt-4 z-20">
        
        {/* Search Input */}
        <div className="mb-6">
           <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
             Fuzzy Search
           </label>
           <div className="relative">
               <input 
                 type="text"
                 value={searchQuery}
                 onChange={(e) => setSearchQuery(e.target.value)}
                 placeholder="Type to find (e.g. 'Eve')..."
                 className="w-full bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-3"
               />
               {/* Suggestions Chips */}
               {suggestions.length > 0 && (
                   <div className="absolute top-full left-0 right-0 mt-2 flex flex-wrap gap-2 p-2 bg-white shadow-lg rounded-lg border border-gray-100 z-50">
                       {suggestions.map((s, i) => (
                           <button
                             key={i}
                             onClick={() => handleSuggestionClick(s)}
                             className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold hover:bg-blue-200"
                           >
                             {s}
                           </button>
                       ))}
                   </div>
               )}
           </div>
        </div>

        {/* Raw Text Preview */}
        <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex justify-between items-center">
                <div className="flex gap-2 items-center">
                    <span>Detected Text</span>
                    <span className="text-gray-400 font-normal normal-case text-[10px]">({scannedLines.size} lines)</span>
                </div>
                <button 
                   onClick={clearText}
                   className="text-xs text-red-600 hover:text-red-800 font-medium"
                >
                   Clear
                </button>
            </label>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200 h-32 overflow-y-auto">
                <pre className="text-[10px] text-gray-600 whitespace-pre-wrap font-mono leading-relaxed">
                    {rawText || "Point camera at text..."}
                </pre>
            </div>
        </div>

      </div>
    </div>
  );
}

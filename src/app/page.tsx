"use client";

import { useState, useRef, ChangeEvent } from "react";
import Link from "next/link";
import Tesseract from "tesseract.js";
import { StrategyResult } from "@/types";
import { extractBoxes, parseText, getSuggestions } from "@/lib/ocr-utils";
import OverlayCanvas from "@/components/OverlayCanvas";

// Initial State
const INITIAL_STRATEGIES: StrategyResult[] = [
  {
    id: "basic-eng",
    name: "Tesseract (English)",
    color: "#ef4444", // Red
    status: "idle",
    searchQuery: "",
  },
  {
    id: "basic-por",
    name: "Tesseract (Portuguese)",
    color: "#10b981", // Green
    status: "idle",
    searchQuery: "",
  },
  {
    id: "legacy-eng",
    name: "Tesseract (Legacy/LSTM)",
    color: "#3b82f6", // Blue
    status: "idle",
    searchQuery: "",
  },
];

export default function PackageScanner() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [strategies, setStrategies] = useState<StrategyResult[]>(INITIAL_STRATEGIES);
  const imageRef = useRef<HTMLImageElement>(null);

  // --- Handlers ---

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const url = URL.createObjectURL(file);
      setImageSrc(url);

      // Reset strategies
      setStrategies((prev) =>
        prev.map((s) => ({
          ...s,
          status: "idle",
          duration: undefined,
          rawText: undefined,
          extractedData: undefined,
          boxes: undefined,
          searchQuery: "",
        }))
      );
    }
  };

  const handleSearchChange = (id: string, query: string) => {
    setStrategies((prev) =>
      prev.map((s) => (s.id === id ? { ...s, searchQuery: query } : s))
    );
  };

  const acceptSuggestion = (id: string, suggestion: string) => {
    setStrategies((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;

        const currentQuery = s.searchQuery || "";
        const words = currentQuery.split(" ");
        // Replace last word with suggestion
        words.pop();
        words.push(suggestion);

        return { ...s, searchQuery: words.join(" ") + " " }; // Add space for next word
      })
    );
  };

  // --- OCR Execution ---

  const executeOCR = async (strategyId: string) => {
    if (!imageSrc) return;

    // Update status to running
    setStrategies((prev) =>
      prev.map((s) => (s.id === strategyId ? { ...s, status: "running" } : s))
    );

    try {
      const start = performance.now();
      let resultData: any = {};
      let rawText = "";
      let boxes: any[] = [];

      // Tesseract logic
      let result: Tesseract.RecognizeResult;
      if (strategyId === "basic-eng") {
          result = await Tesseract.recognize(imageSrc, "eng");
      } else if (strategyId === "basic-por") {
          result = await Tesseract.recognize(imageSrc, "por");
      } else {
          result = await Tesseract.recognize(imageSrc, "eng", {
          // @ts-ignore
          tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
          });
      }
      
      resultData = result.data;
      rawText = result.data.text;
      boxes = extractBoxes(result.data);

      const end = performance.now();
      const extractedData = parseText(rawText);

      setStrategies((prev) =>
        prev.map((s) =>
          s.id === strategyId
            ? {
                ...s,
                status: "completed",
                duration: end - start,
                rawText: rawText,
                extractedData,
                boxes,
              }
            : s
        )
      );
    } catch (error) {
      console.error(`Strategy ${strategyId} failed:`, error);
      setStrategies((prev) =>
        prev.map((s) => (s.id === strategyId ? { ...s, status: "failed" } : s))
      );
    }
  };

  const runAllStrategies = () => {
    // Execute all in parallel or sequence. Parallel is fine for Tesseract.js workers usually.
    // To avoid UI freezing with heavy workers, standard Tesseract.js handles workers internally.
    INITIAL_STRATEGIES.forEach((s) => executeOCR(s.id));
  };

  // --- Rendering ---

  return (
    <main className="min-h-screen bg-gray-50 p-6 font-sans text-gray-900">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">
            Package Tag Scanner
          </h1>
          <p className="mt-2 text-gray-600">
            Compare OCR strategies for extracting delivery info.
          </p>
          <div className="mt-4">
            <Link
              href="/scanner"
              className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              Try Live Scanner
            </Link>
            <Link
              href="/production"
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-full hover:bg-emerald-700 transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              Production Prototype
            </Link>
            <Link
              href="/packages"
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-full hover:bg-blue-700 transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
              Package Manager (New!)
            </Link>
          </div>
        </div>

        {/* Input Section */}
        <div className="rounded-xl bg-white p-6 shadow-sm border border-gray-200 text-center">
          <label className="block w-full cursor-pointer rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 p-10 hover:bg-gray-100 transition">
            <div className="flex flex-col items-center justify-center gap-2">
              <svg
                className="h-10 w-10 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
              <span className="text-sm font-medium text-gray-600">
                Take a photo or upload an image
              </span>
            </div>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        {/* Main Workspace */}
        {imageSrc && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            {/* Left: Visualizer */}
            <div className="space-y-4">
              <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-black shadow-sm">
                {/* The Image */}
                <img
                  ref={imageRef}
                  src={imageSrc}
                  alt="Scan Target"
                  className="w-full object-contain"
                  style={{ maxHeight: "600px" }}
                />

                {/* Overlays */}
                <OverlayCanvas imageRef={imageRef} strategies={strategies} />
              </div>

              <button
                onClick={runAllStrategies}
                className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white shadow-md hover:bg-blue-700 transition active:scale-95"
              >
                Run Analysis
              </button>
            </div>

            {/* Right: Results Comparison */}
            <div className="space-y-6">
              {strategies.map((strategy) => (
                <div
                  key={strategy.id}
                  className={`overflow-hidden rounded-xl border shadow-sm transition-all ${
                    strategy.status === "running"
                      ? "border-blue-300 bg-blue-50"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  {/* Strategy Header */}
                  <div
                    className="flex items-center justify-between border-b px-4 py-3"
                    style={{ borderLeft: `4px solid ${strategy.color}` }}
                  >
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">
                        {strategy.name}
                      </h3>
                      {strategy.status === "running" && (
                        <span className="animate-pulse text-xs font-medium text-blue-600">
                          Processing...
                        </span>
                      )}
                      {strategy.status === "completed" && (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                          {strategy.duration?.toFixed(0)}ms
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Strategy Content */}
                  <div className="p-4">
                    {strategy.status === "idle" && (
                      <p className="text-sm text-gray-400 italic">
                        Waiting to run...
                      </p>
                    )}

                    {strategy.status === "completed" && strategy.extractedData && (
                      <div className="space-y-4">
                        {/* Form Data Preview */}
                        <div className="grid grid-cols-2 gap-4 rounded-lg bg-gray-50 p-3 text-sm">
                          <div>
                            <span className="block text-xs text-gray-500 uppercase tracking-wider">
                              Name
                            </span>
                            <span className="font-medium text-gray-900">
                              {strategy.extractedData.name || "-"}
                            </span>
                          </div>
                          <div>
                            <span className="block text-xs text-gray-500 uppercase tracking-wider">
                              Apartment
                            </span>
                            <span className="font-medium text-gray-900">
                              {strategy.extractedData.apartment || "-"}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="block text-xs text-gray-500 uppercase tracking-wider">
                              Building
                            </span>
                            <span className="font-medium text-gray-900">
                              {strategy.extractedData.building || "-"}
                            </span>
                          </div>
                        </div>

                        {/* Raw Text Toggle */}
                        <details className="group">
                          <summary className="cursor-pointer text-xs font-medium text-gray-500 hover:text-gray-700">
                            Show Raw OCR Text
                          </summary>
                          <pre className="mt-2 max-h-32 overflow-auto rounded bg-gray-100 p-2 text-[10px] text-gray-700 whitespace-pre-wrap">
                            {strategy.rawText}
                          </pre>
                        </details>

                        {/* Smart Search / Fuzzy Finder */}
                        <div className="pt-4 border-t border-gray-100">
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            Smart Search (Fuzzy Find)
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="Type to find words (e.g. 'Eve')..."
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                              value={strategy.searchQuery || ""}
                              onChange={(e) =>
                                handleSearchChange(strategy.id, e.target.value)
                              }
                            />

                            {/* Suggestions */}
                            {strategy.searchQuery && (
                              <div className="mt-1 flex flex-wrap gap-2">
                                {getSuggestions(
                                  strategy.rawText || "",
                                  strategy.searchQuery
                                ).map((suggestion, idx) => (
                                  <button
                                    key={idx}
                                    onClick={() =>
                                      acceptSuggestion(strategy.id, suggestion)
                                    }
                                    className="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-200 transition-colors"
                                  >
                                    {suggestion}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

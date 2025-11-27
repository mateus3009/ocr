import { useState, useEffect, useRef } from "react";
import { getSuggestions } from "@/lib/ocr-utils";
import { MagnifyingGlassIcon, LightningBoltIcon } from "@radix-ui/react-icons";

interface EnhancedSmartInputProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  ocrContext: Set<string>;
  required?: boolean;
  placeholder?: string;
}

export default function EnhancedSmartInput({
  label,
  value,
  onChange,
  ocrContext,
  required,
  placeholder,
}: EnhancedSmartInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Update suggestions when value or context changes
  useEffect(() => {
    if (isFocused && ocrContext.size > 0) {
      // Create a massive string from the context to search against
      const contextText = Array.from(ocrContext).join(" ");

      if (value.trim()) {
        const newSuggestions = getSuggestions(contextText, value);
        setSuggestions(newSuggestions);
      } else {
        // When empty, show some common words from OCR context
        const words = contextText.split(/\s+/)
          .map(w => w.replace(/[.,:;()\[\]]/g, ''))
          .filter(w => w.length > 2);
        const uniqueWords = Array.from(new Set(words)).slice(0, 5);
        setSuggestions(uniqueWords);
      }
    } else {
      setSuggestions([]);
    }
  }, [value, ocrContext, isFocused]);

  const handleSuggestionClick = (suggestion: string) => {
    const words = value.split(" ");

    // If we are typing a new word (trailing space), just append.
    // If we are in the middle of a word, replace the partial word.
    if (value.endsWith(" ")) {
      onChange(value + suggestion + " ");
    } else {
      words.pop();
      words.push(suggestion);
      onChange(words.join(" ") + " ");
    }

    // Keep focus on input for continuous typing
    inputRef.current?.focus();
  };

  return (
    <div className="relative">
      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setTimeout(() => setIsFocused(false), 200)}
          placeholder={placeholder}
          className={`w-full px-4 py-3 pr-10 bg-gray-50 border-2 rounded-xl text-sm transition-all ${
            required && !value
              ? "border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100"
              : "border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          } focus:outline-none focus:bg-white`}
        />

        {/* Icon indicator */}
        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
          {isFocused && suggestions.length > 0 ? (
            <LightningBoltIcon className="w-4 h-4 text-blue-500 animate-pulse" />
          ) : (
            <MagnifyingGlassIcon className="w-4 h-4 text-gray-400" />
          )}
        </div>
      </div>

      {/* Suggestions Strip - Improved for mobile */}
      {isFocused && suggestions.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent">
          {suggestions.map((s, i) => (
            <button
              key={i}
              type="button"
              onMouseDown={(e) => e.preventDefault()} // Prevent blur
              onClick={() => handleSuggestionClick(s)}
              className="flex-shrink-0 px-4 py-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white text-xs font-medium rounded-lg shadow-md hover:shadow-lg active:scale-95 transition-all whitespace-nowrap"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Helper text */}
      {isFocused && ocrContext.size > 0 && (
        <p className="mt-2 text-[10px] text-gray-500 flex items-center gap-1">
          <LightningBoltIcon className="w-3 h-3" />
          {value.endsWith(" ")
            ? "Tap a suggestion for the next word"
            : "Suggestions based on recognized text"}
        </p>
      )}
    </div>
  );
}

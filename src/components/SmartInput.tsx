import { useState, useEffect, useRef } from "react";
import { getSuggestions } from "@/lib/ocr-utils";

interface SmartInputProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  ocrContext: Set<string>;
  required?: boolean;
  placeholder?: string;
}

export default function SmartInput({
  label,
  value,
  onChange,
  ocrContext,
  required,
  placeholder,
}: SmartInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  // Update suggestions when value or context changes
  useEffect(() => {
    if (isFocused) {
      // Create a massive string from the context to search against
      const contextText = Array.from(ocrContext).join(" ");
      // Use the shared fuzzy search logic
      // If value is empty, maybe show most frequent words? 
      // For now, getSuggestions requires a query. If empty, show nothing or top words.
      if (value.trim()) {
          setSuggestions(getSuggestions(contextText, value));
      } else {
          setSuggestions([]);
      }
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
    // Keep focus? Usually better to keep it for typing next word.
  };

  return (
    <div className="mb-4 relative">
      <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setTimeout(() => setIsFocused(false), 200)} // Delay to allow click
        placeholder={placeholder}
        className={`w-full p-3 bg-gray-50 border rounded-lg text-sm transition-colors ${
          required && !value ? "border-red-200 focus:border-red-500" : "border-gray-300 focus:border-blue-500"
        } focus:outline-none focus:ring-1 focus:ring-blue-500`}
      />

      {/* Suggestions Strip */}
      {isFocused && suggestions.length > 0 && (
        <div className="absolute z-20 left-0 right-0 -bottom-10 flex gap-2 overflow-x-auto py-2 px-1 no-scrollbar">
          {suggestions.map((s, i) => (
            <button
              key={i}
              onMouseDown={(e) => e.preventDefault()} // Prevent blur
              onClick={() => handleSuggestionClick(s)}
              className="flex-shrink-0 px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-full shadow-md active:scale-95 transition-transform"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

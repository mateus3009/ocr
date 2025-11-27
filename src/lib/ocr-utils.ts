import { BoundingBox, ExtractedData } from "@/types";

/**
 * robustly extracts bounding boxes from Tesseract.js result data.
 * It checks 'words', then 'lines', then 'blocks' to ensure coverage.
 */
export const extractBoxes = (data: any): BoundingBox[] => {
  const boxes: BoundingBox[] = [];

  if (data.words && data.words.length > 0) {
    return data.words.map((w: any) => ({
      x0: w.bbox.x0,
      y0: w.bbox.y0,
      x1: w.bbox.x1,
      y1: w.bbox.y1,
      text: w.text,
    }));
  }

  if (data.lines && data.lines.length > 0) {
    data.lines.forEach((line: any) => {
      if (line.words) {
        line.words.forEach((w: any) => {
          boxes.push({
            x0: w.bbox.x0,
            y0: w.bbox.y0,
            x1: w.bbox.x1,
            y1: w.bbox.y1,
            text: w.text,
          });
        });
      }
    });
    if (boxes.length > 0) return boxes;
  }

  if (data.blocks && data.blocks.length > 0) {
    data.blocks.forEach((block: any) => {
      if (block.lines) {
        block.lines.forEach((line: any) => {
          if (line.words) {
            line.words.forEach((w: any) => {
              boxes.push({
                x0: w.bbox.x0,
                y0: w.bbox.y0,
                x1: w.bbox.x1,
                y1: w.bbox.y1,
                text: w.text,
              });
            });
          }
        });
      }
    });
  }

  return boxes;
};

/**
 * Parses raw text to extract structured data (Name, Apt, Bldg)
 */
export const parseText = (text: string): ExtractedData => {
  const data: ExtractedData = {};
  const lines = text.split("\n");

  // Improved Regex for English & Portuguese (BR)
  
  // Apartment
  const aptRegex = /\b(?:apt|unit|apartment|suite|apto|ap|apartamento|casa)\.?\s* [#:]?\s*([a-z0-9-]+)/i;
  const aptMatch = text.match(aptRegex);
  if (aptMatch) data.apartment = aptMatch[1];

  // Building
  const bldgRegex = /\b(?:bldg|building|block|bloco|bl|torre|edificio|ed)\.?\s* [#:]?\s*([a-z0-9-]+)/i;
  const bldgMatch = text.match(bldgRegex);
  if (bldgMatch) data.building = bldgMatch[1];

  // Name Extraction Strategy
  const nameLabelRegex = /(?:destinatario|recipient|to|para|nm)\s*[:.]?\s*(.+)/i;
  
  for (const line of lines) {
    const labelMatch = line.match(nameLabelRegex);
    if (labelMatch && labelMatch[1]) {
      let extractedName = labelMatch[1].trim();
      extractedName = extractedName.split("|")[0].trim(); 
      extractedName = extractedName.replace(/[_—\-\.]+$/, "").trim();
      
      if (extractedName.length > 2) {
        data.name = extractedName;
        break; 
      }
    }
  }

  // Fallback for Name
  if (!data.name) {
    for (const line of lines) {
      const trimmed = line.trim();
      if (
        trimmed.length > 3 &&
        !trimmed.match(/box|ship|to|from|address|apt|bldg|phone|bloco|torre|edificio|remetente|destinatario|para|rua|av|avenida|cep/i) &&
        trimmed.split(" ").length >= 2 &&
        trimmed.split(" ").length <= 4
      ) {
          if (!trimmed.match(/\d/)) {
               data.name = trimmed;
               break;
          }
      }
    }
  }

  return data;
};

/**
 * Fuzzy search suggestions for the next word
 */
export const getSuggestions = (text: string, query: string): string[] => {
  if (!text || !query) return [];
  
  const normalizedQuery = query.toLowerCase();
  const rawWords = text.split(/[\s\n]+/).map(w => w.replace(/[.,:;()\[\]]/g, ''));
  
  const queryTokens = normalizedQuery.split(" ");
  const isTypingNewWord = query.endsWith(" ");
  
  let targetWord = "";
  let mode: "autocomplete" | "next-word" = "autocomplete";

  if (isTypingNewWord) {
     targetWord = queryTokens[queryTokens.length - 2]; 
     mode = "next-word";
  } else {
     targetWord = queryTokens[queryTokens.length - 1];
     mode = "autocomplete";
  }

  if (!targetWord) return [];

  if (mode === "autocomplete") {
     const matches = rawWords.filter(w => w.toLowerCase().startsWith(targetWord) && w.toLowerCase() !== targetWord);
     return Array.from(new Set(matches)).slice(0, 5);
  } 
  
  if (mode === "next-word") {
      const indices = rawWords.map((w, i) => w.toLowerCase() === targetWord ? i : -1).filter(i => i !== -1);
      const nextWords = indices.map(i => rawWords[i + 1]).filter(Boolean);
      return Array.from(new Set(nextWords)).slice(0, 5);
  }

  return [];
};

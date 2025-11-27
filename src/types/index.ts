export interface ExtractedData {
  name?: string;
  building?: string;
  apartment?: string;
}

export interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  text?: string;
}

export interface StrategyResult {
  id: string;
  name: string;
  color: string;
  status: "idle" | "running" | "completed" | "failed";
  duration?: number;
  rawText?: string;
  extractedData?: ExtractedData;
  boxes?: BoundingBox[];
  searchQuery?: string;
}

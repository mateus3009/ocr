import { useRef, useState, useEffect } from "react";
import { StrategyResult } from "@/types";

interface OverlayCanvasProps {
  imageRef: React.RefObject<HTMLImageElement | null>;
  strategies: StrategyResult[];
}

export default function OverlayCanvas({ imageRef, strategies }: OverlayCanvasProps) {
  const [_, forceUpdate] = useState(0);

  useEffect(() => {
    const handleUpdate = () => forceUpdate((n) => n + 1);

    const img = imageRef.current;
    if (img) {
      if (img.complete) handleUpdate();
      img.addEventListener("load", handleUpdate);
      window.addEventListener("resize", handleUpdate);
    }

    return () => {
      if (img) img.removeEventListener("load", handleUpdate);
      window.removeEventListener("resize", handleUpdate);
    };
  }, [imageRef]);

  if (!imageRef.current) return null;

  const img = imageRef.current;
  const { naturalWidth, naturalHeight, offsetWidth, offsetHeight } = img;

  if (!naturalWidth || !naturalHeight) return null;

  // Calculate fitted dimensions (object-fit: contain)
  const imageRatio = naturalWidth / naturalHeight;
  const containerRatio = offsetWidth / offsetHeight;

  let renderWidth, renderHeight, renderLeft, renderTop;

  if (containerRatio > imageRatio) {
    // Container is wider than image
    renderHeight = offsetHeight;
    renderWidth = renderHeight * imageRatio;
    renderTop = 0;
    renderLeft = (offsetWidth - renderWidth) / 2;
  } else {
    // Container is taller than image
    renderWidth = offsetWidth;
    renderHeight = renderWidth / imageRatio;
    renderLeft = 0;
    renderTop = (offsetHeight - renderHeight) / 2;
  }

  const scaleX = renderWidth / naturalWidth;
  const scaleY = renderHeight / naturalHeight;

  return (
    <div className="absolute inset-0 pointer-events-none">
      {strategies.map((s) => {
        if (s.status !== "completed" || !s.boxes) return null;
        return s.boxes.map((box, i) => (
          <div
            key={`${s.id}-${i}`}
            style={{
              position: "absolute",
              left: renderLeft + box.x0 * scaleX,
              top: renderTop + box.y0 * scaleY,
              width: (box.x1 - box.x0) * scaleX,
              height: (box.y1 - box.y0) * scaleY,
              border: `1px solid ${s.color}`,
              opacity: 0.7,
              zIndex: 10,
            }}
          />
        ));
      })}
    </div>
  );
}

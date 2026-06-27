import { useState, useRef, useCallback, useEffect } from "react";
import { X, Check, Move } from "lucide-react";

interface AvatarEditorProps {
  src: string;
  onConfirm: (file: File) => void;
  onCancel: () => void;
}

const CIRCLE_SIZE = 280;

type ImageState = {
  naturalW: number;
  naturalH: number;
  scale: number;
  minScale: number;
  offsetX: number;
  offsetY: number;
};

const AvatarEditor = ({ src, onConfirm, onCancel }: AvatarEditorProps) => {
  const [imgState, setImgState] = useState<ImageState>({
    naturalW: 0,
    naturalH: 0,
    scale: 1,
    minScale: 1,
    offsetX: 0,
    offsetY: 0,
  });

  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const imgRef = useRef<HTMLImageElement>(null);

  const handleImageLoad = () => {
    if (!imgRef.current) return;
    const { naturalWidth: nw, naturalHeight: nh } = imgRef.current;
    if (nw <= 1 || nh <= 1) return;
    const s = CIRCLE_SIZE / Math.min(nw, nh);
    const iw = nw * s;
    const ih = nh * s;
    setImgState({
      naturalW: nw,
      naturalH: nh,
      scale: s,
      minScale: s,
      offsetX: (CIRCLE_SIZE - iw) / 2,
      offsetY: (CIRCLE_SIZE - ih) / 2,
    });
  };

  const clampOffset = useCallback((ox: number, oy: number, state: ImageState) => {
    const iw = state.naturalW * state.scale;
    const ih = state.naturalH * state.scale;
    return {
      x: Math.min(0, Math.max(CIRCLE_SIZE - iw, ox)),
      y: Math.min(0, Math.max(CIRCLE_SIZE - ih, oy)),
    };
  }, []);

  const handleZoom = useCallback((newScale: number) => {
    setImgState((prev) => {
      const clampedScale = Math.max(prev.minScale, Math.min(prev.minScale * 3, newScale));
      const centerSourceX = (CIRCLE_SIZE / 2 - prev.offsetX) / prev.scale;
      const centerSourceY = (CIRCLE_SIZE / 2 - prev.offsetY) / prev.scale;
      const newOffsetX = CIRCLE_SIZE / 2 - centerSourceX * clampedScale;
      const newOffsetY = CIRCLE_SIZE / 2 - centerSourceY * clampedScale;
      const clamped = clampOffset(newOffsetX, newOffsetY, { ...prev, scale: clampedScale });
      return { ...prev, scale: clampedScale, offsetX: clamped.x, offsetY: clamped.y };
    });
  }, [clampOffset]);

  const onMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      ox: imgState.offsetX,
      oy: imgState.offsetY,
    };
    e.preventDefault();
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const dx = e.clientX - dragStart.current.x;
      const dy = e.clientY - dragStart.current.y;
      setImgState((prev) => {
        const clamped = clampOffset(dragStart.current.ox + dx, dragStart.current.oy + dy, prev);
        return { ...prev, offsetX: clamped.x, offsetY: clamped.y };
      });
    };
    const onMouseUp = () => { isDragging.current = false; };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [clampOffset]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    isDragging.current = true;
    dragStart.current = {
      x: t.clientX,
      y: t.clientY,
      ox: imgState.offsetX,
      oy: imgState.offsetY,
    };
  };

  useEffect(() => {
    const onTouchMove = (e: TouchEvent) => {
      if (!isDragging.current) return;
      const t = e.touches[0];
      const dx = t.clientX - dragStart.current.x;
      const dy = t.clientY - dragStart.current.y;
      setImgState((prev) => {
        const clamped = clampOffset(dragStart.current.ox + dx, dragStart.current.oy + dy, prev);
        return { ...prev, offsetX: clamped.x, offsetY: clamped.y };
      });
      e.preventDefault();
    };
    const onTouchEnd = () => { isDragging.current = false; };
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [clampOffset]);

  const handleConfirm = async () => {
    const canvas = document.createElement("canvas");
    const OUTPUT_SIZE = 400;
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext("2d")!;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await new Promise<void>((resolve) => { img.onload = () => resolve(); });

    const sourceX = -imgState.offsetX / imgState.scale;
    const sourceY = -imgState.offsetY / imgState.scale;
    const sourceSize = CIRCLE_SIZE / imgState.scale;

    ctx.drawImage(img, sourceX, sourceY, sourceSize, sourceSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], "avatar.jpg", { type: "image/jpeg" });
      onConfirm(file);
    }, "image/jpeg", 0.92);
  };

  const loaded = imgState.naturalW > 1;
  const renderedW = imgState.naturalW * imgState.scale;
  const renderedH = imgState.naturalH * imgState.scale;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <p className="font-semibold text-gray-800">Position your photo</p>
          <button onClick={onCancel} className="text-gray-400 hover:text-gray-600">
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-4 flex items-center gap-1.5">
          <Move size={12} /> Drag to reposition · zoom out to see more
        </p>

        <div
          className="relative mx-auto overflow-hidden bg-gray-100 cursor-grab active:cursor-grabbing"
          style={{
            width: CIRCLE_SIZE,
            height: CIRCLE_SIZE,
            borderRadius: "50%",
            border: "3px solid #4A90A4",
          }}
          onMouseDown={onMouseDown}
          onTouchStart={onTouchStart}
        >
          {/* Pre-load: render off-screen so the container never constrains naturalWidth/naturalHeight.
              After load: move into circle with correct scale and offset. */}
          <img
            ref={imgRef}
            src={src}
            alt="Avatar preview"
            draggable={false}
            onLoad={handleImageLoad}
            style={loaded ? {
              position: "absolute",
              left: imgState.offsetX,
              top: imgState.offsetY,
              width: renderedW,
              height: renderedH,
              maxWidth: "none",
              userSelect: "none",
              WebkitUserSelect: "none",
            } : {
              position: "fixed",
              top: -9999,
              left: -9999,
              width: "auto",
              height: "auto",
              maxWidth: "none",
              maxHeight: "none",
            }}
          />
        </div>

        {loaded && (
          <div className="mt-4 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-400">Zoom</span>
              <button
                type="button"
                onClick={() => handleZoom(imgState.minScale)}
                className="text-xs text-[#4A90A4] hover:underline"
              >
                Reset
              </button>
            </div>
            <input
              type="range"
              min={imgState.minScale}
              max={imgState.minScale * 3}
              step={imgState.minScale * 0.01}
              value={imgState.scale}
              onChange={(e) => handleZoom(parseFloat(e.target.value))}
              className="w-full accent-[#4A90A4]"
            />
          </div>
        )}

        <div className="flex gap-3 mt-5">
          <button
            onClick={onCancel}
            className="flex-1 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!loaded}
            className="flex-1 py-2 rounded-lg bg-[#4A90A4] hover:bg-[#62A8BC] text-white text-sm font-medium transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Check size={14} /> Use this crop
          </button>
        </div>
      </div>
    </div>
  );
};

export default AvatarEditor;

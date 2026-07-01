import { useState, useRef, useCallback, useEffect } from "react";
import { X, Check, Move } from "lucide-react";

interface BannerEditorProps {
  src: string;
  onConfirm: (file: File) => void;
  onCancel: () => void;
  /** Preview viewport height. Defaults to 160 (3:1 for bio page). Use 102 for shop banner (4.7:1). */
  viewHeight?: number;
  /** Output canvas height. Defaults to 400. Use 256 for shop banner. */
  outputHeight?: number;
}

const VIEW_W = 480;
const OUT_W = 1200;

type ImageState = {
  naturalW: number;
  naturalH: number;
  scale: number;
  minScale: number;
  offsetX: number;
  offsetY: number;
};

const BannerEditor = ({ src, onConfirm, onCancel, viewHeight = 160, outputHeight = 400 }: BannerEditorProps) => {
  const VIEW_H = viewHeight;
  const OUT_H = outputHeight;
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
    // Scale to fill the viewport width at minimum
    const s = Math.max(VIEW_W / nw, VIEW_H / nh);
    const iw = nw * s;
    const ih = nh * s;
    setImgState({
      naturalW: nw,
      naturalH: nh,
      scale: s,
      minScale: s,
      offsetX: (VIEW_W - iw) / 2,
      offsetY: (VIEW_H - ih) / 2,
    });
  };

  const clampOffset = useCallback((ox: number, oy: number, state: ImageState) => {
    const iw = state.naturalW * state.scale;
    const ih = state.naturalH * state.scale;
    return {
      x: Math.min(0, Math.max(VIEW_W - iw, ox)),
      y: Math.min(0, Math.max(VIEW_H - ih, oy)),
    };
  }, []);

  const handleZoom = useCallback((newScale: number) => {
    setImgState((prev) => {
      const clamped = Math.max(prev.minScale, Math.min(prev.minScale * 4, newScale));
      const cx = (VIEW_W / 2 - prev.offsetX) / prev.scale;
      const cy = (VIEW_H / 2 - prev.offsetY) / prev.scale;
      const nx = VIEW_W / 2 - cx * clamped;
      const ny = VIEW_H / 2 - cy * clamped;
      const c = clampOffset(nx, ny, { ...prev, scale: clamped });
      return { ...prev, scale: clamped, offsetX: c.x, offsetY: c.y };
    });
  }, [clampOffset]);

  const onMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    dragStart.current = { x: e.clientX, y: e.clientY, ox: imgState.offsetX, oy: imgState.offsetY };
    e.preventDefault();
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const dx = e.clientX - dragStart.current.x;
      const dy = e.clientY - dragStart.current.y;
      setImgState((prev) => {
        const c = clampOffset(dragStart.current.ox + dx, dragStart.current.oy + dy, prev);
        return { ...prev, offsetX: c.x, offsetY: c.y };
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
    dragStart.current = { x: t.clientX, y: t.clientY, ox: imgState.offsetX, oy: imgState.offsetY };
  };

  useEffect(() => {
    const onTouchMove = (e: TouchEvent) => {
      if (!isDragging.current) return;
      const t = e.touches[0];
      const dx = t.clientX - dragStart.current.x;
      const dy = t.clientY - dragStart.current.y;
      setImgState((prev) => {
        const c = clampOffset(dragStart.current.ox + dx, dragStart.current.oy + dy, prev);
        return { ...prev, offsetX: c.x, offsetY: c.y };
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
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext("2d")!;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await new Promise<void>((resolve) => { img.onload = () => resolve(); });

    // Map viewport crop back to source image coordinates
    const scaleRatio = OUT_W / VIEW_W;
    const sourceX = -imgState.offsetX / imgState.scale;
    const sourceY = -imgState.offsetY / imgState.scale;
    const sourceW = VIEW_W / imgState.scale;
    const sourceH = VIEW_H / imgState.scale;

    ctx.drawImage(img, sourceX, sourceY, sourceW, sourceH, 0, 0, OUT_W, OUT_H);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `banner-${Date.now()}.jpg`, { type: "image/jpeg" });
      onConfirm(file);
    }, "image/jpeg", 0.92);

    void scaleRatio;
  };

  const loaded = imgState.naturalW > 1;
  const renderedW = imgState.naturalW * imgState.scale;
  const renderedH = imgState.naturalH * imgState.scale;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <p className="font-semibold text-gray-800">Position your hero image</p>
          <button onClick={onCancel} className="text-gray-600 hover:text-gray-800">
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-4 flex items-center gap-1.5">
          <Move size={12} /> Drag to reposition · use zoom to show more or less
        </p>

        <div
          className="relative mx-auto overflow-hidden bg-gray-100 cursor-grab active:cursor-grabbing rounded-md"
          style={{ width: VIEW_W, height: VIEW_H, border: "2px solid #4A90A4" }}
          onMouseDown={onMouseDown}
          onTouchStart={onTouchStart}
        >
          <img
            ref={imgRef}
            src={src}
            alt="Banner preview"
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
              <span className="text-xs text-gray-600">Zoom</span>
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
              max={imgState.minScale * 4}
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

export default BannerEditor;

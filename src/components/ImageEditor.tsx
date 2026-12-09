import { useState, useRef, useCallback, useEffect } from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import ReactCrop, { Crop, PixelCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, RotateCcw, RotateCw, Scissors, Palette, Move, ImagePlus, Copy, Check } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { convertHeicToJpeg } from "@/lib/imageUtils";
import { rotatedRectWithMaxArea } from "@/lib/canvasMath";

// Canonical shapes for this whole image-editing feature — every caller
// (CreateItemForm, EditItemForm, StoryBlockEditor, ArtistProfilePage) should
// import these rather than redeclaring their own copies. Local duplicates of
// both types drifted from this one in the past (a temperature-less
// EditorSettings, several file-required ImageItem variants) and caused a
// cluster of real type errors with no accompanying runtime bug — but the
// drift itself is the risk worth closing.
export type EditorSettings = {
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  vignette: number;
  rotation: number;
};

export type ImageItem = {
  id: string;
  // Absent for images restored from a draft or otherwise not yet backed by a
  // local File — only preview/existingUrl is available for those until the
  // artist actually edits them.
  file?: File;
  preview: string;
  editorSettings?: EditorSettings;
};

// What onApply actually delivers: canvas export always produces a real File
// (see the canvas.toBlob callback below), so file is guaranteed here even
// though it's optional on the general ImageItem.
export type EditedImage = ImageItem & { file: File };

// image.file is only present once a local File exists (freshly uploaded, or
// already edited in this session) — fall back to deriving a name from the
// URL so the dialog title and export filename never crash on a File-less
// restored/existing image.
const fileNameFor = (image: ImageItem) =>
  image.file?.name || image.preview.split("/").pop()?.split("?")[0] || "image.jpg";

interface ImageEditorProps {
  image: ImageItem | null;
  open: boolean;
  onClose: () => void;
  onApply: (updated: EditedImage) => void;
  lastSettings?: EditorSettings | null;
}

const DEFAULT_BRIGHTNESS   = 100;
const DEFAULT_CONTRAST     = 100;
const DEFAULT_SATURATION   = 100;
const DEFAULT_TEMPERATURE  = 0;
const DEFAULT_VIGNETTE     = 0;
const DEFAULT_ROTATION     = 0;

const FILL_PRESETS = [
  { color: "#ffffff", label: "White" },
  { color: "#f5f0eb", label: "Warm white" },
  { color: "#e8e8e8", label: "Light gray" },
  { color: "#f0ebe3", label: "Soft beige" },
  { color: "#1a1a1a", label: "Black" },
];

const CHECKERBOARD = {
  backgroundImage: [
    "linear-gradient(45deg, #bbb 25%, transparent 25%)",
    "linear-gradient(-45deg, #bbb 25%, transparent 25%)",
    "linear-gradient(45deg, transparent 75%, #bbb 75%)",
    "linear-gradient(-45deg, transparent 75%, #bbb 75%)",
  ].join(", "),
  backgroundSize: "10px 10px",
  backgroundPosition: "0 0, 0 5px, 5px -5px, -5px 0px",
  backgroundColor: "#e8e8e8",
};

const GradientSlider = ({
  value, min, max, step = 1, gradient, onChange,
}: {
  value: number; min: number; max: number; step?: number;
  gradient: string; onChange: (v: number) => void;
}) => (
  <SliderPrimitive.Root
    min={min} max={max} step={step} value={[value]}
    onValueChange={([v]) => onChange(v)}
    className="relative flex w-full touch-none select-none items-center"
  >
    <SliderPrimitive.Track
      className="relative h-[13.5px] w-full grow rounded-full overflow-hidden"
      style={{ background: gradient }}
    >
      <SliderPrimitive.Range className="absolute h-full opacity-0" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb
      className="block h-[17px] w-[17px] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A90A4] focus-visible:ring-offset-2"
      style={{
        background: [
          "repeating-linear-gradient(90deg, rgba(255,255,255,0) 0px, rgba(255,255,255,0.045) 1px, rgba(255,255,255,0) 2px)",
          "radial-gradient(circle at 35% 35%, #ffffff 0%, #dce8ec 45%, #c8d8de 75%, #bccdd4 100%)",
        ].join(", "),
        boxShadow: "0 1px 6px rgba(0,0,0,0.35), 0 0 0 2.5px rgba(255,255,255,0.95), 0 0 0 4px rgba(0,0,0,0.12)",
      }}
    />
  </SliderPrimitive.Root>
);

const SLIDERS = [
  { key: "brightness"   as const, label: "Brightness",   min: 50,   max: 150, step: 1, unit: "%", gradient: "linear-gradient(to right, #000000, #ffffff)" },
  { key: "contrast"     as const, label: "Contrast",     min: 50,   max: 150, step: 1, unit: "%", gradient: "linear-gradient(to right, #7a7a7a, #111111)" },
  { key: "saturation"   as const, label: "Saturation",   min: 0,    max: 200, step: 1, unit: "%", gradient: "linear-gradient(to right, #9a9a9a, #c0522a)" },
  { key: "temperature"  as const, label: "Temperature",  min: -100, max: 100, step: 1, unit: "",  gradient: "linear-gradient(to right, #4490e8, #e8e8e8, #e89040)" },
  { key: "vignette"     as const, label: "Vignette",     min: 0,    max: 100, step: 1, unit: "%", gradient: "linear-gradient(to right, #e8e8e8, #111111)" },
  { key: "rotation"     as const, label: "Rotate",       min: -180, max: 180, step: 1, unit: "°", gradient: "linear-gradient(to right, #b8c8f0, #e8e8e8, #f0c8b8)" },
];

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-600 px-3 pt-2.5 pb-1.5 bg-gray-50 border-b border-gray-100">
    {children}
  </p>
);

const ImageEditor = ({ image, open, onClose, onApply, lastSettings }: ImageEditorProps) => {
  const imgRef = useRef<HTMLImageElement>(null);
  const [crop, setCrop]                   = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [brightness,   setBrightness]     = useState(DEFAULT_BRIGHTNESS);
  const [contrast,     setContrast]       = useState(DEFAULT_CONTRAST);
  const [saturation,   setSaturation]     = useState(DEFAULT_SATURATION);
  const [temperature,  setTemperature]    = useState(DEFAULT_TEMPERATURE);
  const [vignette,     setVignette]       = useState(DEFAULT_VIGNETTE);
  const [rotation,     setRotation]       = useState(DEFAULT_ROTATION);
  // Free-typed text for the rotation degree box — kept separate from `rotation`
  // itself so a mid-edit state like "-" or "" doesn't get clobbered by the
  // synced number on every keystroke; only committed to `rotation` once it
  // parses. Synced back from `rotation` for the slider/±90°/reset/image-switch
  // paths, and to snap the displayed text to the clamped value on blur.
  const [rotationInput, setRotationInput] = useState(String(DEFAULT_ROTATION));
  const [isApplying, setIsApplying]       = useState(false);
  const [bgRemoving, setBgRemoving]       = useState(false);
  const [bgProgress, setBgProgress]       = useState("");
  const [bgError,    setBgError]          = useState("");
  const [workingPreview,  setWorkingPreview]  = useState("");
  const [hasTransparency, setHasTransparency] = useState(false);
  const [imgNaturalR,  setImgNaturalR]    = useState(1); // naturalHeight / naturalWidth
  const [bgFill,       setBgFill]         = useState<string | null>(null);
  const [bgImageUrl,   setBgImageUrl]     = useState<string | null>(null);
  const bgImgEl = useRef<HTMLImageElement | null>(null);
  const [customColor,  setCustomColor]    = useState("#ffffff");
  const [offsetX,      setOffsetX]        = useState(0);
  const [offsetY,      setOffsetY]        = useState(0);
  const [repositionMode, setRepositionMode] = useState(false);
  const isDragging = useRef(false);
  const dragStart  = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const previewAreaRef = useRef<HTMLDivElement>(null);
  const [imgRenderedSize, setImgRenderedSize] = useState({ w: 0, h: 0 });
  const [containerSize,   setContainerSize]   = useState({ w: 0, h: 0 });

  // The crop tool needs rotation baked into real pixels rather than applied as a
  // CSS transform around it — react-image-crop measures drag position off the
  // image element's own (unrotated) box, so a rotated ancestor makes the crop
  // rectangle track the mouse incorrectly and render as a rotated parallelogram
  // instead of an axis-aligned box. Baking rotation first means the crop tool
  // always sees a plain, upright bitmap, same as at 0°.
  const [cropSrc, setCropSrc] = useState("");
  const cropSrcUrlRef = useRef<string | null>(null);
  // The rotation cropSrc's baked pixels actually reflect — lags behind
  // `rotation` while a bake is in flight. Used to render an instant CSS-only
  // preview during that gap (see the crop-mode render below) instead of
  // waiting on the full rotate+trim+encode+reload cycle on every tick, which
  // is what made dragging the slider feel laggy enough to over-rotate.
  const [bakedRotation, setBakedRotation] = useState(DEFAULT_ROTATION);
  // True intrinsic pixel size of the source photo — needed to compute the
  // rotated bounding box / inscribed-rect geometry for the pan feature below,
  // independent of the bake's own timing.
  const [srcNaturalDims, setSrcNaturalDims] = useState({ w: 0, h: 0 });
  // The full rotated bounding box, uncropped (gap corners included) — the
  // pan feature's draggable background. Produced by the same bake as cropSrc.
  const [bboxSrc, setBboxSrc] = useState("");
  const bboxSrcUrlRef = useRef<string | null>(null);
  // Auto-crop always centers on the rotated bounding box by default, which
  // can cut off content the artist actually wanted at larger rotation angles.
  // "Adjust Position" lets them drag the rotated image within that fixed
  // auto-crop frame — same pattern as BannerEditor's hero-image positioning —
  // to choose what survives the crop, instead of it always being dead-center.
  const [panningCrop, setPanningCrop] = useState(false);
  // How far the image is dragged from the default centered position, as a
  // percentage of the crop frame's own width/height — 0/0 is centered (the
  // original fixed-crop behavior), positive shifts the image right/down
  // (revealing more of its left/top edge inside the frame). Kept as a delta
  // rather than an absolute position so resetting on rotation change is just
  // "back to 0", and clamping is symmetric (±panSlackPct, see render below).
  const [cropPanLeftPct, setCropPanLeftPct] = useState(0);
  const [cropPanTopPct,  setCropPanTopPct]  = useState(0);
  const isPanDragging = useRef(false);
  const panDragStart = useRef({ x: 0, y: 0, left: 0, top: 0, frameW: 1, frameH: 1 });
  const panFrameRef = useRef<HTMLDivElement>(null);

  const setters = { brightness: setBrightness, contrast: setContrast, saturation: setSaturation, temperature: setTemperature, vignette: setVignette, rotation: setRotation };
  const values  = { brightness, contrast, saturation, temperature, vignette, rotation };

  useEffect(() => {
    if (image) {
      setWorkingPreview(image.preview);
      setHasTransparency(false);
      setBgFill(null);
      if (bgImageUrl) { URL.revokeObjectURL(bgImageUrl); setBgImageUrl(null); bgImgEl.current = null; }
      setBgError("");
      setOffsetX(0);
      setOffsetY(0);
      setRotation(DEFAULT_ROTATION);
      setBakedRotation(DEFAULT_ROTATION);
      setRepositionMode(false);
      setPanningCrop(false);
      setCropPanLeftPct(0);
      setCropPanTopPct(0);
    }
  }, [image?.id]);

  useEffect(() => {
    const el = previewAreaRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setContainerSize({ w: width, h: height });
      if (imgRef.current) {
        setImgRenderedSize({ w: imgRef.current.width, h: imgRef.current.height });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // True intrinsic pixel size of the current source photo, decoupled from
  // the rotation bake's own timing — the pan feature's frame/background
  // sizing math needs this independent of whether a bake is in flight.
  useEffect(() => {
    if (!workingPreview) return;
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => { if (!cancelled) setSrcNaturalDims({ w: img.naturalWidth, h: img.naturalHeight }); };
    img.src = workingPreview;
    return () => { cancelled = true; };
  }, [workingPreview]);

  // Keep the typed rotation box in sync whenever rotation changes from
  // elsewhere (slider, ±90° buttons, Reset all, switching images).
  useEffect(() => { setRotationInput(String(rotation)); }, [rotation]);

  const handleRotationInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setRotationInput(raw);
    if (raw === "" || raw === "-") return; // mid-edit — don't commit yet
    const n = Number(raw);
    if (!Number.isNaN(n)) setRotation(Math.max(-180, Math.min(180, Math.round(n))));
  };

  const handleRotationInputBlur = () => setRotationInput(String(rotation));

  // The pan frame's shape changes with rotation angle, so a pan chosen at one
  // angle doesn't translate meaningfully to another — reset to centered
  // whenever rotation changes while adjusting, or the moment adjusting starts.
  useEffect(() => {
    if (!panningCrop) return;
    setCropPanLeftPct(0);
    setCropPanTopPct(0);
  }, [panningCrop, rotation]);

  const onImageLoad = useCallback(() => {
    setCrop(undefined);
    setCompletedCrop(undefined);
    if (imgRef.current && imgRef.current.naturalWidth > 0) {
      setImgNaturalR(imgRef.current.naturalHeight / imgRef.current.naturalWidth);
      setImgRenderedSize({ w: imgRef.current.width, h: imgRef.current.height });
    }
  }, []);

  // Bake rotation into the bitmap the crop tool displays, auto-trimmed to the
  // largest gap-free inscribed rectangle — combines "level the horizon" and
  // "clean up the ragged rotated edges" into one live step instead of two,
  // so straightening a crooked photo doesn't also require a separate manual
  // crop afterward just to remove the corners. The crop tool still layers on
  // top of this for any further, deliberate composition crop. Debounced so
  // dragging the slider doesn't re-render a full-resolution canvas every tick.
  useEffect(() => {
    if (repositionMode || !workingPreview) return;

    if (rotation === 0) {
      if (cropSrcUrlRef.current) { URL.revokeObjectURL(cropSrcUrlRef.current); cropSrcUrlRef.current = null; }
      if (bboxSrcUrlRef.current) { URL.revokeObjectURL(bboxSrcUrlRef.current); bboxSrcUrlRef.current = null; }
      setCropSrc(workingPreview);
      setBboxSrc(workingPreview);
      setBakedRotation(0);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      const src = new window.Image();
      src.crossOrigin = "anonymous";
      src.onload = () => {
        if (cancelled) return;
        const w = src.naturalWidth, h = src.naturalHeight;
        if (w === 0 || h === 0) return;
        const rad  = (rotation * Math.PI) / 180;
        const cosA = Math.abs(Math.cos(rad));
        const sinA = Math.abs(Math.sin(rad));
        const bboxW = Math.round(w * cosA + h * sinA);
        const bboxH = Math.round(w * sinA + h * cosA);

        const bboxCanvas = document.createElement("canvas");
        bboxCanvas.width = bboxW;
        bboxCanvas.height = bboxH;
        const bctx = bboxCanvas.getContext("2d")!;
        bctx.translate(bboxW / 2, bboxH / 2);
        bctx.rotate(rad);
        bctx.drawImage(src, -w / 2, -h / 2, w, h);

        // Full rotated bbox (gap corners included) — the pan feature's
        // draggable background, produced from the same bake.
        bboxCanvas.toBlob((bboxBlob) => {
          if (!bboxBlob || cancelled) return;
          if (bboxSrcUrlRef.current) URL.revokeObjectURL(bboxSrcUrlRef.current);
          const bboxUrl = URL.createObjectURL(bboxBlob);
          bboxSrcUrlRef.current = bboxUrl;
          setBboxSrc(bboxUrl);
        });

        const inner  = rotatedRectWithMaxArea(w, h, rad);
        const innerW = Math.floor(inner.width);
        const innerH = Math.floor(inner.height);
        // Default (0/0 pan) centers the crop window, same as before — the
        // pan percentages shift it, clamped so it can never reach into the
        // gap corners (mirrors the clamp in handlePanDragMove below).
        const srcX = (bboxW - innerW) / 2 - (cropPanLeftPct / 100) * innerW;
        const srcY = (bboxH - innerH) / 2 - (cropPanTopPct  / 100) * innerH;
        const outCanvas = document.createElement("canvas");
        outCanvas.width  = innerW;
        outCanvas.height = innerH;
        outCanvas.getContext("2d")!.drawImage(
          bboxCanvas, srcX, srcY, innerW, innerH, 0, 0, innerW, innerH
        );

        outCanvas.toBlob((blob) => {
          if (!blob || cancelled) return;
          if (cropSrcUrlRef.current) URL.revokeObjectURL(cropSrcUrlRef.current);
          const url = URL.createObjectURL(blob);
          cropSrcUrlRef.current = url;
          setCropSrc(url);
          setBakedRotation(rotation);
        });
      };
      src.src = workingPreview;
    }, 250);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [rotation, workingPreview, repositionMode, cropPanLeftPct, cropPanTopPct]);

  useEffect(() => () => {
    if (cropSrcUrlRef.current) URL.revokeObjectURL(cropSrcUrlRef.current);
    if (bboxSrcUrlRef.current) URL.revokeObjectURL(bboxSrcUrlRef.current);
  }, []);

  const handleReset = () => {
    setBrightness(DEFAULT_BRIGHTNESS);
    setContrast(DEFAULT_CONTRAST);
    setSaturation(DEFAULT_SATURATION);
    setTemperature(DEFAULT_TEMPERATURE);
    setVignette(DEFAULT_VIGNETTE);
    setRotation(DEFAULT_ROTATION);
    setCrop(undefined);
    setCompletedCrop(undefined);
    setBgFill(null);
    if (bgImageUrl) { URL.revokeObjectURL(bgImageUrl); setBgImageUrl(null); bgImgEl.current = null; }
    setOffsetX(0);
    setOffsetY(0);
    setRepositionMode(false);
    setPanningCrop(false);
    setCropPanLeftPct(0);
    setCropPanTopPct(0);
    if (image && workingPreview !== image.preview) {
      URL.revokeObjectURL(workingPreview);
      setWorkingPreview(image.preview);
      setHasTransparency(false);
    }
  };

  const handleRemoveBackground = async () => {
    if (!image) return;
    setBgRemoving(true);
    setBgProgress("Loading model…");
    setBgError("");
    try {
      const removeBackground = (await import("@imgly/background-removal")).default;
      const resultBlob = await removeBackground(workingPreview, {
        progress: (key: string, current: number, total: number) => {
          if (key.includes("fetch")) {
            const pct = total > 0 ? Math.round((current / total) * 100) : 0;
            setBgProgress(`Downloading model… ${pct}%`);
          } else {
            setBgProgress("Removing background…");
          }
        },
        output: { format: "image/png", quality: 1 },
      });
      const newUrl = URL.createObjectURL(resultBlob);
      if (workingPreview.startsWith("blob:") && workingPreview !== image.preview) {
        URL.revokeObjectURL(workingPreview);
      }
      setWorkingPreview(newUrl);
      setHasTransparency(true);
      setBgFill("#ffffff");
    } catch (err) {
      console.error("Background removal failed:", err);
      setBgError(err instanceof Error ? err.message : "Background removal failed. Check the browser console for details.");
    } finally {
      setBgRemoving(false);
      setBgProgress("");
    }
  };

  const handleDragStart = (e: React.MouseEvent) => {
    isDragging.current = true;
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY };
  };
  const handleDragMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    setOffsetX(dragStart.current.ox + (e.clientX - dragStart.current.x));
    setOffsetY(dragStart.current.oy + (e.clientY - dragStart.current.y));
  };
  const handleDragEnd = () => { isDragging.current = false; };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    isDragging.current = true;
    dragStart.current = { x: t.clientX, y: t.clientY, ox: offsetX, oy: offsetY };
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    const t = e.touches[0];
    setOffsetX(dragStart.current.ox + (t.clientX - dragStart.current.x));
    setOffsetY(dragStart.current.oy + (t.clientY - dragStart.current.y));
  };

  // Rotated-bbox geometry for the pan feature, derived from the source
  // photo's true pixel size and the current rotation — independent of the
  // bake's own (debounced) timing, so dragging can compute limits immediately.
  // widthPct/heightPct: the full rotated image's size as a % of the fixed
  // auto-crop frame (frame = 100%). slackXPct/slackYPct: half the excess on
  // each axis — the max the image can shift in either direction from center
  // before the frame would start showing a gap corner.
  const getPanGeometry = () => {
    const { w, h } = srcNaturalDims;
    if (w === 0 || h === 0 || rotation === 0) {
      return { widthPct: 100, heightPct: 100, slackXPct: 0, slackYPct: 0 };
    }
    const rad = (rotation * Math.PI) / 180;
    const cosA = Math.abs(Math.cos(rad));
    const sinA = Math.abs(Math.sin(rad));
    const bboxW = w * cosA + h * sinA;
    const bboxH = w * sinA + h * cosA;
    const inner = rotatedRectWithMaxArea(w, h, rad);
    const widthPct  = inner.width  > 0 ? (bboxW / inner.width)  * 100 : 100;
    const heightPct = inner.height > 0 ? (bboxH / inner.height) * 100 : 100;
    return { widthPct, heightPct, slackXPct: (widthPct - 100) / 2, slackYPct: (heightPct - 100) / 2 };
  };

  const handlePanDragStart = (e: React.MouseEvent) => {
    isPanDragging.current = true;
    const rect = panFrameRef.current?.getBoundingClientRect();
    panDragStart.current = {
      x: e.clientX, y: e.clientY,
      left: cropPanLeftPct, top: cropPanTopPct,
      frameW: rect?.width || 1, frameH: rect?.height || 1,
    };
  };
  const handlePanDragMove = (e: React.MouseEvent) => {
    if (!isPanDragging.current) return;
    const { slackXPct, slackYPct } = getPanGeometry();
    const dxPct = ((e.clientX - panDragStart.current.x) / panDragStart.current.frameW) * 100;
    const dyPct = ((e.clientY - panDragStart.current.y) / panDragStart.current.frameH) * 100;
    setCropPanLeftPct(Math.max(-slackXPct, Math.min(slackXPct, panDragStart.current.left + dxPct)));
    setCropPanTopPct(Math.max(-slackYPct, Math.min(slackYPct, panDragStart.current.top + dyPct)));
  };
  const handlePanDragEnd = () => { isPanDragging.current = false; };

  const handlePanTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    isPanDragging.current = true;
    const rect = panFrameRef.current?.getBoundingClientRect();
    panDragStart.current = {
      x: t.clientX, y: t.clientY,
      left: cropPanLeftPct, top: cropPanTopPct,
      frameW: rect?.width || 1, frameH: rect?.height || 1,
    };
  };
  const handlePanTouchMove = (e: React.TouchEvent) => {
    if (!isPanDragging.current) return;
    const t = e.touches[0];
    const { slackXPct, slackYPct } = getPanGeometry();
    const dxPct = ((t.clientX - panDragStart.current.x) / panDragStart.current.frameW) * 100;
    const dyPct = ((t.clientY - panDragStart.current.y) / panDragStart.current.frameH) * 100;
    setCropPanLeftPct(Math.max(-slackXPct, Math.min(slackXPct, panDragStart.current.left + dxPct)));
    setCropPanTopPct(Math.max(-slackYPct, Math.min(slackYPct, panDragStart.current.top + dyPct)));
  };

  const handleApply = () => {
    if (!image || !imgRef.current) return;
    setIsApplying(true);

    const img = imgRef.current;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;

    const scaleX = img.naturalWidth / img.width;
    const scaleY = img.naturalHeight / img.height;

    if (repositionMode) {
      // No crop tool in this mode — imgRef is still the original, unrotated
      // source image, with the offset drag and rotation applied here together.
      const srcW = img.naturalWidth;
      const srcH = img.naturalHeight;

      // Expand to the rotated bounding box so nothing gets clipped during rotation
      const rad  = (rotation * Math.PI) / 180;
      const cosA = Math.abs(Math.cos(rad));
      const sinA = Math.abs(Math.sin(rad));
      const bboxW = Math.round(srcW * cosA + srcH * sinA);
      const bboxH = Math.round(srcW * sinA + srcH * cosA);

      const naturalOffsetX = offsetX * scaleX;
      const naturalOffsetY = offsetY * scaleY;

      // For non-zero rotation: draw onto an intermediate bounding-box canvas first,
      // then center-crop to the largest inscribed axis-aligned rectangle (eliminates
      // the transparent/background corner gaps that would otherwise require a manual
      // crop step after every small straightening adjustment).
      // For rotation === 0: draw directly onto the output canvas — no behavior change.
      const drawTarget = rotation !== 0 ? document.createElement("canvas") : canvas;
      drawTarget.width  = bboxW;
      drawTarget.height = bboxH;
      const drawCtx = drawTarget === canvas ? ctx : drawTarget.getContext("2d")!;

      // Fill background first — no filter so color adjustments don't tint it
      if (hasTransparency && bgFill) {
        drawCtx.filter = "none";
        drawCtx.fillStyle = bgFill;
        drawCtx.fillRect(0, 0, bboxW, bboxH);
      } else if (hasTransparency && bgImageUrl && bgImgEl.current) {
        drawCtx.filter = "none";
        const bi = bgImgEl.current;
        const scale = Math.max(bboxW / bi.naturalWidth, bboxH / bi.naturalHeight);
        const bw = bi.naturalWidth * scale;
        const bh = bi.naturalHeight * scale;
        drawCtx.drawImage(bi, (bboxW - bw) / 2, (bboxH - bh) / 2, bw, bh);
      }

      // Draw image with color adjustments, offset, and rotation
      drawCtx.save();
      drawCtx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      drawCtx.translate(bboxW / 2 + naturalOffsetX, bboxH / 2 + naturalOffsetY);
      drawCtx.rotate(rad);
      drawCtx.drawImage(img, 0, 0, srcW, srcH, -srcW / 2, -srcH / 2, srcW, srcH);
      drawCtx.restore();

      // Center-crop the intermediate canvas down to the gap-free inscribed rectangle
      if (rotation !== 0) {
        const inner = rotatedRectWithMaxArea(srcW, srcH, rad);
        const innerW = Math.floor(inner.width);
        const innerH = Math.floor(inner.height);
        canvas.width  = innerW;
        canvas.height = innerH;
        ctx.drawImage(drawTarget, (bboxW - innerW) / 2, (bboxH - innerH) / 2, innerW, innerH, 0, 0, innerW, innerH);
      }
    } else {
      // Crop mode — rotation (and, if rotated, the gap-free inscribed-rect
      // trim) is already baked into imgRef's pixels, see the cropSrc effect
      // above — so the crop rectangle from ReactCrop maps directly onto
      // them, and imgRef is already gap-free even when no crop is drawn.
      const hasCrop = completedCrop && completedCrop.width > 0 && completedCrop.height > 0;
      const srcX = hasCrop ? completedCrop!.x * scaleX : 0;
      const srcY = hasCrop ? completedCrop!.y * scaleY : 0;
      const srcW = hasCrop ? completedCrop!.width * scaleX : img.naturalWidth;
      const srcH = hasCrop ? completedCrop!.height * scaleY : img.naturalHeight;

      canvas.width  = Math.round(srcW);
      canvas.height = Math.round(srcH);

      if (hasTransparency && bgFill) {
        ctx.filter = "none";
        ctx.fillStyle = bgFill;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else if (hasTransparency && bgImageUrl && bgImgEl.current) {
        ctx.filter = "none";
        const bi = bgImgEl.current;
        const scale = Math.max(canvas.width / bi.naturalWidth, canvas.height / bi.naturalHeight);
        const bw = bi.naturalWidth * scale;
        const bh = bi.naturalHeight * scale;
        ctx.drawImage(bi, (canvas.width - bw) / 2, (canvas.height - bh) / 2, bw, bh);
      }

      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);
      ctx.filter = "none";
    }

    // Temperature overlay (color compositing — same W3C spec as CSS mix-blend-mode: color)
    // Applied on the final (cropped) canvas so dimensions are correct
    if (temperature !== 0) {
      ctx.save();
      ctx.globalCompositeOperation = "color";
      const overlayOpacity = (Math.abs(temperature) / 100) * 0.20;
      ctx.fillStyle = temperature > 0
        ? `rgba(255, 140, 0, ${overlayOpacity})`
        : `rgba(40, 120, 255, ${overlayOpacity})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    // Vignette on top — radius computed from final canvas so it reaches the corners correctly
    if (vignette > 0) {
      ctx.filter = "none";
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const outerRadius = Math.sqrt(cx * cx + cy * cy);
      const grad = ctx.createRadialGradient(cx, cy, outerRadius * 0.4, cx, cy, outerRadius);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(0,0,0,${(vignette / 100) * 0.75})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const keepTransparent = hasTransparency && !bgFill && !bgImageUrl;
    const format  = keepTransparent ? "image/png" : "image/jpeg";
    const quality = keepTransparent ? 1 : 0.92;
    const ext     = keepTransparent ? "png" : "jpg";
    const name    = fileNameFor(image).replace(/\.[^.]+$/, `.${ext}`);

    try {
      canvas.toBlob((blob) => {
        if (!blob) { setIsApplying(false); return; }
        const newFile    = new File([blob], name, { type: format });
        const newPreview = URL.createObjectURL(newFile);
        if (image.preview.startsWith("blob:")) URL.revokeObjectURL(image.preview);
        if (workingPreview.startsWith("blob:") && workingPreview !== image.preview) {
          URL.revokeObjectURL(workingPreview);
        }
        onApply({ ...image, file: newFile, preview: newPreview, editorSettings: { brightness, contrast, saturation, temperature, vignette, rotation } });
        setIsApplying(false);
        handleClose();
      }, format, quality);
    } catch (err) {
      console.error("Canvas export failed:", err);
      setIsApplying(false);
      toast({ title: "Could not process image", description: "The image could not be edited. Try downloading it and re-uploading.", variant: "destructive" });
    }
  };

  const handleClose = () => {
    if (workingPreview.startsWith("blob:") && image && workingPreview !== image.preview) {
      URL.revokeObjectURL(workingPreview);
    }
    setCrop(undefined);
    setCompletedCrop(undefined);
    setBrightness(DEFAULT_BRIGHTNESS);
    setContrast(DEFAULT_CONTRAST);
    setSaturation(DEFAULT_SATURATION);
    setTemperature(DEFAULT_TEMPERATURE);
    setVignette(DEFAULT_VIGNETTE);
    setRotation(DEFAULT_ROTATION);
    setHasTransparency(false);
    setBgFill(null);
    if (bgImageUrl) { URL.revokeObjectURL(bgImageUrl); setBgImageUrl(null); bgImgEl.current = null; }
    setOffsetX(0);
    setOffsetY(0);
    setRepositionMode(false);
    setPanningCrop(false);
    setCropPanLeftPct(0);
    setCropPanTopPct(0);
    onClose();
  };

  const handleBgImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const inputEl = e.target;
    if (!file) return;
    inputEl.value = "";
    // Browsers can't decode HEIC into an <img>/canvas any more than they can upload
    // it, so convert before loading it — not a full compressImage, since this is
    // an in-editor preview, not an upload (no need to resize/lossy-recompress yet).
    try {
      const converted = await convertHeicToJpeg(file);
      if (bgImageUrl) URL.revokeObjectURL(bgImageUrl);
      const url = URL.createObjectURL(converted);
      setBgImageUrl(url);
      setBgFill(null);
      const img = new window.Image();
      img.onload = () => { bgImgEl.current = img; };
      img.src = url;
    } catch (err) {
      toast({ title: "Photo format issue", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  const applyLastSettings = () => {
    if (!lastSettings) return;
    setBrightness(lastSettings.brightness);
    setContrast(lastSettings.contrast);
    setSaturation(lastSettings.saturation);
    setTemperature(lastSettings.temperature ?? DEFAULT_TEMPERATURE);
    setVignette(lastSettings.vignette);
    setRotation(lastSettings.rotation);
  };

  if (!image) return null;

  const isAdjusted =
    brightness  !== DEFAULT_BRIGHTNESS  ||
    contrast    !== DEFAULT_CONTRAST    ||
    saturation  !== DEFAULT_SATURATION  ||
    temperature !== DEFAULT_TEMPERATURE ||
    vignette    !== DEFAULT_VIGNETTE    ||
    rotation    !== DEFAULT_ROTATION    ||
    hasTransparency                   ||
    offsetX !== 0 || offsetY !== 0    ||
    (completedCrop && completedCrop.width > 0);

  // True while a bake is in flight for the crop tool's current target angle —
  // render an instant CSS-rotated preview instead of waiting on it (see below).
  const isRotationPending = !repositionMode && rotation !== bakedRotation;

  // Pan-frame sizing: the frame's own box is sized via aspect-ratio + the same
  // maxHeight/maxWidth cap the settled crop preview uses, and the background
  // image is sized/positioned via percentage-of-frame — so no pixel
  // measurement is needed to render correctly at any panel width.
  const panGeometry = panningCrop ? getPanGeometry() : { widthPct: 100, heightPct: 100, slackXPct: 0, slackYPct: 0 };
  const panAspect = (() => {
    const { w, h } = srcNaturalDims;
    if (w === 0 || h === 0) return 1;
    const rad = (rotation * Math.PI) / 180;
    const inner = rotatedRectWithMaxArea(w, h, rad);
    return inner.width > 0 && inner.height > 0 ? inner.width / inner.height : w / h;
  })();
  const panImgLeftPct = -(panGeometry.widthPct  - 100) / 2 + cropPanLeftPct;
  const panImgTopPct  = -(panGeometry.heightPct - 100) / 2 + cropPanTopPct;

  // Scale the rotated preview to fill the actual container rather than just
  // the image's own layout box. At 0° no scaling is needed (previewScale=1).
  const _pRad  = (rotation * Math.PI) / 180;
  const _pCosA = Math.abs(Math.cos(_pRad));
  const _pSinA = Math.abs(Math.sin(_pRad));
  let previewScale = 1;
  if (rotation !== 0 && imgRenderedSize.w > 0 && containerSize.w > 0) {
    const bboxW = imgRenderedSize.w * _pCosA + imgRenderedSize.h * _pSinA;
    const bboxH = imgRenderedSize.w * _pSinA + imgRenderedSize.h * _pCosA;
    previewScale = Math.min(containerSize.w / bboxW, containerSize.h / bboxH);
  }

  const previewBg = hasTransparency
    ? bgImageUrl
      ? { backgroundImage: `url(${bgImageUrl})`, backgroundSize: "cover", backgroundPosition: "center" }
      : bgFill
      ? { backgroundColor: bgFill }
      : CHECKERBOARD
    : {};

  const isCustomFill = bgFill && !FILL_PRESETS.find(p => p.color === bgFill) && !bgImageUrl;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-[62rem] flex flex-col max-h-[96dvh] overflow-hidden">

        {/* Header */}
        <DialogHeader className="pb-3 border-b border-gray-100">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-gray-800">
            <Palette size={16} className="text-[#4A90A4]" />
            Edit Photo
          </DialogTitle>
          <p className="text-xs text-gray-600 font-mono mt-0.5 truncate">{fileNameFor(image)}</p>
        </DialogHeader>

        <div className="flex gap-4 overflow-hidden flex-1 min-h-0">

          {/* LEFT: Controls */}
          <div className="w-56 flex-shrink-0 flex flex-col gap-3 overflow-y-scroll min-h-0 pr-1">

            {/* Group 1 — Tools */}
            <div className="rounded-lg border border-gray-200 overflow-hidden flex-shrink-0">
              <SectionLabel>Tools</SectionLabel>
              <div className="p-3 space-y-2 bg-white">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={bgRemoving}
                  onClick={handleRemoveBackground}
                  className="flex items-center gap-1.5 text-[#4A90A4] border-[#4A90A4] hover:bg-[#D1E8E2] w-full justify-center"
                >
                  {bgRemoving
                    ? <><Loader2 size={13} className="animate-spin" /> {bgProgress}</>
                    : <><Scissors size={13} /> Remove Background</>
                  }
                </Button>

                {bgError && (
                  <p className="text-xs text-red-500">{bgError}</p>
                )}

                {hasTransparency && (
                  <Button
                    type="button"
                    variant={repositionMode ? "default" : "outline"}
                    size="sm"
                    onClick={() => setRepositionMode(!repositionMode)}
                    className={`w-full justify-center ${repositionMode
                      ? "flex items-center gap-1.5 bg-[#4A90A4] text-white hover:bg-[#62A8BC]"
                      : "flex items-center gap-1.5 text-[#4A90A4] border-[#4A90A4] hover:bg-[#D1E8E2]"
                    }`}
                  >
                    <Move size={13} /> {repositionMode ? "Done" : "Reposition"}
                  </Button>
                )}

                {/* Auto-crop always centers on the rotated bounding box — this lets an
                    artist shift what survives it, instead of it always being dead-center.
                    Not offered alongside Reposition (hasTransparency) — that already covers
                    the same drag-to-pan need for a background-removed subject. */}
                {rotation !== 0 && !hasTransparency && (
                  <Button
                    type="button"
                    variant={panningCrop ? "default" : "outline"}
                    size="sm"
                    onClick={() => setPanningCrop(!panningCrop)}
                    className={`w-full justify-center ${panningCrop
                      ? "flex items-center gap-1.5 bg-[#4A90A4] text-white hover:bg-[#62A8BC]"
                      : "flex items-center gap-1.5 text-[#4A90A4] border-[#4A90A4] hover:bg-[#D1E8E2]"
                    }`}
                  >
                    <Move size={13} /> {panningCrop ? "Done" : "Adjust Position"}
                  </Button>
                )}

                <p className="text-[11px] text-gray-600 leading-snug">
                  {repositionMode
                    ? "Drag the image to reposition the subject within the frame."
                    : panningCrop
                    ? "Drag to choose what stays inside the auto-cropped frame."
                    : "Drag to select a crop area, or leave blank to keep the full image."
                  }
                </p>
              </div>
            </div>

            {/* Group 2 — Adjustments */}
            <div className="rounded-lg border border-gray-200 overflow-hidden flex-shrink-0">
              <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5 bg-gray-50 border-b border-gray-100">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-600">
                  Adjustments
                </p>
              </div>
              <div className="p-3 space-y-3 bg-white">
                {lastSettings && (
                  <button
                    type="button"
                    onClick={applyLastSettings}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-[#4A90A4] bg-[#EEF5F8] hover:bg-[#D1E8E2] border border-[#C2E0EA] rounded-md py-2 transition-colors"
                  >
                    <Copy size={12} /> Copy previous settings
                  </button>
                )}
                {SLIDERS.map(({ key, label, min, max, step, unit, gradient }) => (
                  <div key={key}>
                    <div className="flex justify-between items-baseline mb-1.5">
                      <span className="text-xs font-medium text-gray-700">{label}</span>
                      {key === "rotation" ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Rotate 90° counter-clockwise"
                            onClick={() => setRotation(r => { const n = r - 90; return n < -180 ? n + 360 : n; })}
                            className="p-0.5 rounded text-gray-500 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors"
                          >
                            <RotateCcw size={13} />
                          </button>
                          <button
                            type="button"
                            title="Rotate 90° clockwise"
                            onClick={() => setRotation(r => { const n = r + 90; return n > 180 ? n - 360 : n; })}
                            className="p-0.5 rounded text-gray-500 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors"
                          >
                            <RotateCw size={13} />
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={rotationInput}
                            onChange={handleRotationInputChange}
                            onBlur={handleRotationInputBlur}
                            onFocus={(e) => e.target.select()}
                            className="w-9 text-[11px] font-mono text-[#4A90A4] tabular-nums text-right bg-transparent border border-transparent hover:border-gray-200 focus:border-[#4A90A4] rounded px-0.5 focus:outline-none ml-1"
                          />
                          <span className="text-[11px] font-mono text-[#4A90A4]">°</span>
                        </div>
                      ) : (
                        <span className="text-[11px] font-mono text-[#4A90A4] tabular-nums">
                          {key === "temperature" && values[key] > 0 ? "+" : ""}{values[key]}{unit}
                        </span>
                      )}
                    </div>
                    <GradientSlider
                      value={values[key]} min={min} max={max} step={step}
                      gradient={gradient} onChange={setters[key]}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Group 3 — Background Fill (only when hasTransparency) */}
            {hasTransparency && (
              <div className="rounded-lg border border-gray-200 overflow-hidden flex-shrink-0">
                <SectionLabel>Background Fill</SectionLabel>
                <div className="p-3 bg-white">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Transparent swatch */}
                    <button
                      type="button"
                      title="Transparent"
                      onClick={() => {
                        setBgFill(null);
                        if (bgImageUrl) { URL.revokeObjectURL(bgImageUrl); setBgImageUrl(null); bgImgEl.current = null; }
                      }}
                      className="relative w-9 h-9 rounded-lg transition-all hover:scale-105 overflow-hidden"
                      style={{
                        ...CHECKERBOARD,
                        border: bgFill === null && !bgImageUrl ? "2.5px solid #4A90A4" : "2px solid #e5e7eb",
                        boxShadow: bgFill === null && !bgImageUrl ? "0 0 0 2px rgba(74,144,164,0.25)" : "none",
                      }}
                    >
                      {bgFill === null && !bgImageUrl && (
                        <Check size={12} className="absolute inset-0 m-auto text-[#4A90A4]"
                          style={{ filter: "drop-shadow(0 0 2px white)" }}
                        />
                      )}
                    </button>

                    {/* Preset swatches */}
                    {FILL_PRESETS.map(({ color, label }) => (
                      <button
                        key={color}
                        type="button"
                        title={label}
                        onClick={() => {
                          setBgFill(color);
                          if (bgImageUrl) { URL.revokeObjectURL(bgImageUrl); setBgImageUrl(null); bgImgEl.current = null; }
                        }}
                        className="relative w-9 h-9 rounded-lg transition-all hover:scale-105"
                        style={{
                          backgroundColor: color,
                          border: bgFill === color && !bgImageUrl ? "2.5px solid #4A90A4" : "2px solid #e5e7eb",
                          boxShadow: bgFill === color && !bgImageUrl ? "0 0 0 2px rgba(74,144,164,0.25)" : "none",
                        }}
                      >
                        {bgFill === color && !bgImageUrl && (
                          <Check size={12} className="absolute inset-0 m-auto text-[#4A90A4]"
                            style={{ filter: "drop-shadow(0 0 2px white)" }}
                          />
                        )}
                      </button>
                    ))}

                    {/* Custom color picker */}
                    <label
                      title="Custom color"
                      className="relative w-9 h-9 rounded-lg border-2 border-dashed flex items-center justify-center cursor-pointer transition-all hover:scale-105 overflow-hidden"
                      style={{
                        backgroundColor: isCustomFill ? bgFill! : undefined,
                        borderColor: isCustomFill ? "#4A90A4" : "#e5e7eb",
                        boxShadow: isCustomFill ? "0 0 0 2px rgba(74,144,164,0.25)" : "none",
                      }}
                    >
                      {!isCustomFill && <Palette size={13} className="text-gray-600" />}
                      {isCustomFill && (
                        <Check size={12} className="absolute inset-0 m-auto text-[#4A90A4]"
                          style={{ filter: "drop-shadow(0 0 2px white)" }}
                        />
                      )}
                      <input
                        type="color"
                        className="sr-only"
                        value={customColor}
                        onChange={(e) => {
                          setCustomColor(e.target.value);
                          setBgFill(e.target.value);
                          if (bgImageUrl) { URL.revokeObjectURL(bgImageUrl); setBgImageUrl(null); bgImgEl.current = null; }
                        }}
                      />
                    </label>

                    {/* Upload background image */}
                    <label
                      title="Upload background image"
                      className="relative w-9 h-9 rounded-lg border-2 border-dashed flex items-center justify-center cursor-pointer transition-all hover:scale-105 overflow-hidden"
                      style={{
                        backgroundImage: bgImageUrl ? `url(${bgImageUrl})` : undefined,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                        borderColor: bgImageUrl ? "#4A90A4" : "#e5e7eb",
                        boxShadow: bgImageUrl ? "0 0 0 2px rgba(74,144,164,0.25)" : "none",
                      }}
                    >
                      {!bgImageUrl && <ImagePlus size={13} className="text-gray-600" />}
                      {bgImageUrl && (
                        <Check size={12} className="absolute inset-0 m-auto text-[#4A90A4]"
                          style={{ filter: "drop-shadow(0 0 2px white)" }}
                        />
                      )}
                      <input type="file" accept="image/*,.heic,.heif" className="sr-only" onChange={handleBgImageUpload} />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Image preview */}
          <div
            ref={previewAreaRef}
            className="flex-1 flex items-center justify-center rounded-lg p-3 overflow-hidden min-h-0"
            style={{
              ...(hasTransparency
                ? previewBg
                : { background: "linear-gradient(135deg, #1e2a35 0%, #2c3e4c 100%)" }),
              boxShadow: "inset 0 2px 8px rgba(0,0,0,0.25)",
            }}
            onMouseMove={repositionMode ? handleDragMove : panningCrop ? handlePanDragMove : undefined}
            onMouseUp={repositionMode ? handleDragEnd : panningCrop ? handlePanDragEnd : undefined}
            onMouseLeave={repositionMode ? handleDragEnd : panningCrop ? handlePanDragEnd : undefined}
          >
            <div className="relative flex items-center justify-center w-full h-full">
              {repositionMode ? (
                <img
                  ref={imgRef}
                  src={workingPreview}
                  alt="Edit"
                  crossOrigin="anonymous"
                  onLoad={onImageLoad}
                  draggable={false}
                  onMouseDown={handleDragStart}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleDragEnd}
                  style={{
                    maxHeight: "100%",
                    maxWidth: "100%",
                    objectFit: "contain",
                    filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
                    display: "block",
                    transform: `translate(${offsetX}px, ${offsetY}px) rotate(${rotation}deg) scale(${previewScale})`,
                    cursor: "grab",
                    userSelect: "none",
                  }}
                />
              ) : panningCrop ? (
                // Fixed-size auto-crop frame with the full rotated image (gap corners
                // included) draggable underneath it — same pattern as BannerEditor's hero
                // image positioning. Sized/positioned entirely via CSS percentage-of-frame,
                // so no pixel measurement is needed except to interpret drag deltas.
                <div
                  ref={panFrameRef}
                  className="relative overflow-hidden rounded"
                  style={{
                    maxHeight: "min(676px, 75vh)",
                    maxWidth: "100%",
                    width: `min(100%, calc(min(676px, 75vh) * ${panAspect}))`,
                    aspectRatio: `${panAspect}`,
                    cursor: "grab",
                  }}
                  onMouseDown={handlePanDragStart}
                  onTouchStart={handlePanTouchStart}
                  onTouchMove={handlePanTouchMove}
                  onTouchEnd={handlePanDragEnd}
                >
                  <img
                    src={bboxSrc || cropSrc || workingPreview}
                    alt="Edit"
                    crossOrigin="anonymous"
                    draggable={false}
                    style={{
                      position: "absolute",
                      left: `${panImgLeftPct}%`,
                      top: `${panImgTopPct}%`,
                      width: `${panGeometry.widthPct}%`,
                      height: `${panGeometry.heightPct}%`,
                      maxWidth: "none",
                      filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
                      userSelect: "none",
                    }}
                  />
                  {temperature !== 0 && (
                    <div style={{
                      position: "absolute", inset: 0, pointerEvents: "none",
                      backgroundColor: temperature > 0
                        ? `rgba(255, 140, 0, ${(temperature / 100) * 0.20})`
                        : `rgba(40, 120, 255, ${(Math.abs(temperature) / 100) * 0.20})`,
                      mixBlendMode: "color",
                    }} />
                  )}
                  {vignette > 0 && (
                    <div style={{
                      position: "absolute", inset: 0, pointerEvents: "none",
                      background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,${(vignette / 100) * 0.75}) 100%)`,
                    }} />
                  )}
                </div>
              ) : isRotationPending ? (
                // A rotation change is queued but not yet baked — rather than wait on the
                // full rotate+trim+encode+reload cycle (which made dragging the slider feel
                // laggy enough to over-rotate), show an instant CSS-only rotation of the last
                // baked bitmap. The crop tool itself sits this out (no ReactCrop mounted) so
                // its selection box can't visually decouple from the image rotating under it;
                // it reappears the moment the real bake catches up and cropSrc updates.
                <div style={{ position: "relative", alignSelf: "center" }}>
                  <img
                    ref={imgRef}
                    src={cropSrc || workingPreview}
                    alt="Edit"
                    crossOrigin="anonymous"
                    onLoad={onImageLoad}
                    style={{
                      maxHeight: "min(676px, 75vh)",
                      maxWidth: "100%",
                      objectFit: "contain",
                      filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
                      display: "block",
                      transform: `rotate(${rotation - bakedRotation}deg)`,
                    }}
                  />
                  {temperature !== 0 && (
                    <div style={{
                      position: "absolute", inset: 0, pointerEvents: "none",
                      backgroundColor: temperature > 0
                        ? `rgba(255, 140, 0, ${(temperature / 100) * 0.20})`
                        : `rgba(40, 120, 255, ${(Math.abs(temperature) / 100) * 0.20})`,
                      mixBlendMode: "color",
                    }} />
                  )}
                  {vignette > 0 && (
                    <div style={{
                      position: "absolute", inset: 0, pointerEvents: "none",
                      background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,${(vignette / 100) * 0.75}) 100%)`,
                    }} />
                  )}
                </div>
              ) : (
                <div
                  style={{
                    position: "relative",
                    alignSelf: "center",
                  }}
                >
                  <ReactCrop
                    crop={crop}
                    onChange={(_, pct) => setCrop(pct)}
                    onComplete={(c) => setCompletedCrop(c)}
                    style={{ maxHeight: "100%", maxWidth: "100%" }}
                  >
                    <img
                      ref={imgRef}
                      src={cropSrc || workingPreview}
                      alt="Edit"
                      crossOrigin="anonymous"
                      onLoad={onImageLoad}
                      style={{
                        maxHeight: "min(676px, 75vh)",
                        maxWidth: "100%",
                        objectFit: "contain",
                        filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
                        display: "block",
                      }}
                    />
                  </ReactCrop>

                  {/* Nested inside the same wrapper (and rotation transform) as the crop/image
                      itself, and scoped to the crop rectangle once one's drawn, so what's shown
                      here is what handleApply will actually bake onto the cropped canvas —
                      not the vignette/temperature spread over the full pre-crop image. */}
                  {temperature !== 0 && (
                    <div style={{
                      position: "absolute", pointerEvents: "none",
                      ...(completedCrop && completedCrop.width > 0 && completedCrop.height > 0
                        ? { left: completedCrop.x, top: completedCrop.y, width: completedCrop.width, height: completedCrop.height }
                        : { inset: 0 }),
                      backgroundColor: temperature > 0
                        ? `rgba(255, 140, 0, ${(temperature / 100) * 0.20})`
                        : `rgba(40, 120, 255, ${(Math.abs(temperature) / 100) * 0.20})`,
                      mixBlendMode: "color",
                    }} />
                  )}
                  {vignette > 0 && (
                    <div style={{
                      position: "absolute", pointerEvents: "none",
                      ...(completedCrop && completedCrop.width > 0 && completedCrop.height > 0
                        ? { left: completedCrop.x, top: completedCrop.y, width: completedCrop.width, height: completedCrop.height }
                        : { inset: 0 }),
                      background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,${(vignette / 100) * 0.75}) 100%)`,
                    }} />
                  )}
                </div>
              )}

              {repositionMode && (
                <>
                  {temperature !== 0 && (
                    <div style={{
                      position: "absolute", inset: 0, pointerEvents: "none",
                      backgroundColor: temperature > 0
                        ? `rgba(255, 140, 0, ${(temperature / 100) * 0.20})`
                        : `rgba(40, 120, 255, ${(Math.abs(temperature) / 100) * 0.20})`,
                      mixBlendMode: "color",
                    }} />
                  )}
                  {vignette > 0 && (
                    <div style={{
                      position: "absolute", inset: 0, pointerEvents: "none",
                      background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,${(vignette / 100) * 0.75}) 100%)`,
                    }} />
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <DialogFooter className="flex items-center gap-2 pt-3 border-t border-gray-100">
          <div className="mr-auto flex items-center gap-2">
            {isAdjusted && (
              <Button type="button" variant="ghost" size="sm"
                className="text-gray-500 hover:text-gray-700 h-8 px-2 text-xs"
                onClick={handleReset}
              >
                <RotateCcw size={12} className="mr-1" /> Reset all
              </Button>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleClose} className="h-8">
            Cancel
          </Button>
          <Button
            type="button" size="sm" onClick={handleApply} disabled={isApplying || panningCrop}
            className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white h-8 min-w-[80px]"
          >
            {isApplying
              ? <><Loader2 size={12} className="mr-1.5 animate-spin" /> Applying...</>
              : "Apply"
            }
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ImageEditor;

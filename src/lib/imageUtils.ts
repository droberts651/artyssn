// Image utility functions for compression and optimized delivery.

// ---------------------------------------------------------------------------
// compressImage
// Resizes and re-encodes an image to JPEG in the browser before upload,
// dramatically reducing storage and bandwidth costs. Skips non-images and
// files already small enough that compression would be counterproductive.
// ---------------------------------------------------------------------------

export type CompressOptions = {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0–1  (0.82 ≈ high quality JPEG)
};

export async function compressImage(
  file: File,
  options: CompressOptions = {},
): Promise<File> {
  const { maxWidth = 1600, maxHeight = 1600, quality = 0.82 } = options;

  // Skip non-images and files already under 150 KB (no meaningful gain)
  if (!file.type.startsWith("image/") || file.size < 150 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) { resolve(file); return; }
          const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
          resolve(new File([blob], name, { type: "image/jpeg", lastModified: Date.now() }));
        },
        "image/jpeg",
        quality,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

// ---------------------------------------------------------------------------
// getImageUrl
// Builds a Supabase Storage image transformation URL for optimised delivery
// (automatic WebP, resizing, quality control). Requires Supabase Pro plan.
// On free tier the transformation endpoint returns a 402, so this function
// returns the original URL unchanged until the project upgrades.
//
// To activate: set VITE_SUPABASE_IMAGE_TRANSFORM=true in your .env and
// upgrade to Supabase Pro.
//
// Usage:
//   <img src={getImageUrl(url, { width: 400, quality: 75 })} />
// ---------------------------------------------------------------------------

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const TRANSFORMS_ENABLED = import.meta.env.VITE_SUPABASE_IMAGE_TRANSFORM === "true";

export type ImageTransformOptions = {
  width?: number;
  height?: number;
  quality?: number; // 1–100
};

export function getImageUrl(
  url: string | null | undefined,
  options: ImageTransformOptions = {},
): string {
  if (!url) return "";
  if (!TRANSFORMS_ENABLED || !SUPABASE_URL) return url;

  const storageBase = `${SUPABASE_URL}/storage/v1/object/public/`;
  if (!url.startsWith(storageBase)) return url;

  const path = url.slice(storageBase.length);
  const slashIdx = path.indexOf("/");
  if (slashIdx === -1) return url;

  const bucket = path.slice(0, slashIdx);
  const filePath = path.slice(slashIdx + 1);

  const params = new URLSearchParams();
  if (options.width)   params.set("width",   String(options.width));
  if (options.height)  params.set("height",  String(options.height));
  if (options.quality) params.set("quality", String(options.quality));

  const query = params.toString();
  return `${SUPABASE_URL}/storage/v1/render/image/public/${bucket}/${filePath}${query ? "?" + query : ""}`;
}

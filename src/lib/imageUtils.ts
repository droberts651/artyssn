// Image utility functions for compression and optimized delivery.

// ---------------------------------------------------------------------------
// convertHeicToJpeg
// iPhones save photos as HEIC by default, which most browsers (Chrome,
// Firefox) can't decode — the file passes an image/* accept filter but the
// canvas in compressImage can't read it, so uploads silently fail. Converts
// to JPEG before that happens.
//
// Conversion runs server-side via the /api/convert-heic Vercel serverless
// function — not the client-side heic2any library (uses `new Function()`
// internally, violating Vercel's CSP) and not the Supabase edge function
// (hit Supabase's CPU time limits on larger photos). Same domain as the
// app, so no CORS or CSP issues, and works identically on localhost/Vercel
// since the URL is relative.
// ---------------------------------------------------------------------------

import { supabase } from "@/lib/supabaseClient";

export function isHeicFile(file: File): boolean {
  return (
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    file.name.toLowerCase().endsWith(".heic") ||
    file.name.toLowerCase().endsWith(".heif")
  );
}

// Some iOS/Edge combinations report HEIC files with type="" or "application/octet-stream",
// bypassing the MIME/extension check above. HEIC files always have 'ftyp' at bytes 4-7
// regardless of reported MIME type, so fall back to reading the magic bytes.
async function isHeicFileAsync(file: File): Promise<boolean> {
  if (isHeicFile(file)) return true; // fast path — no file read needed

  try {
    const buffer = await file.slice(0, 12).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const ftyp  = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    return ftyp === "ftyp" && (
      brand.startsWith("heic") ||
      brand.startsWith("heix") ||
      brand.startsWith("hevc") ||
      brand.startsWith("mif1") ||
      brand.startsWith("msf1")
    );
  } catch {
    return false;
  }
}

export async function convertHeicToJpeg(file: File): Promise<File> {
  if (!(await isHeicFileAsync(file))) return file;

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not authenticated");

    const formData = new FormData();
    formData.append("file", file);

    // Relative URL — same domain, works on localhost and Vercel with no env var
    const response = await fetch("/api/convert-heic", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        // Don't set Content-Type — browser sets it automatically with boundary for FormData
      },
      body: formData,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || `Conversion failed: ${response.status}`);
    }

    const blob = await response.blob();
    const newName = file.name
      .replace(/\.heic$/i, ".jpg")
      .replace(/\.heif$/i, ".jpg");

    return new File([blob], newName, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch (err) {
    console.error("HEIC conversion failed:", err);
    // Don't silently return original — throw so the caller can show a meaningful error
    throw new Error(
      "Could not convert this photo format. Please try a different photo or save it as JPEG from your camera roll."
    );
  }
}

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
  // Convert HEIC/HEIF before anything else — canvas can't decode it natively
  file = await convertHeicToJpeg(file);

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

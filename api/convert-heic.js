import heicConvert from "heic-convert";
import { createClient } from "@supabase/supabase-js";

export const config = {
  api: {
    bodyParser: false,    // We'll parse multipart manually
    responseLimit: "20mb",
  },
};

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50MB — matches the existing converted-file size check
// Multipart framing (boundaries, part headers) adds a little overhead on top
// of the raw file bytes — this is headroom for that, not a second real limit.
const MULTIPART_OVERHEAD_ALLOWANCE = 1 * 1024 * 1024;
export const MAX_BUFFERED_BYTES = MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_ALLOWANCE;

// convert-heic — rate limit config. Not imported from
// supabase/functions/_shared/rateLimiter.ts (Deno-only, different runtime;
// this is a Vercel Node function) — same check_rate_limit RPC, called
// directly. 30/hour: CPU-heavy (heic-convert) against this project's Vercel
// function budget, but a real listing session can reasonably involve
// several HEIC photos across a few items, so this isn't as tight as
// fraud/paid-API-cost endpoints like process-payment (10/hour).
const RATE_LIMIT_ENDPOINT = "convert-heic";
const RATE_LIMIT_MAX_REQUESTS = 30;
const RATE_LIMIT_WINDOW_SECONDS = 3600;

export class PayloadTooLargeError extends Error {}

// Helper to read multipart form data from the raw request. Enforces
// MAX_BUFFERED_BYTES while streaming in, not just via an upfront
// Content-Length check — a missing/understated Content-Length header would
// otherwise let the whole body still get buffered into memory before the
// existing post-parse size check ever ran.
export async function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BUFFERED_BYTES) {
        req.destroy();
        reject(new PayloadTooLargeError("File too large (max 50MB)"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Extract a file from raw multipart body
export function extractFileFromMultipart(body, contentType) {
  const boundary = contentType.split("boundary=")[1];
  if (!boundary) throw new Error("No boundary in content type");

  const boundaryBuffer = Buffer.from(`--${boundary}`);
  const parts = [];
  let start = 0;

  // Find all boundary positions
  while (true) {
    const idx = body.indexOf(boundaryBuffer, start);
    if (idx === -1) break;
    if (start > 0) {
      parts.push(body.slice(start, idx - 2)); // -2 for \r\n before boundary
    }
    start = idx + boundaryBuffer.length + 2; // +2 for \r\n after boundary
  }

  for (const part of parts) {
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd === -1) continue;
    const headers = part.slice(0, headerEnd).toString();
    const fileData = part.slice(headerEnd + 4);

    if (headers.includes('name="file"')) {
      // Extract filename — the raw multipart value is attacker-controlled
      // free text (whatever the client sends as the form field's filename),
      // and it later feeds a Content-Disposition header. [^"]+ alone allows
      // CR/LF; Node's setHeader rejects those with a thrown error rather
      // than actually injecting a header, but that's Node's own protection,
      // not this code's — sanitize explicitly instead of relying on it.
      const filenameMatch = headers.match(/filename="([^"]+)"/);
      const rawFilename = filenameMatch ? filenameMatch[1] : "upload.heic";
      const filename = rawFilename.replace(/[^A-Za-z0-9._-]/g, "_") || "upload.heic";
      return { buffer: fileData, filename };
    }
  }
  throw new Error("No file field found in form data");
}

export default async function handler(req, res) {
  // CORS headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // Auth check using Supabase
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const supabase = createClient(
      process.env.VITE_SUPABASE_URL,
      process.env.VITE_SUPABASE_ANON_KEY
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace("Bearer ", "")
    );

    if (authError || !user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Rate limit — same Postgres sliding-window RPC the Supabase edge
    // functions use (see supabase/functions/_shared/rateLimiter.ts for the
    // Deno version of this same call). Fails open on a DB error so a
    // rate-limit table issue never blocks a real upload.
    try {
      const { data: allowed, error: rateLimitError } = await supabase.rpc("check_rate_limit", {
        p_identifier: user.id,
        p_endpoint: RATE_LIMIT_ENDPOINT,
        p_max_requests: RATE_LIMIT_MAX_REQUESTS,
        p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
      });
      if (rateLimitError) {
        console.error("[convert-heic] rate limit DB error:", rateLimitError.message);
      } else if (allowed === false) {
        return res.status(429).json({ error: "You've reached the limit for this action. Please try again in a little while." });
      }
    } catch (rateLimitErr) {
      console.error("[convert-heic] rate limit check failed:", rateLimitErr);
      // Fail open — same policy as every other rate-limited endpoint in this project.
    }

    // Reject obviously-oversized requests before ever reading the body.
    const contentLength = parseInt(req.headers["content-length"] || "0", 10);
    if (contentLength > MAX_BUFFERED_BYTES) {
      return res.status(400).json({ error: "File too large (max 50MB)" });
    }

    // Parse the multipart body
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      return res.status(400).json({ error: "Expected multipart/form-data" });
    }

    const body = await parseMultipart(req);
    const { buffer, filename } = extractFileFromMultipart(body, contentType);

    // Size check — 50MB max (belt-and-suspenders with the streaming cap in
    // parseMultipart and the Content-Length check above; this is the final
    // check against the actual decoded file content).
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return res.status(400).json({ error: "File too large (max 50MB)" });
    }

    // Convert HEIC → JPEG using heic-convert (Node.js, no CSP issues)
    const outputBuffer = await heicConvert({
      buffer: buffer,
      format: "JPEG",
      quality: 0.9,
    });

    const newFilename = filename
      .replace(/\.heic$/i, ".jpg")
      .replace(/\.heif$/i, ".jpg");

    // Return JPEG
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Content-Disposition", `attachment; filename="${newFilename}"`);
    res.setHeader("X-Original-Filename", newFilename);
    res.status(200).send(Buffer.from(outputBuffer));

  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return res.status(400).json({ error: err.message });
    }
    console.error("HEIC conversion error:", err);
    res.status(500).json({ error: "Conversion failed", detail: err.message });
  }
}

import heicConvert from "heic-convert";
import { createClient } from "@supabase/supabase-js";

export const config = {
  api: {
    bodyParser: false,    // We'll parse multipart manually
    responseLimit: "20mb",
  },
};

// Helper to read multipart form data from the raw request
async function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Extract a file from raw multipart body
function extractFileFromMultipart(body, contentType) {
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
      // Extract filename
      const filenameMatch = headers.match(/filename="([^"]+)"/);
      const filename = filenameMatch ? filenameMatch[1] : "upload.heic";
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

    // Parse the multipart body
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      return res.status(400).json({ error: "Expected multipart/form-data" });
    }

    const body = await parseMultipart(req);
    const { buffer, filename } = extractFileFromMultipart(body, contentType);

    // Size check — 50MB max
    if (buffer.length > 50 * 1024 * 1024) {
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
    console.error("HEIC conversion error:", err);
    res.status(500).json({ error: "Conversion failed", detail: err.message });
  }
}

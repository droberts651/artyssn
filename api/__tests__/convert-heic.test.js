import { describe, it, expect, vi } from "vitest";
import {
  parseMultipart,
  extractFileFromMultipart,
  PayloadTooLargeError,
  MAX_BUFFERED_BYTES,
} from "../convert-heic.js";

// A minimal stand-in for Node's IncomingMessage — just enough EventEmitter
// shape for parseMultipart's req.on("data"/"end"/"error") + req.destroy().
function makeMockReq() {
  const handlers = {};
  return {
    on(event, cb) {
      handlers[event] = cb;
      return this;
    },
    emit(event, ...args) {
      handlers[event]?.(...args);
    },
    destroy: vi.fn(),
  };
}

describe("parseMultipart", () => {
  it("resolves with the concatenated body when under the size cap", async () => {
    const req = makeMockReq();
    const promise = parseMultipart(req);
    req.emit("data", Buffer.from("hello "));
    req.emit("data", Buffer.from("world"));
    req.emit("end");
    const body = await promise;
    expect(body.toString()).toBe("hello world");
  });

  it("rejects with PayloadTooLargeError and stops reading once the streamed size exceeds the cap", async () => {
    // This is the actual gap the report described: the old code buffered
    // the entire body before ever checking size. This test would fail
    // against that old behavior (it would just resolve with the oversized
    // buffer) — it only passes because parseMultipart now enforces the cap
    // while still reading, not after.
    const req = makeMockReq();
    const promise = parseMultipart(req);
    const oversizedChunk = Buffer.alloc(MAX_BUFFERED_BYTES + 1);
    req.emit("data", oversizedChunk);

    await expect(promise).rejects.toBeInstanceOf(PayloadTooLargeError);
    expect(req.destroy).toHaveBeenCalledOnce();
  });

  it("rejects when the underlying stream errors", async () => {
    const req = makeMockReq();
    const promise = parseMultipart(req);
    req.emit("error", new Error("socket hang up"));
    await expect(promise).rejects.toThrow("socket hang up");
  });
});

describe("extractFileFromMultipart", () => {
  const boundary = "----testboundary123";
  const contentType = `multipart/form-data; boundary=${boundary}`;

  function buildPart(dispositionExtra, fileContent) {
    return Buffer.from(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"${dispositionExtra}\r\n` +
      `Content-Type: image/heic\r\n\r\n` +
      fileContent +
      `\r\n--${boundary}--\r\n`
    );
  }

  it("extracts a normal filename and the file content unchanged", () => {
    const body = buildPart('; filename="photo.heic"', "FAKEHEICBYTES");
    const { filename, buffer } = extractFileFromMultipart(body, contentType);
    expect(filename).toBe("photo.heic");
    expect(buffer.toString()).toBe("FAKEHEICBYTES");
  });

  it("strips CR/LF from a filename attempting a header-injection-style payload", () => {
    // No literal `"` in the payload itself — the attribute value genuinely
    // spans from the opening quote to the one this test adds at the end,
    // exactly like a raw (non-browser) client could construct by hand.
    const maliciousFilename = "evil.jpg\r\nSet-Cookie: pwned=1";
    const body = buildPart(`; filename="${maliciousFilename}"`, "DATA");

    const { filename } = extractFileFromMultipart(body, contentType);

    expect(filename).not.toMatch(/[\r\n]/);
    expect(filename).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it("sanitizes other characters outside [A-Za-z0-9._-] (spaces, slashes, unicode)", () => {
    const body = buildPart('; filename="weird name/étc?.jpg"', "DATA");
    const { filename } = extractFileFromMultipart(body, contentType);
    expect(filename).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it("falls back to a safe default filename when none is provided", () => {
    const body = buildPart("", "DATA");
    const { filename } = extractFileFromMultipart(body, contentType);
    expect(filename).toBe("upload.heic");
  });

  it("throws when there is no file field in the form data", () => {
    const body = Buffer.from(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="other"\r\n\r\n` +
      "not a file" +
      `\r\n--${boundary}--\r\n`
    );
    expect(() => extractFileFromMultipart(body, contentType)).toThrow("No file field found");
  });
});

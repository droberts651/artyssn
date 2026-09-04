import { describe, it, expect } from "vitest";
import { safeExternalUrl } from "../safeUrl";

describe("safeExternalUrl", () => {
  it("passes through a valid https URL", () => {
    expect(safeExternalUrl("https://example.com/portfolio")).toBe("https://example.com/portfolio");
  });

  it("passes through a valid http URL", () => {
    expect(safeExternalUrl("http://example.com")).toBe("http://example.com/");
  });

  it("rejects a javascript: URL", () => {
    expect(safeExternalUrl("javascript:alert(document.cookie)")).toBeNull();
  });

  it("rejects a javascript: URL regardless of case", () => {
    expect(safeExternalUrl("JavaScript:alert(1)")).toBeNull();
  });

  it("rejects a javascript: URL with leading whitespace", () => {
    expect(safeExternalUrl("  javascript:alert(1)")).toBeNull();
  });

  it("rejects a data: URL", () => {
    expect(safeExternalUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
  });

  it("rejects a mailto: URL", () => {
    expect(safeExternalUrl("mailto:someone@example.com")).toBeNull();
  });

  it("rejects a plain handle with no scheme", () => {
    expect(safeExternalUrl("@my_handle")).toBeNull();
  });

  it("rejects a relative path", () => {
    expect(safeExternalUrl("/some/path")).toBeNull();
  });

  it("rejects an empty string", () => {
    expect(safeExternalUrl("")).toBeNull();
  });

  it("rejects null and undefined", () => {
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });
});

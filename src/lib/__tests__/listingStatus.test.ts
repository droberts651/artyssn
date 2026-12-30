import { describe, expect, it } from "vitest";
import { listingEditorStatus, listingSaveState, republishedListingStatus } from "../listingStatus";

describe("listing status transitions", () => {
  it("marks the entire listing sold and clears its available stock", () => {
    expect(listingSaveState("sold", 3, "active")).toEqual({ status: "sold", quantity: 0 });
  });

  it("preserves an existing on-platform sold-out listing when editing", () => {
    expect(listingEditorStatus("sold_out")).toBe("sold");
    expect(listingSaveState("sold", 0, "sold_out")).toEqual({ status: "sold_out", quantity: 0 });
  });

  it("allows sold work to be republished after restocking", () => {
    expect(listingSaveState("active", 2, "sold")).toEqual({ status: "active", quantity: 2 });
  });

  it("restores the appropriate status when an unpublished listing is published", () => {
    expect(republishedListingStatus(0, "2026-12-30T12:00:00Z")).toBe("sold");
    expect(republishedListingStatus(0, null)).toBe("sold_out");
    expect(republishedListingStatus(2, null)).toBe("active");
  });
});

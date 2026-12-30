export type ListingEditorStatus = "active" | "inactive" | "sold";

export function listingEditorStatus(status: string | null): ListingEditorStatus {
  if (status === "sold" || status === "sold_out") return "sold";
  return status === "inactive" ? "inactive" : "active";
}

export function listingSaveState(status: ListingEditorStatus, quantity: number, originalStatus: string) {
  return {
    status: status === "sold" && originalStatus === "sold_out" ? "sold_out" : status,
    quantity: status === "sold" ? 0 : quantity,
  };
}

export function republishedListingStatus(quantity: number, soldOffPlatformAt: string | null) {
  return quantity > 0 ? "active" : soldOffPlatformAt ? "sold" : "sold_out";
}

import { describe, expect, it } from "vitest";
import { currentPrice, dateInputValue, isSaleActive, isValidSalePercent, saleEndsAtFromDate } from "@/lib/sale";

describe("sale helpers", () => {
  it("uses the discounted price only when one is provided", () => {
    expect(currentPrice({ price: 40, sale_price: 28.8 })).toBe(28.8);
    expect(currentPrice({ price: 40, sale_price: null })).toBe(40);
  });

  it("accepts blank or a whole percent from 1 to 90", () => {
    expect(["", "1", "90"].every(isValidSalePercent)).toBe(true);
    expect(["0", "91", "12.5", "abc"].some(isValidSalePercent)).toBe(false);
  });

  it("keeps a sale running through the end of its last day", () => {
    const endsAt = saleEndsAtFromDate("2030-03-15")!;
    expect(dateInputValue(endsAt)).toBe("2030-03-15");
    expect(isSaleActive(20, endsAt, new Date(2030, 2, 15, 23, 0))).toBe(true);
    expect(isSaleActive(20, endsAt, new Date(2030, 2, 16, 0, 1))).toBe(false);
    expect(isSaleActive(20, saleEndsAtFromDate(""))).toBe(true);
  });
});

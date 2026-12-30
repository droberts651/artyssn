import { describe, expect, it } from "vitest";
import { priceCart, type DealLine } from "../../../supabase/functions/_shared/deal";

const line = (id: string, listCents: number, extra: Partial<DealLine> = {}): DealLine => ({
  id, artistId: "a", quantity: 1, listCents, priceCents: listCents, percent: 50, ...extra,
});

describe("priceCart", () => {
  it("discounts the cheaper of two items", () => {
    expect(priceCart([line("x", 6000), line("y", 10000)]).totalCents).toBe(13000);
  });

  it("pairs the most expensive with the next most expensive", () => {
    const result = priceCart([line("a", 10000), line("b", 8000), line("c", 4000), line("d", 2000)]);
    expect(result.totalCents).toBe(10000 + 4000 + 4000 + 1000);
    expect(result.savingsCents).toBe(5000);
  });

  it("pairs units of the same item and leaves the odd one at full price", () => {
    const result = priceCart([line("x", 1000, { quantity: 3 })]);
    expect(result.totalCents).toBe(2500);
    expect(result.rows.filter((r) => r.pair !== null)).toHaveLength(2);
  });

  it("does not pair across shops or with items that don't qualify", () => {
    expect(priceCart([line("x", 1000), line("y", 1000, { artistId: "b" })]).savingsCents).toBe(0);
    expect(priceCart([line("x", 1000), line("addon", 500, { percent: null })]).savingsCents).toBe(0);
  });

  it("uses sales instead of the deal when they save more", () => {
    const result = priceCart([
      line("x", 10000, { priceCents: 3000 }),
      line("y", 10000, { priceCents: 3000 }),
    ]);
    expect(result.totalCents).toBe(6000);
    expect(result.rows.every((r) => r.pair === null)).toBe(true);
  });

  it("can sell one item on sale and pair the others", () => {
    const result = priceCart([
      line("a", 10000, { priceCents: 5000 }),
      line("b", 10000),
      line("c", 10000),
    ]);
    expect(result.totalCents).toBe(5000 + 15000);
  });

  it("remembers what each half would cost on its own", () => {
    const { rows } = priceCart([line("x", 10000, { priceCents: 9000 }), line("y", 6000)]);
    expect(rows.map((r) => [r.unitCents, r.standaloneCents])).toEqual([[10000, 9000], [3000, 6000]]);
  });
});

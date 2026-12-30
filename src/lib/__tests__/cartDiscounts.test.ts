import { describe, it, expect } from "vitest";
import { cartDiscounts } from "@/lib/cartDiscounts";

const bowl = { id: "bowl", artistId: "a", quantity: 1, listCents: 6500, priceCents: 6500, percent: 10 };
const clock = { id: "clock", artistId: "a", quantity: 1, listCents: 5500, priceCents: 4950, percent: 10 };

describe("cartDiscounts", () => {
  it("shows the sale, and that it doesn't combine, when the sale ties the deal", () => {
    const d = cartDiscounts([bowl, clock]);
    expect(d).toMatchObject({ listCents: 12000, saleCents: 550, bogoCents: 0, totalCents: 11450 });
    expect(d.byId.clock.notes).toEqual(["Sale: 10% off (doesn't combine with buy one, get one)"]);
    expect(d.byId.bowl.notes).toEqual([]);
  });

  it("credits the deal when it beats the sale", () => {
    const d = cartDiscounts([bowl, { ...clock, percent: 50 }]);
    expect(d).toMatchObject({ saleCents: 0, bogoCents: 2750, totalCents: 9250 });
    expect(d.byId.clock.notes).toEqual(["Buy one, get one: 50% off"]);
  });
});

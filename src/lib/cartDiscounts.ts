import { priceCart, type DealLine } from "@/lib/deal";

export type LineDiscount = {
  listCents: number;
  totalCents: number;
  notes: string[];
};

/** Breaks the cart total down into what each line saves, and why. */
export function cartDiscounts(lines: DealLine[]) {
  const { rows, totalCents } = priceCart(lines);
  const shopUnits = new Map<string, number>();
  for (const l of lines) shopUnits.set(l.artistId, (shopUnits.get(l.artistId) ?? 0) + l.quantity);

  let listCents = 0;
  let saleCents = 0;
  const byId: Record<string, LineDiscount> = {};

  for (const line of lines) {
    const own = rows.filter((r) => r.id === line.id);
    const list = line.listCents * line.quantity;
    const total = own.reduce((sum, r) => sum + r.unitCents * r.quantity, 0);
    const salePercent = Math.round((1 - line.priceCents / line.listCents) * 100);
    const onSale = line.priceCents < line.listCents;
    const notes = new Set<string>();

    for (const row of own) {
      if (row.pair !== null) {
        if (row.unitCents < line.listCents) notes.add(`Buy one, get one: ${line.percent}% off`);
        else if (onSale) notes.add("Full price for buy one, get one, which saves you more than the sale");
      } else if (onSale) {
        saleCents += (line.listCents - row.unitCents) * row.quantity;
        const hasPartner = !!line.percent && (shopUnits.get(line.artistId) ?? 0) > 1;
        notes.add(hasPartner
          ? `Sale: ${salePercent}% off (doesn't combine with buy one, get one)`
          : `Sale: ${salePercent}% off`);
      }
    }

    listCents += list;
    byId[line.id] = { listCents: list, totalCents: total, notes: [...notes] };
  }

  return { byId, listCents, saleCents, bogoCents: listCents - totalCents - saleCents, totalCents };
}

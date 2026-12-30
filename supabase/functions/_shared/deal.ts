// "Buy one, get one X% off" pricing, shared by the cart and process-payment.

export type DealLine = {
  id: string;
  artistId: string;
  quantity: number;
  listCents: number;
  /** Unit price without the deal (after any item or store sale). */
  priceCents: number;
  /** The shop's active deal for this item; null/undefined if it doesn't qualify. */
  percent?: number | null;
};

export type PricedRow = {
  id: string;
  quantity: number;
  unitCents: number;
  /** Set on both halves of a pair; rows with the same number belong together. */
  pair: number | null;
  /** What this unit would have cost without the deal. */
  standaloneCents: number;
};

type Unit = { line: DealLine; dealCents: number };
type Step = { cost: number; open: Unit | null; rows: PricedRow[] } | null;

/**
 * The deal works from list prices and never combines with sales: each unit is
 * either bought at its own price or is half of a pair, whichever costs the
 * buyer least. Within pairs, the cheaper unit is the discounted one.
 */
function priceShop(lines: DealLine[], nextPair: () => number): PricedRow[] {
  const units: Unit[] = lines
    .flatMap((line) => Array.from({ length: line.quantity }, () => ({
      line,
      dealCents: Math.round((line.listCents * (100 - (line.percent ?? 0))) / 100),
    })))
    .sort((a, b) => b.line.listCents - a.line.listCents || a.line.id.localeCompare(b.line.id));

  const single = ({ line }: Unit): PricedRow => ({
    id: line.id, quantity: 1, unitCents: line.priceCents, pair: null, standaloneCents: line.priceCents,
  });
  const cheaper = (a: Step, b: Step): Step => (!a || (b && b.cost < a.cost) ? b : a);

  // Cheapest way so far with no unit waiting for a partner, and with one waiting.
  let closed: Step = { cost: 0, open: null, rows: [] };
  let waiting: Step = null;

  for (const unit of units) {
    const alone = (s: Step): Step =>
      s && { cost: s.cost + unit.line.priceCents, open: s.open, rows: [...s.rows, single(unit)] };

    let nextClosed = alone(closed);
    let nextWaiting = alone(waiting);

    if (unit.line.percent) {
      if (closed) {
        nextWaiting = cheaper(nextWaiting, { cost: closed.cost + unit.line.listCents, open: unit, rows: closed.rows });
      }
      if (waiting?.open) {
        const pair = nextPair();
        const first = waiting.open.line;
        nextClosed = cheaper(nextClosed, {
          cost: waiting.cost + unit.dealCents,
          open: null,
          rows: [
            ...waiting.rows,
            { id: first.id, quantity: 1, unitCents: first.listCents, pair, standaloneCents: first.priceCents },
            { id: unit.line.id, quantity: 1, unitCents: unit.dealCents, pair, standaloneCents: unit.line.priceCents },
          ],
        });
      }
    }
    closed = nextClosed;
    waiting = nextWaiting;
  }
  // A unit still waiting would pay list price, which is never cheaper.
  return closed!.rows;
}

export function priceCart(lines: DealLine[]) {
  let pairs = 0;
  const shops = new Map<string, DealLine[]>();
  for (const line of lines) {
    shops.set(line.artistId, [...(shops.get(line.artistId) ?? []), line]);
  }

  const rows: PricedRow[] = [];
  for (const shopLines of shops.values()) {
    for (const row of priceShop(shopLines, () => ++pairs)) {
      // Merge identical full-price units back into one order line.
      const same = row.pair === null &&
        rows.find((r) => r.pair === null && r.id === row.id && r.unitCents === row.unitCents);
      if (same) same.quantity += row.quantity;
      else rows.push({ ...row });
    }
  }

  const totalCents = rows.reduce((sum, r) => sum + r.unitCents * r.quantity, 0);
  const withoutDealCents = lines.reduce((sum, l) => sum + l.priceCents * l.quantity, 0);
  return { rows, totalCents, savingsCents: withoutDealCents - totalCents };
}

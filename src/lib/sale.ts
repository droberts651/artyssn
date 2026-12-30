export const MAX_SALE_PERCENT = 90;

type Priced = { price: number; sale_price?: number | null };

/** What the buyer pays now; `sale_price` is computed by the database. */
export function currentPrice(item: Priced): number {
  return Number(item.sale_price ?? item.price);
}

export function isValidSalePercent(value: string): boolean {
  if (value.trim() === "") return true;
  const percent = Number(value);
  return Number.isInteger(percent) && percent >= 1 && percent <= MAX_SALE_PERCENT;
}

export function isSaleActive(
  percent: number | null | undefined,
  endsAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  return !!percent && (!endsAt || new Date(endsAt) > now);
}

/** `yyyy-mm-dd` from a date input → the last moment of that day, local time. */
export function saleEndsAtFromDate(date: string): string | null {
  if (!date) return null;
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
}

export function dateInputValue(value: string | Date): string {
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

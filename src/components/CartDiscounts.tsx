import { useCartStore, dealLines, type CartItem } from "@/store/cartStore";
import { cartDiscounts } from "@/lib/cartDiscounts";

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function useCartDiscounts() {
  const items = useCartStore((s) => s.items);
  const dealInfo = useCartStore((s) => s.dealInfo);
  return cartDiscounts(dealLines(items, dealInfo));
}

/** A cart line's total, showing the original price and the discount applied. */
export function CartLineAmount({ item }: { item: CartItem }) {
  const line = useCartDiscounts().byId[item.id];
  if (!line) return null;
  const discounted = line.totalCents < line.listCents;

  return (
    <div className="text-right">
      {discounted && <div className="text-sm text-gray-400 line-through">{money(line.listCents)}</div>}
      <div className="font-medium">{money(line.totalCents)}</div>
      {line.notes.map((note) => (
        <div key={note} className="text-xs text-red-600 max-w-[11rem] ml-auto">{note}</div>
      ))}
    </div>
  );
}

/** Summary rows leading from the original price down to the subtotal. */
export function CartSavingsRows({ className = "" }: { className?: string }) {
  const { listCents, saleCents, bogoCents } = useCartDiscounts();
  if (saleCents + bogoCents <= 0) return null;

  return (
    <>
      <div className={`flex justify-between ${className}`}>
        <span className="text-gray-600">Original price</span>
        <span>{money(listCents)}</span>
      </div>
      {saleCents > 0 && (
        <div className={`flex justify-between text-red-600 ${className}`}>
          <span>Sale discount</span>
          <span>−{money(saleCents)}</span>
        </div>
      )}
      {bogoCents > 0 && (
        <div className={`flex justify-between text-red-600 ${className}`}>
          <span>Buy one, get one savings</span>
          <span>−{money(bogoCents)}</span>
        </div>
      )}
    </>
  );
}

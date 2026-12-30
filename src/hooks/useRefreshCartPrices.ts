import { useEffect } from "react";
import { useCartStore } from "@/store/cartStore";

/** Keeps cart prices current as sales start, end, or change. */
export function useRefreshCartPrices() {
  const priceKey = useCartStore((s) => s.items.map((i) => `${i.id}:${i.price}`).join(","));
  useEffect(() => {
    void useCartStore.getState().refreshPrices();
  }, [priceKey]);
}

import { currentPrice } from "@/lib/sale";

/** Price text; when discounted, adds the crossed-out list price and a Sale badge. */
const PriceTag = ({ item }: { item: { price: number; sale_price?: number | null } }) => {
  const price = currentPrice(item);
  if (price >= item.price) return <>${item.price.toFixed(2)}</>;

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <span>${price.toFixed(2)}</span>
      <s className="text-[0.8em] font-normal text-gray-500">
        <span className="sr-only">Original price </span>${item.price.toFixed(2)}
      </s>
      <span className="self-center rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none text-white">
        Sale
      </span>
    </span>
  );
};

export default PriceTag;

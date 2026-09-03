import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Package, PackagePlus } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useCartStore, CartItem } from "@/store/cartStore";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AddonItemSummary } from "@/lib/itemFormConstants";

// Drop-in replacement for calling cartStore.addItem directly from a grid card's
// "quick add" button. If the item has suggested add-ons linked via item_addons,
// a small dialog opens to let the customer opt in before anything is added to
// the cart; otherwise it adds the item immediately, same as before.
export const useAddonPrompt = () => {
  const { addItem } = useCartStore();
  const [pending, setPending] = useState<{ item: CartItem; addons: AddonItemSummary[] } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const promptAddToCart = async (item: CartItem) => {
    const { data } = await supabase
      .from("item_addons")
      .select("items!addon_item_id ( id, title, price, image_url, quantity )")
      .eq("item_id", item.id);

    const addons = ((data || []) as unknown as { items: AddonItemSummary | null }[])
      .map((row) => row.items)
      .filter((addon): addon is AddonItemSummary => !!addon);

    if (addons.length === 0) {
      addItem(item);
      toast({ title: "Added to cart", description: `${item.name} added to your cart` });
      return;
    }

    setSelected(new Set());
    setPending({ item, addons });
  };

  const toggleAddon = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const confirmAdd = () => {
    if (!pending) return;
    addItem(pending.item);

    let addonCount = 0;
    for (const addon of pending.addons) {
      if (selected.has(addon.id)) {
        addItem({ id: addon.id, name: addon.title, price: addon.price, quantity: 1, image: addon.image_url || "" });
        addonCount++;
      }
    }

    toast({
      title: "Added to cart",
      description: addonCount > 0
        ? `${pending.item.name} + ${addonCount} add-on${addonCount === 1 ? "" : "s"} added`
        : `${pending.item.name} added to your cart`,
    });
    setPending(null);
  };

  const AddonPromptDialog = () => (
    <Dialog open={!!pending} onOpenChange={(open) => { if (!open) setPending(null); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus size={18} className="text-[#4A90A4]" />
            Add a suggested add-on?
          </DialogTitle>
          <DialogDescription>
            {pending && `Goes great with ${pending.item.name}.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          {pending?.addons.map((addon) => {
            const outOfStock = addon.quantity <= 0;
            const isSelected = selected.has(addon.id);
            return (
              <div
                key={addon.id}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border transition-all ${
                  isSelected ? "border-[#4A90A4] bg-[#f0f9f9]" : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => toggleAddon(addon.id)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
                    isSelected ? "bg-[#4A90A4]" : "border-2 border-gray-300"
                  }`}>
                    {isSelected && <Check size={12} className="text-white" />}
                  </div>
                  {addon.image_url ? (
                    <img src={addon.image_url} alt={addon.title} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-10 h-10 rounded flex-shrink-0 flex items-center justify-center bg-gray-100 text-gray-300">
                      <Package size={16} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{addon.title}</p>
                    <p className="text-xs text-gray-500">
                      ${addon.price.toFixed(2)}{outOfStock ? " — Out of stock" : ""}
                    </p>
                  </div>
                </button>
                <Link
                  to={`/product/${addon.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#4A90A4] hover:underline flex-shrink-0"
                >
                  More info
                </Link>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={() => setPending(null)}>Cancel</Button>
          <Button className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white" onClick={confirmAdd}>
            Add to Cart
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return { promptAddToCart, AddonPromptDialog };
};

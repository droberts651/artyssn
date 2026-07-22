import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { getErrorMessage } from "@/lib/errorUtils";
import { AddonItemSummary } from "@/lib/itemFormConstants";

export const useItemAddons = (userId: string | undefined, itemId?: string) => {
  const [availableAddons, setAvailableAddons] = useState<AddonItemSummary[]>([]);
  const [linkedAddonIds, setLinkedAddonIds] = useState<Set<string>>(new Set());
  const [isLoadingAddons, setIsLoadingAddons] = useState(true);

  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      setIsLoadingAddons(true);
      try {
        const { data: addons } = await supabase
          .from("items")
          .select("id, title, price, image_url, quantity")
          .eq("artist_id", userId)
          .eq("is_addon", true)
          .order("created_at", { ascending: false });

        setAvailableAddons(addons || []);

        if (itemId) {
          const { data: linked } = await supabase
            .from("item_addons")
            .select("addon_item_id")
            .eq("item_id", itemId);
          setLinkedAddonIds(new Set((linked || []).map((a) => a.addon_item_id)));
        }
      } catch (err) {
        console.error("Failed to load add-ons:", getErrorMessage(err));
      } finally {
        setIsLoadingAddons(false);
      }
    };
    load();
  }, [userId, itemId]);

  const toggleAddon = (addon: AddonItemSummary) => {
    setLinkedAddonIds((prev) => {
      const next = new Set(prev);
      if (next.has(addon.id)) { next.delete(addon.id); } else { next.add(addon.id); }
      return next;
    });
  };

  return { availableAddons, linkedAddonIds, isLoadingAddons, toggleAddon };
};

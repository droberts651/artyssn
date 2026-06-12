import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";

export function useWishlist() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const queryKey = ["wishlist", user?.id ?? null];

  const { data: wishlistedIds = [] } = useQuery<string[]>({
    queryKey,
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("wishlists")
        .select("item_id")
        .eq("user_id", user.id);
      return (data ?? []).map((r: { item_id: string }) => r.item_id);
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  const wishlistSet = useMemo(() => new Set(wishlistedIds), [wishlistedIds]);

  const mutation = useMutation({
    mutationFn: async (itemId: string) => {
      if (!user) throw new Error("unauthenticated");
      const adding = !wishlistSet.has(itemId);
      if (adding) {
        await supabase.from("wishlists").insert({ user_id: user.id, item_id: itemId });
      } else {
        await supabase.from("wishlists").delete().eq("user_id", user.id).eq("item_id", itemId);
      }
      return adding;
    },
    onMutate: async (itemId: string) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<string[]>(queryKey) ?? [];
      const adding = !wishlistSet.has(itemId);
      queryClient.setQueryData<string[]>(
        queryKey,
        adding ? [...prev, itemId] : prev.filter((id) => id !== itemId)
      );
      return { prev };
    },
    onError: (_err, _itemId, context) => {
      if (context?.prev) queryClient.setQueryData(queryKey, context.prev);
      toast({ title: "Could not update wishlist", variant: "destructive" });
    },
    onSuccess: (adding) => {
      toast({ title: adding ? "Saved to wishlist" : "Removed from wishlist" });
    },
  });

  const toggleWishlist = (itemId: string) => {
    if (!user) {
      toast({
        title: "Sign in to save items",
        description: "Create a free account to build your wishlist.",
      });
      return;
    }
    mutation.mutate(itemId);
  };

  return {
    isWishlisted: (id: string) => wishlistSet.has(id),
    toggleWishlist,
  };
}

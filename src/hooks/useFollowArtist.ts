import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";

export function useFollowArtist() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const queryKey = ["artist-follows", user?.id ?? null];

  const { data: followedIds = [] } = useQuery<string[]>({
    queryKey,
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("artist_follows")
        .select("artist_id")
        .eq("follower_id", user.id);
      return (data ?? []).map((r: { artist_id: string }) => r.artist_id);
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  const followedSet = useMemo(() => new Set(followedIds), [followedIds]);

  const mutation = useMutation({
    mutationFn: async ({ artistId }: { artistId: string }) => {
      if (!user) throw new Error("unauthenticated");
      const following = !followedSet.has(artistId);
      if (following) {
        await supabase.from("artist_follows").insert({ follower_id: user.id, artist_id: artistId });
      } else {
        await supabase
          .from("artist_follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("artist_id", artistId);
      }
      return following;
    },
    onMutate: async ({ artistId }) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<string[]>(queryKey) ?? [];
      const following = !followedSet.has(artistId);
      queryClient.setQueryData<string[]>(
        queryKey,
        following ? [...prev, artistId] : prev.filter((id) => id !== artistId)
      );
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) queryClient.setQueryData(queryKey, context.prev);
      toast({ title: "Could not update follow", variant: "destructive" });
    },
    onSuccess: (following, { artistId }) => {
      if (following) {
        toast({
          title: "Artist followed",
          description: "You'll get an email when they list new work.",
        });
      } else {
        toast({ title: "Unfollowed" });
      }
    },
  });

  const toggleFollow = (artistId: string) => {
    if (!user) {
      toast({
        title: "Sign in to follow artists",
        description: "Get notified when they post new work.",
      });
      return;
    }
    mutation.mutate({ artistId });
  };

  return {
    isFollowing: (id: string) => followedSet.has(id),
    toggleFollow,
  };
}

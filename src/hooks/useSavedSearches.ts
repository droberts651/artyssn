import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";

export type SavedSearch = {
  id: string;
  query: string;
  filters: Record<string, string>;
  label: string | null;
  created_at: string;
};

export function useSavedSearches() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const queryKey = ["saved-searches", user?.id ?? null];

  const { data: savedSearches = [] } = useQuery<SavedSearch[]>({
    queryKey,
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from("saved_searches")
        .select("id, query, filters, label, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      return (data as SavedSearch[]) ?? [];
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  const saveMutation = useMutation({
    mutationFn: async ({
      query,
      filters = {},
    }: {
      query: string;
      filters?: Record<string, string>;
    }) => {
      if (!user) throw new Error("unauthenticated");
      const { error } = await supabase
        .from("saved_searches")
        .insert({ user_id: user.id, query, filters });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast({ title: "Search saved", description: "Find it in My Saves." });
    },
    onError: () => {
      toast({ title: "Could not save search", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("saved_searches").delete().eq("id", id);
    },
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<SavedSearch[]>(queryKey) ?? [];
      queryClient.setQueryData<SavedSearch[]>(
        queryKey,
        prev.filter((s) => s.id !== id)
      );
      return { prev };
    },
    onError: (_err, _id, context) => {
      if (context?.prev) queryClient.setQueryData(queryKey, context.prev);
    },
  });

  const saveSearch = (query: string, filters: Record<string, string> = {}) => {
    if (!user) {
      toast({ title: "Sign in to save searches" });
      return;
    }
    saveMutation.mutate({ query, filters });
  };

  const deleteSearch = (id: string) => deleteMutation.mutate(id);

  const isAlreadySaved = (query: string) =>
    savedSearches.some((s) => s.query.toLowerCase() === query.toLowerCase());

  return { savedSearches, saveSearch, deleteSearch, isAlreadySaved };
}

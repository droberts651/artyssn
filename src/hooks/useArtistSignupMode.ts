import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseClient";

export type ArtistSignupMode = "application" | "open";

export const fetchArtistSignupMode = async (): Promise<ArtistSignupMode> => {
  const { data, error } = await supabase.rpc("get_artist_signup_mode");
  if (error) throw error;
  return data === "open" ? "open" : "application";
};

export const useArtistSignupMode = () => {
  const query = useQuery({
    queryKey: ["artist-signup-mode"],
    queryFn: fetchArtistSignupMode,
    staleTime: 30_000,
    retry: 1,
  });

  return {
    mode: query.data ?? "application",
    isLoading: query.isLoading,
  };
};

export const createArtistAccount = async (): Promise<void> => {
  const { error } = await supabase.rpc("create_artist_account");
  if (error) throw error;
};
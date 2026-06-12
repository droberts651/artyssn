import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { STARTER_CATEGORIES } from "@/lib/itemFormConstants";

export const useCategorySuggestions = (userId: string | undefined): string[] => {
  const [categorySuggestions, setCategorySuggestions] = useState<string[]>(STARTER_CATEGORIES);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from("items")
      .select("category")
      .eq("artist_id", userId)
      .not("category", "is", null)
      .then(({ data }) => {
        if (data && data.length > 0) {
          const existing = Array.from(new Set(data.map((r: any) => r.category).filter(Boolean)));
          setCategorySuggestions(Array.from(new Set([...existing, ...STARTER_CATEGORIES])));
        }
      });
  }, [userId]);

  return categorySuggestions;
};

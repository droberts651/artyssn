import { useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

type Props = {
  title: string;
  description: string;
  category: string;
  tags: string;
  onTagsChange: (tags: string) => void;
};

// Suggests additional SEO-oriented tags from a title/description the artist has
// already written — appends only genuinely new tags, never touches title/description,
// and never removes or reorders tags the artist already typed.
const SuggestTagsButton = ({ title, description, category, tags, onTagsChange }: Props) => {
  const { user } = useAuthStore();
  const [isSuggesting, setIsSuggesting] = useState(false);
  // Title/description/category used by the last successful call — not tags,
  // since those are the AI's output, not its input; re-checking them would
  // just resurface a tag the artist deliberately just removed.
  const [lastSuggestedInputs, setLastSuggestedInputs] = useState<{ title: string; description: string; category: string } | null>(null);

  const canSuggest = title.trim().length >= 3 && description.trim().length >= 10;
  const hasExistingTags = tags.trim().length > 0;
  const inputsUnchanged =
    !!lastSuggestedInputs &&
    lastSuggestedInputs.title === title &&
    lastSuggestedInputs.description === description &&
    lastSuggestedInputs.category === category;

  const handleSuggest = async () => {
    if (!canSuggest) return;
    if (inputsUnchanged) {
      toast({
        title: "No new listing details added",
        description: "Edit the title or description, or add tags manually.",
      });
      return;
    }
    setIsSuggesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-suggest-tags", {
        body: { title, description, category, existingTags: tags },
      });
      if (error) {
        let msg = error.message;
        try {
          const body = await (error as unknown as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
          if (typeof body?.error === "string") msg = body.error;
        } catch { /* ignore parse errors */ }
        throw new Error(msg);
      }
      if (data?.error) throw new Error(data.error);

      // Only remembered on success — a failed call shouldn't block a retry.
      setLastSuggestedInputs({ title, description, category });

      const existing = tags.split(",").map((t) => t.trim()).filter(Boolean);
      const existingLower = new Set(existing.map((t) => t.toLowerCase()));
      const suggested: string[] = (data.tags as string).split(",").map((t) => t.trim()).filter(Boolean);
      const newTags = suggested.filter((t) => !existingLower.has(t.toLowerCase()));

      if (newTags.length === 0) {
        toast({ title: "No new tags to add", description: "The assistant's suggestions already match your existing tags." });
        return;
      }

      onTagsChange([...existing, ...newTags].join(", "));

      // Rough estimate — text-only prompt, much cheaper than the image-based assistant.
      if (user) supabase.from("ai_usage").insert({ artist_id: user.id, estimated_grams_co2: 0.3 }).then(() => {});
      toast({
        title: `${newTags.length} tag${newTags.length !== 1 ? "s" : ""} added`,
        description: "Review and remove any that don't fit.",
      });
    } catch (err) {
      toast({ title: "Couldn't suggest tags", description: getErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setIsSuggesting(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!canSuggest || isSuggesting}
      onClick={handleSuggest}
      title={!canSuggest ? "Add a title and description first" : undefined}
      className="border-[#4A90A4]/40 text-[#4A90A4] hover:bg-[#EEF5F8] hover:text-[#4A90A4] flex-shrink-0"
    >
      {isSuggesting ? (
        <><Loader2 size={13} className="mr-1.5 animate-spin" /> Suggesting...</>
      ) : (
        <><Sparkles size={13} className="mr-1.5" /> {hasExistingTags ? "Suggest More Tags" : "Suggest SEO Tags"}</>
      )}
    </Button>
  );
};

export default SuggestTagsButton;

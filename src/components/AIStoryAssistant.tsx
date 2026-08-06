import { useState } from "react";
import { Sparkles, Loader2, Check, RefreshCw, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import type { StoryBlock } from "@/components/StoryBlockEditor";

const TONES = [
  {
    key: "warm",
    label: "Warm & Personal",
    description: "First-person, conversational — like a note from the maker",
  },
  {
    key: "poetic",
    label: "Poetic & Evocative",
    description: "Sensory language and imagery, emotional resonance",
  },
  {
    key: "clear",
    label: "Clear & Helpful",
    description: "Direct and well-organized — ideal for care or process",
  },
  {
    key: "heritage",
    label: "Craft & Heritage",
    description: "Tradition, mastery, and the lineage of the craft",
  },
  {
    key: "playful",
    label: "Playful & Light",
    description: "Casual and upbeat, with approachable energy",
  },
];

const CONTEXT_PLACEHOLDERS: Record<string, string> = {
  care: "e.g. hand-thrown stoneware bowl, should be hand-washed only, dry immediately, no dishwasher or microwave, food safe glaze...",
  process: "e.g. each piece starts as raw clay, thrown on the wheel, trimmed after drying, bisque fired at cone 06, then glaze fired at cone 6...",
  source: "e.g. black walnut from a storm-felled tree on my family's farm in Vermont, air-dried for 3 years before milling...",
  material: "e.g. only use undyed wool from small farms in Scotland, hand-combed and spun using a drop spindle...",
  display: "e.g. works well as a centerpiece, best in natural light, pairs with dried botanicals, avoid direct sun to preserve color...",
  collection: "e.g. this series explores the textures of lichen found on granite outcrops near the coast, each piece is unique...",
};

type AIBlock =
  | { type: "text"; content: string }
  | { type: "quote"; content: string }
  | { type: "step"; title: string; description: string };

type AIResult = {
  summary: string;
  blocks: AIBlock[];
};

type Props = {
  storyType: string;
  storyTitle: string;
  artistName: string;
  hasExistingBlocks: boolean;
  onApply: (summary: string, blocks: StoryBlock[]) => void;
};

const AIStoryAssistant = ({ storyType, storyTitle, artistName, hasExistingBlocks, onApply }: Props) => {
  const { user } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const [context, setContext] = useState("");
  const [tone, setTone] = useState("warm");
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<AIResult | null>(null);

  const selectedTone = TONES.find((t) => t.key === tone)!;
  const placeholder =
    CONTEXT_PLACEHOLDERS[storyType] ??
    "Describe what you want the story to cover — key facts, origin, materials, techniques, or anything that matters to the customer...";

  const handleGenerate = async () => {
    if (!context.trim()) {
      toast({ title: "Add some context first", description: "A sentence or two is enough to get started.", variant: "destructive" });
      return;
    }

    setIsGenerating(true);
    setResult(null);

    try {
      const { data, error } = await supabase.functions.invoke("ai-story-writer", {
        body: { storyType, tone, context, artistName, storyTitle },
      });

      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);

      setResult(data as AIResult);

      // Log AI usage for carbon tracking
      if (user) {
        supabase.from("ai_usage").insert({ artist_id: user.id, estimated_grams_co2: 1.5 }).then(() => {});
      }
    } catch (err: unknown) {
      toast({
        title: "Generation failed",
        description: getErrorMessage(err, "Please try again."),
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApply = () => {
    if (!result) return;
    const blocks: StoryBlock[] = result.blocks.map(
      (b) => ({ ...b, id: crypto.randomUUID() } as StoryBlock)
    );
    onApply(result.summary, blocks);
    setResult(null);
    setIsOpen(false);
    toast({ title: "Applied!", description: "Edit the blocks below to make it your own." });
  };

  return (
    <div className="border border-[#4A90A4]/40 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-4 py-3 bg-[#EDF7F9] hover:bg-[#D8EFF4] transition-colors text-left"
      >
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-[#4A90A4]" />
          <span className="text-sm font-medium text-[#4A90A4]">Write with the assistant</span>
          <span className="text-xs text-gray-500 hidden sm:inline">
            — describe your story, pick a tone, get a first draft
          </span>
        </div>
        {isOpen ? (
          <ChevronUp size={15} className="text-gray-400 flex-shrink-0" />
        ) : (
          <ChevronDown size={15} className="text-gray-400 flex-shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="p-4 space-y-4 bg-white border-t border-[#4A90A4]/20">
          {/* Context */}
          <div className="space-y-1.5">
            <Label className="text-sm">What's this story about?</Label>
            <Textarea
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder={placeholder}
              className="min-h-[5.5rem] text-sm"
            />
            <p className="text-xs text-gray-600">
              Key facts, materials, techniques, origin — more detail gives better results. Bullet points work fine.
            </p>
          </div>

          {/* Tone */}
          <div className="space-y-2">
            <Label className="text-sm">Tone</Label>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => { setTone(t.key); setResult(null); }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                    tone === t.key
                      ? "bg-[#4A90A4] text-white border-[#4A90A4]"
                      : "bg-white text-gray-600 border-gray-200 hover:border-[#4A90A4] hover:text-[#4A90A4]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-600 italic">{selectedTone.description}</p>
          </div>

          {/* Generate */}
          {!result && (
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || !context.trim()}
              className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
            >
              {isGenerating ? (
                <><Loader2 size={14} className="mr-2 animate-spin" /> Writing your story...</>
              ) : (
                <><Sparkles size={14} className="mr-2" /> Generate Story</>
              )}
            </Button>
          )}

          {/* Result preview */}
          {result && (
            <div className="space-y-3">
              <div className="bg-gray-50 rounded-lg p-4 space-y-3 text-sm border border-gray-100">
                <div>
                  <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
                    Summary
                  </p>
                  <p className="text-gray-700 italic leading-relaxed">"{result.summary}"</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
                    Content — {result.blocks.length} block{result.blocks.length !== 1 ? "s" : ""}
                  </p>
                  <div className="space-y-2">
                    {result.blocks.map((block, i) => (
                      <div key={i} className="text-gray-600 text-xs leading-relaxed">
                        {block.type === "text" && (
                          <p className="line-clamp-3">{block.content}</p>
                        )}
                        {block.type === "quote" && (
                          <p className="border-l-2 border-[#4A90A4] pl-2 italic text-gray-500">
                            {block.content}
                          </p>
                        )}
                        {block.type === "step" && (
                          <p>
                            <span className="font-semibold text-gray-700">{block.title}: </span>
                            {block.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {hasExistingBlocks && (
                <p className="text-xs text-amber-600 bg-amber-50 rounded px-3 py-2">
                  Applying this will replace your current summary and content blocks.
                </p>
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="flex-shrink-0"
                >
                  <RefreshCw size={13} className="mr-1.5" />
                  Try again
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleApply}
                  className="flex-1 bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                >
                  <Check size={13} className="mr-1.5" />
                  Apply to story
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AIStoryAssistant;

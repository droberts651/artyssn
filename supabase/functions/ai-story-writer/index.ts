import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { peekRateLimit, recordRateLimitUsage, rateLimitResponse } from "../_shared/rateLimiter.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TONES: Record<string, { name: string; description: string }> = {
  warm: {
    name: "Warm & Personal",
    description:
      "Write in first person, as if speaking directly to the customer. Conversational, intimate, genuine — like a handwritten note from the maker.",
  },
  poetic: {
    name: "Poetic & Evocative",
    description:
      "Use sensory language, imagery, and metaphor. Let the reader feel the material, the light, the process. Create emotional connection without being overwrought.",
  },
  clear: {
    name: "Clear & Helpful",
    description:
      "Direct, well-organized, and practical. No flowery language — just clear, useful information presented in a way that is easy to follow and appreciate.",
  },
  heritage: {
    name: "Craft & Heritage",
    description:
      "Emphasize tradition, skill, and mastery. Connect the work to the broader lineage of the craft. Convey deep respect for the materials and methods passed down through generations.",
  },
  playful: {
    name: "Playful & Light",
    description:
      "Upbeat and casual, with a light touch. Energetic and approachable — as if chatting with a friend who happens to be brilliant at their craft.",
  },
};

const STORY_TYPE_LABELS: Record<string, string> = {
  material: "material source (where the materials come from)",
  care: "care instructions (how to care for the item)",
  display: "display suggestions (how to display or use the item)",
  process: "process notes (how the item was made)",
  collection: "collection notes (about a series or collection)",
  source: "source story (the story behind the raw materials)",
  other: "general story",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (userError || !user) throw new Error("Unauthorized");

    // Gate only — doesn't charge quota. Recorded below once Claude actually
    // returns something usable, so a bad request/API hiccup/malformed
    // response never costs the artist a retry.
    if (!await peekRateLimit(supabaseAdmin, user.id, "ai-story-writer")) {
      return rateLimitResponse(corsHeaders);
    }

    const { storyType, tone, context, artistName, storyTitle } = await req.json();

    if (!context?.trim()) throw new Error("Please describe what this story is about");
    if (!TONES[tone]) throw new Error("Invalid tone selection");

    const selectedTone = TONES[tone];
    const storyTypeLabel = STORY_TYPE_LABELS[storyType] ?? STORY_TYPE_LABELS.other;
    const isCareOrProcess = storyType === "care" || storyType === "process";

    const blockGuidance = isCareOrProcess
      ? `For this story type, prefer "step" blocks (3–5 steps) to organize instructions clearly. Open with a short "text" block that sets context before the steps.`
      : `Use 2–4 "text" blocks for the main narrative. Optionally add one "quote" block for a single standout phrase worth highlighting on its own.`;

    const prompt = `You are a copywriting assistant for Artyssn, a marketplace for handcrafted goods made by independent artists. An artist is writing a ${storyTypeLabel} story for their work.

Artist name: ${artistName || "the artist"}
Story title: "${storyTitle || "(untitled)"}"
Artist's notes: ${context}

Write this story in a "${selectedTone.name}" tone: ${selectedTone.description}

${blockGuidance}

Return ONLY a valid JSON object — no markdown, no code block, no explanation — with exactly this shape:
{
  "summary": "A 1–2 sentence teaser shown collapsed on the product page. It should intrigue the reader enough to expand — do not give the whole story away.",
  "blocks": [
    { "type": "text", "content": "paragraph text" },
    { "type": "quote", "content": "a standout phrase worth its own pull-quote treatment" },
    { "type": "step", "title": "Step name", "description": "Step instructions" }
  ]
}`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "",
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 2048,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      throw new Error(`Claude API error: ${await response.text()}`);
    }

    const claudeData = await response.json();
    const rawText = claudeData.content[0].text as string;
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

    let parsed: { summary: string; blocks: Array<Record<string, string>> };
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error("The assistant returned malformed content — please try again");
    }

    const validTypes = new Set(["text", "quote", "step"]);
    parsed.blocks = (parsed.blocks ?? []).filter((b) => validTypes.has(b.type));

    await recordRateLimitUsage(supabaseAdmin, user.id, "ai-story-writer");

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    await captureException(error, { function: "ai-story-writer" });
    console.error("ai-story-writer error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});

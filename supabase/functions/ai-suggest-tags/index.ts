import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { peekRateLimit, recordRateLimitUsage, rateLimitResponse } from "../_shared/rateLimiter.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_CATEGORY_LENGTH = 100;
const MAX_EXISTING_TAGS_LENGTH = 1000;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_ANON_KEY") || ""
    );
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { persistSession: false } }
    );
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (userError || !user) throw new Error("Unauthorized");

    // Gate only — doesn't charge quota. Recorded below once Claude actually
    // returns something usable, so a bad request/API hiccup/malformed
    // response never costs the artist a retry.
    if (!await peekRateLimit(supabaseAdmin, user.id, "ai-suggest-tags")) {
      return rateLimitResponse(corsHeaders);
    }

    const { title, description, category, existingTags } = await req.json();

    if (typeof title !== "string" || !title.trim()) {
      throw new Error("A title is required to suggest tags");
    }
    if (typeof description !== "string" || description.trim().length < 10) {
      throw new Error("A description is required to suggest tags");
    }
    if (title.length > MAX_TITLE_LENGTH) {
      throw new Error(`Title is too long (max ${MAX_TITLE_LENGTH} characters)`);
    }
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      throw new Error(`Description is too long (max ${MAX_DESCRIPTION_LENGTH} characters)`);
    }
    if (typeof category === "string" && category.length > MAX_CATEGORY_LENGTH) {
      throw new Error(`Category is too long (max ${MAX_CATEGORY_LENGTH} characters)`);
    }
    if (typeof existingTags === "string" && existingTags.length > MAX_EXISTING_TAGS_LENGTH) {
      throw new Error(`Existing tags are too long (max ${MAX_EXISTING_TAGS_LENGTH} characters)`);
    }

    const existingTagsList = (typeof existingTags === "string" ? existingTags : "")
      .split(",").map((t) => t.trim()).filter(Boolean);

    const prompt = `You are an SEO copywriter specializing in handmade goods marketplaces. An artist has already written their own listing — your job is only to suggest additional search-friendly tags, not to rewrite their title or description.

Listing title: "${title.trim()}"
${category ? `Category: ${category}` : ""}
Listing description: "${description.trim()}"
${existingTagsList.length > 0 ? `Tags already on this listing (do NOT repeat these, or close synonyms of them): ${existingTagsList.join(", ")}` : ""}

Suggest 6-10 additional comma-separated search terms a buyer might type to find this exact item. Mix these types: (1) exact item phrases, (2) material + technique, (3) style or aesthetic, (4) color descriptors, (5) gift occasions, (6) use case. Prioritize phrases over single words. Base every tag on something actually stated in the title or description — do not invent materials, colors, or techniques that aren't mentioned.

Respond with ONLY a valid JSON object in exactly this shape, no markdown, no code block, no explanation:
{ "tags": "tag one, tag two, tag three" }`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") || "",
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 512,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Claude API error response:", errText);
      throw new Error("AI tag suggestions are currently unavailable — please try again");
    }

    const claudeData = await response.json();
    const rawText = claudeData.content[0].text as string;
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();

    let parsed: { tags?: string };
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error("Claude returned malformed JSON — please try again");
    }

    if (typeof parsed.tags !== "string" || !parsed.tags.trim()) {
      throw new Error("AI did not return any tag suggestions — please try again");
    }

    await recordRateLimitUsage(supabaseAdmin, user.id, "ai-suggest-tags");

    return new Response(JSON.stringify({ tags: parsed.tags }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error) {
    await captureException(error, { function: "ai-suggest-tags" });
    console.error("ai-suggest-tags error:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});

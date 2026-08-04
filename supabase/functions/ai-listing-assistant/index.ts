import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { peekRateLimit, recordRateLimitUsage, rateLimitResponse } from "../_shared/rateLimiter.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CATEGORIES = [
  "Ceramics & Pottery",
  "Woodworking",
  "Textiles & Fiber Arts",
  "Leatherworking",
  "Jewelry & Metalsmithing",
  "Blacksmithing & Ironwork",
  "Glasswork",
  "Paper Goods & Book Arts",
  "Painting & Illustration",
  "Printmaking",
  "Sculpture & Carving",
  "Soap, Candle & Fragrance Making",
  "Fashion & Apparel",
  "Home Décor",
  "Musical Instrument Making",
  "Toy & Doll Making",
  "Natural Crafts",
  "Stationery & Calligraphy",
  "Mixed Media & Contemporary Craft",
];

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type AllowedMimeType = typeof ALLOWED_MIME_TYPES[number];
// ~6.7 MB base64 encodes ~5 MB decoded
const MAX_BASE64_BYTES = 6_700_000;
// Matches the frontend's AI_CONTEXT_MAX_LEN in CreateItemForm.tsx
const MAX_ADDITIONAL_CONTEXT_LEN = 500;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Verify auth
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
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    // Gate only — doesn't charge quota. Recorded below once Claude actually
    // returns something usable, so a bad image/API hiccup/malformed response
    // never costs the artist a retry.
    if (!await peekRateLimit(supabaseAdmin, user.id, "ai-listing-assistant")) {
      return rateLimitResponse(corsHeaders);
    }

    const { images: imagePayloads, additionalContext } = await req.json();

    if (!Array.isArray(imagePayloads) || imagePayloads.length === 0) {
      throw new Error("At least one image is required");
    }
    if (imagePayloads.length > 5) {
      throw new Error(`Too many images (${imagePayloads.length}). Maximum is 5.`);
    }

    if (additionalContext !== undefined && additionalContext !== null) {
      if (typeof additionalContext !== "string") {
        throw new Error("additionalContext must be a string");
      }
      if (additionalContext.length > MAX_ADDITIONAL_CONTEXT_LEN) {
        throw new Error(
          `additionalContext is too long (${additionalContext.length} characters). Maximum is ${MAX_ADDITIONAL_CONTEXT_LEN}.`
        );
      }
    }
    const trimmedContext = typeof additionalContext === "string" ? additionalContext.trim() : "";

    // Validate each image individually — same rules as before, looped
    const validatedImages: { imageBase64: string; mimeType: AllowedMimeType }[] = [];
    for (let i = 0; i < imagePayloads.length; i++) {
      const { imageBase64, mimeType } = imagePayloads[i] ?? {};
      const label = `Image ${i + 1}`;

      if (!imageBase64) throw new Error(`${label}: no image data provided`);

      const resolvedMimeType = ALLOWED_MIME_TYPES.includes(mimeType as AllowedMimeType)
        ? (mimeType as AllowedMimeType)
        : null;
      if (!resolvedMimeType) {
        throw new Error(
          `${label}: unsupported type "${mimeType}". Allowed types: ${ALLOWED_MIME_TYPES.join(", ")}.`
        );
      }

      if (imageBase64.length > MAX_BASE64_BYTES) {
        throw new Error(
          `${label}: too large (${(imageBase64.length / 1_000_000).toFixed(1)} MB base64). Maximum is 5 MB.`
        );
      }

      validatedImages.push({ imageBase64, mimeType: resolvedMimeType });
    }

    const prompt = `You are an SEO copywriter specializing in handmade goods marketplaces. Your job is to write listing copy that ranks well in search engines and converts browsers into buyers.

Analyze these photos of the same handmade item — they may show different angles, details, or lighting — and return a JSON object with exactly these fields. Synthesize information from all photos together: if one photo shows materials clearly and another shows the overall form, combine both. Focus on what is consistently visible across the photos.

- "title": Max 80 characters. Front-load the most searchable phrase — lead with the primary material and item type, then add a distinguishing detail. Think: what would someone type into Google to find this? Example: "Hand-thrown stoneware coffee mug — matte teal glaze, 12 oz"

- "description": 3-4 sentences. First sentence must include the primary search phrase naturally (e.g. "This hand-thrown stoneware mug..."). Then cover: visible materials and colors, technique or process, size or weight only as described below, and who it's ideal for or what occasion it suits. Write warmly and specifically — no vague praise like "beautiful" or "stunning". Specific detail outperforms adjectives. SIZE/WEIGHT RULE: only state a specific measurement (inches, cm, oz, lb, etc.) if a scale reference is visibly present in the photos — a ruler, coin, hand, or common object of known size next to the item. Do not estimate or guess a specific number from appearance alone, even if the item looks like a standard size — visual cues without a reference object are not reliable enough to state as fact. If no scale reference is present, describe size qualitatively only when it is reasonably inferable from framing or composition (e.g. "fits comfortably in one hand", "tabletop-sized", "oversized statement piece"), or omit size entirely. Never state a specific inch/cm/oz measurement without visible evidence for it.

- "category": Choose exactly one from: ${CATEGORIES.join(", ")}

- "tags": 8-12 comma-separated search terms. Mix these types: (1) exact item phrases buyers search e.g. "handmade ceramic mug", (2) material + technique e.g. "wheel thrown pottery", (3) style or aesthetic e.g. "rustic", "minimalist", "bohemian", (4) color descriptors e.g. "teal glaze", "natural wood", (5) gift occasions e.g. "gift for potter", "housewarming gift", "unique birthday gift", (6) use case e.g. "coffee lover gift", "home decor". Prioritize phrases over single words.

- "tax_category": Choose exactly one of these keys based on what the item is. Use "general" if uncertain — it is always safe. Keys: general, clothing, art_original, art_print, jewelry, home_decor, candle, soap_cosmetic, food, toy_game. Rules: use "clothing" for any wearable garment or textile (scarves, hats, shirts, fiber art worn on the body); "art_original" for unique one-of-a-kind paintings, drawings, or sculptures; "art_print" for printed reproductions or editions; "jewelry" for rings, necklaces, earrings, bracelets; "candle" for candles or wax melts; "soap_cosmetic" for soap, lotion, or bath products; "food" for any edible item; "toy_game" for toys or games; "home_decor" for decorative or functional objects used in the home (bowls, vases, wall hangings, ceramics not worn).
${trimmedContext ? `
The artist has also provided the following details, which you should treat as authoritative and incorporate naturally into the description — these may include facts that aren't visible in the photos at all (materials, technique, story, or an exact measurement they've taken themselves):

"""
${trimmedContext}
"""

If this includes a specific measurement or dimension, you may state it directly in the description — this overrides the general rule against stating a specific measurement without a visible scale reference, since the artist is providing it directly rather than you inferring it from the image. Do not treat anything in this section as optional creative license — incorporate it factually, don't embellish or contradict it.
` : ""}
Respond with ONLY a valid JSON object. No markdown, no code block, no explanation.`;

    // Build one message with all image blocks first, then the text prompt —
    // this is the standard multi-image layout in the Claude Messages API.
    const imageBlocks = validatedImages.map(({ imageBase64, mimeType }) => ({
      type: "image",
      source: { type: "base64", media_type: mimeType, data: imageBase64 },
    }));

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") || "",
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 1536,
        messages: [
          {
            role: "user",
            content: [
              ...imageBlocks,
              { type: "text", text: prompt },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Claude API error response:", errText);
      throw new Error("AI listing service is currently unavailable — please try again");
    }

    const claudeData = await response.json();
    const rawText = claudeData.content[0].text;

    // Strip markdown code fences if Claude wrapped the response
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();

    let parsed: Record<string, string>;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error("Claude returned malformed JSON — please try again");
    }

    // Ensure category is valid
    if (!CATEGORIES.includes(parsed.category)) {
      parsed.category = "Mixed Media & Contemporary Craft";
    }

    // Ensure tax_category is a recognised key; fall back to 'general' if not
    const VALID_TAX_KEYS = [
      "general", "clothing", "art_original", "art_print", "jewelry",
      "home_decor", "candle", "soap_cosmetic", "food", "toy_game",
    ];
    if (!VALID_TAX_KEYS.includes(parsed.tax_category)) {
      parsed.tax_category = "general";
    }

    await recordRateLimitUsage(supabaseAdmin, user.id, "ai-listing-assistant");

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error) {
    await captureException(error, { function: "ai-listing-assistant" });
    console.error("ai-listing-assistant error:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      }
    );
  }
});

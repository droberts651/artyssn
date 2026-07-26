import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";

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

    if (!await checkRateLimit(supabaseAdmin, user.id, "ai-listing-assistant")) {
      return rateLimitResponse(corsHeaders);
    }

    const { imageBase64, mimeType } = await req.json();
    if (!imageBase64) throw new Error("No image provided");

    const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
    type AllowedMimeType = typeof ALLOWED_MIME_TYPES[number];
    const resolvedMimeType: AllowedMimeType = ALLOWED_MIME_TYPES.includes(mimeType)
      ? mimeType
      : null;
    if (!resolvedMimeType) {
      throw new Error(
        `Unsupported image type "${mimeType}". Allowed types: ${ALLOWED_MIME_TYPES.join(", ")}.`
      );
    }

    // ~6.7MB base64 encodes ~5MB decoded
    const MAX_BASE64_BYTES = 6_700_000;
    if (imageBase64.length > MAX_BASE64_BYTES) {
      throw new Error(
        `Image too large (${(imageBase64.length / 1_000_000).toFixed(1)} MB base64). Maximum is 5 MB.`
      );
    }

    const prompt = `You are an SEO copywriter specializing in handmade goods marketplaces. Your job is to write listing copy that ranks well in search engines and converts browsers into buyers.

Analyze this photo of a handmade item and return a JSON object with exactly these fields:

- "title": Max 80 characters. Front-load the most searchable phrase — lead with the primary material and item type, then add a distinguishing detail. Think: what would someone type into Google to find this? Example: "Hand-thrown stoneware coffee mug — matte teal glaze, 12 oz"

- "description": 3-4 sentences. First sentence must include the primary search phrase naturally (e.g. "This hand-thrown stoneware mug..."). Then cover: visible materials and colors, technique or process, approximate size or weight if determinable, and who it's ideal for or what occasion it suits. Write warmly and specifically — no vague praise like "beautiful" or "stunning". Specific detail outperforms adjectives.

- "category": Choose exactly one from: ${CATEGORIES.join(", ")}

- "tags": 8-12 comma-separated search terms. Mix these types: (1) exact item phrases buyers search e.g. "handmade ceramic mug", (2) material + technique e.g. "wheel thrown pottery", (3) style or aesthetic e.g. "rustic", "minimalist", "bohemian", (4) color descriptors e.g. "teal glaze", "natural wood", (5) gift occasions e.g. "gift for potter", "housewarming gift", "unique birthday gift", (6) use case e.g. "coffee lover gift", "home decor". Prioritize phrases over single words.

- "tax_category": Choose exactly one of these keys based on what the item is. Use "general" if uncertain — it is always safe. Keys: general, clothing, art_original, art_print, jewelry, home_decor, candle, soap_cosmetic, food, toy_game. Rules: use "clothing" for any wearable garment or textile (scarves, hats, shirts, fiber art worn on the body); "art_original" for unique one-of-a-kind paintings, drawings, or sculptures; "art_print" for printed reproductions or editions; "jewelry" for rings, necklaces, earrings, bracelets; "candle" for candles or wax melts; "soap_cosmetic" for soap, lotion, or bath products; "food" for any edible item; "toy_game" for toys or games; "home_decor" for decorative or functional objects used in the home (bowls, vases, wall hangings, ceramics not worn).

Respond with ONLY a valid JSON object. No markdown, no code block, no explanation.`;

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
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: resolvedMimeType,
                  data: imageBase64,
                },
              },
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

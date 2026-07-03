import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimiter.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Auth — must be a logged-in artist or admin (prevents public abuse of the API key)
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (authError || !user) throw new Error("Unauthorized");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );
    if (!await checkRateLimit(supabaseAdmin, user.id, "translate-post")) {
      return rateLimitResponse(corsHeaders);
    }

    const { text, targetLang = "EN-US" } = await req.json();
    if (!text || typeof text !== "string" || text.trim().length === 0) {
      throw new Error("text is required");
    }
    if (text.length > 5000) {
      throw new Error("Text too long — maximum 5000 characters per translation");
    }

    const apiKey = Deno.env.get("GOOGLE_TRANSLATE_API_KEY");
    if (!apiKey) throw new Error("Translation service not configured");

    // Google Cloud Translation uses simple 2-letter codes ("en", "fr")
    // The frontend passes DeepL-style codes ("EN-US") — normalise here
    // so the frontend never needs to know which API is behind this function.
    const targetLangGoogle = targetLang.split("-")[0].toLowerCase(); // "EN-US" → "en"

    const response = await fetch(
      `https://translation.googleapis.com/language/translate/v2?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q: text,
          target: targetLangGoogle,
          format: "text",
        }),
      }
    );

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Google Translate error: ${response.status} — ${err}`);
    }

    const data = await response.json();
    const translation = data.data?.translations?.[0];

    if (!translation) throw new Error("No translation returned");

    // Google returns detected language as lowercase 2-letter code ("fr")
    // Normalise to uppercase to match the LANGUAGE_NAMES map on the frontend
    const detectedLang = (translation.detectedSourceLanguage || "").toUpperCase();

    // Don't return a translation if the post is already in the target language
    if (detectedLang === targetLangGoogle.toUpperCase()) {
      return new Response(
        JSON.stringify({ alreadyInLanguage: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        translatedText: translation.translatedText,
        detectedLanguage: detectedLang,   // e.g. "FR", "DE", "JA" — matches LANGUAGE_NAMES keys
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    await captureException(err, { function: "translate-post" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

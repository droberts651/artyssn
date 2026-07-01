import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";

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

    const { text, targetLang = "EN-US" } = await req.json();
    if (!text || typeof text !== "string" || text.trim().length === 0) {
      throw new Error("text is required");
    }
    if (text.length > 5000) {
      throw new Error("Text too long — maximum 5000 characters per translation");
    }

    const apiKey = Deno.env.get("DEEPL_API_KEY");
    if (!apiKey) throw new Error("Translation service not configured");

    // DeepL free tier uses api-free.deepl.com, paid uses api.deepl.com
    // The key suffix determines which: free keys end in ":fx"
    const baseUrl = apiKey.endsWith(":fx")
      ? "https://api-free.deepl.com"
      : "https://api.deepl.com";

    const response = await fetch(`${baseUrl}/v2/translate`, {
      method: "POST",
      headers: {
        "Authorization": `DeepL-Auth-Key ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: [text],
        target_lang: targetLang,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`DeepL error: ${response.status} — ${err}`);
    }

    const data = await response.json();
    const translation = data.translations?.[0];

    if (!translation) throw new Error("No translation returned");

    // Don't bother returning a translation if DeepL detected the source
    // as already being the target language
    if (translation.detected_source_language === targetLang.split("-")[0]) {
      return new Response(
        JSON.stringify({ alreadyInLanguage: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        translatedText: translation.text,
        detectedLanguage: translation.detected_source_language,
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

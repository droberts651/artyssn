import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { captureException } from "../_shared/sentry.ts";
import { sendEmail } from "../_shared/resend.ts";
import { applicationApprovedEmail, applicationDeclinedEmail, applicationInfoRequestEmail } from "../_shared/applicationDecisionEmail.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    // Auth — admin only
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) throw new Error("Unauthorized");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (profile?.role !== "admin") throw new Error("Admin access required");

    const { type, applicantEmail, applicantName, inviteCode, question, applicationId, replyToken } = await req.json();
    if (!type || !applicantEmail || !applicantName) {
      throw new Error("Missing type, applicantEmail, or applicantName");
    }

    const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";

    if (type === "approved") {
      if (!inviteCode) throw new Error("Missing inviteCode for approved decision");
      await sendEmail({
        to: applicantEmail,
        subject: "You're in — your Artyssn artist invite",
        html: applicationApprovedEmail({ applicantName, inviteCode, siteUrl }),
      });
    } else if (type === "declined") {
      await sendEmail({
        to: applicantEmail,
        subject: "Your Artyssn application",
        html: applicationDeclinedEmail({ applicantName }),
      });
    } else if (type === "info_requested") {
      if (!question) throw new Error("Missing question for info_requested decision");
      if (!applicationId || !replyToken) throw new Error("Missing applicationId or replyToken for info_requested decision");
      const replyUrl = `${siteUrl}/artist/apply/reply?id=${applicationId}&token=${replyToken}`;
      await sendEmail({
        to: applicantEmail,
        subject: "A question about your Artyssn application",
        html: applicationInfoRequestEmail({ applicantName, question, replyUrl }),
        replyTo: "support@artyssn.com",
      });
    } else {
      throw new Error(`Unknown decision type: ${type}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    await captureException(err, { function: "send-application-decision" });
    const message = err instanceof Error ? err.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { captureException } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

serve(async (req) => {
  try {
    const payload = await req.json();
    const message = payload.record;
    if (!message?.conversation_id) return new Response("No record", { status: 200 });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Get conversation participants
    const { data: conv } = await supabase
      .from("conversations")
      .select("artist_id, customer_id")
      .eq("id", message.conversation_id)
      .single();

    if (!conv) return new Response("Conversation not found", { status: 200 });

    // Recipient is whoever didn't send the message
    const recipientId = message.sender_id === conv.artist_id ? conv.customer_id : conv.artist_id;
    const recipientIsArtist = recipientId === conv.artist_id;

    // Get recipient's email from auth
    const { data: { user: recipient } } = await supabase.auth.admin.getUserById(recipientId);
    if (!recipient?.email) return new Response("No recipient email", { status: 200 });

    // Get sender's name
    const { data: sender } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", message.sender_id)
      .single();

    const senderName = sender?.full_name || "Someone";
    const preview = message.body.length > 120 ? message.body.slice(0, 120) + "…" : message.body;
    const siteUrl = Deno.env.get("SITE_URL") || "https://artyssn.com";
    const messagesUrl = `${siteUrl}${recipientIsArtist ? "/artist/messages" : "/messages"}`;

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Artyssn <messages@artyssn.com>",
        reply_to: "support@artyssn.com",
        to: [recipient.email],
        subject: `New message from ${senderName}`,
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:0 auto;color:#333;">
            <div style="background:#4A90A4;padding:24px 32px;border-radius:8px 8px 0 0;">
              <h1 style="color:white;margin:0;font-size:22px;">New message on Artyssn</h1>
            </div>
            <div style="background:#fff;padding:24px 32px;border:1px solid #e5e7eb;border-top:none;">
              <p style="margin:0 0 8px;font-size:15px;"><strong>${senderName}</strong> sent you a message:</p>
              <blockquote style="background:#f3f4f6;border-left:3px solid #4A90A4;margin:0 0 24px;padding:12px 16px;border-radius:0 6px 6px 0;font-size:14px;color:#555;">
                ${preview}
              </blockquote>
              <a href="${messagesUrl}" style="display:inline-block;background:#4A90A4;color:white;padding:12px 28px;border-radius:6px;text-decoration:none;font-weight:600;font-size:15px;">
                Reply on Artyssn
              </a>
            </div>
            <div style="padding:16px 32px;font-size:12px;color:#9ca3af;">
              You're receiving this because you have a message on Artyssn. Log in to manage your notification preferences.
            </div>
          </div>
        `,
      }),
    });

    if (!emailRes.ok) {
      console.log("Resend error:", await emailRes.text());
    } else {
      console.log("Email sent to:", recipient.email);
    }

    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  } catch (err: any) {
    await captureException(err, { function: "notify-new-message" });
    console.log("notify-new-message error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
});

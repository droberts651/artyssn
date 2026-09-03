
import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Send, Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { getErrorMessage } from "@/lib/errorUtils";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import TurnstileWidget from "@/components/Turnstile";

// Site keys are Cloudflare's public identifier for the Turnstile site — not
// a secret, meant to be embedded in client code — so a real default here
// (rather than requiring VITE_TURNSTILE_SITE_KEY to be set in Vercel) is
// fine. The env var still overrides it, e.g. for a future staging site with
// its own Turnstile registration.
const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || "0x4AAAAAAEmVtKw34M1AFYMW";

const ContactUsPage = () => {
  useDocumentMeta({
    title: "Contact Us | Artyssn",
    canonical: "https://artyssn.com/contact-us",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      toast({ title: "Please wait a moment", description: "Still verifying — try sending again in a second.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    const form = e.target as HTMLFormElement;
    const name = (form.elements.namedItem("name") as HTMLInputElement).value;
    const email = (form.elements.namedItem("email") as HTMLInputElement).value;
    const subject = (form.elements.namedItem("subject") as HTMLInputElement).value;
    const message = (form.elements.namedItem("message") as HTMLTextAreaElement).value;

    const { error } = await supabase.functions.invoke("send-contact-form", {
      body: { name, email, subject, message, turnstileToken },
    });
    setIsSubmitting(false);

    if (error) {
      let description = getErrorMessage(error);
      if (error instanceof FunctionsHttpError) {
        const body = await error.context.json().catch(() => null);
        if (body?.error) description = body.error;
      }
      toast({ title: "Couldn't send your message", description, variant: "destructive" });
      return;
    }
    toast({ title: "Message sent!", description: "We'll get back to you within 1–2 business days." });
    form.reset();
    setTurnstileToken(null);
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="grid md:grid-cols-3">

              {/* Contact Form */}
              <div className="md:col-span-2 p-8 md:p-12">
                <h1 className="text-3xl font-bold text-[#4A90A4] mb-2">Contact Us</h1>
                <p className="text-gray-500 mb-10 max-w-2xl">
                  Have a question or need assistance? Fill out the form and we'll get back to you within 1–2 business days.
                </p>

                <form className="space-y-6" onSubmit={handleSubmit}>
                  <div className="grid sm:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="name">Your Name</Label>
                      <Input
                        id="name"
                        name="name"
                        placeholder="Enter your name"
                        onFocus={(e) => e.target.select()}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email Address</Label>
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        placeholder="your.email@example.com"
                        onFocus={(e) => e.target.select()}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="subject">Subject</Label>
                    <Input
                      id="subject"
                      name="subject"
                      placeholder="What is your message about?"
                      onFocus={(e) => e.target.select()}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="message">Message</Label>
                    <Textarea
                      id="message"
                      name="message"
                      placeholder="Please provide details about your inquiry..."
                      className="min-h-36"
                      onFocus={(e) => e.target.select()}
                      required
                    />
                  </div>

                  {TURNSTILE_SITE_KEY && (
                    <TurnstileWidget siteKey={TURNSTILE_SITE_KEY} onVerify={setTurnstileToken} onExpire={() => setTurnstileToken(null)} />
                  )}

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                  >
                    {isSubmitting ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending...</>
                    ) : (
                      <><Send className="mr-2 h-4 w-4" /> Send Message</>
                    )}
                  </Button>
                </form>
              </div>

              {/* Artist image — flush to card edges, fills full column height */}
              <div className="hidden md:flex relative">
                <img
                  src="https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"
                  alt="Artist at work"
                  className="absolute inset-0 w-full h-full object-cover object-top"
                />
              </div>

            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ContactUsPage;

import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useArtistSignupMode } from "@/hooks/useArtistSignupMode";
import {
  DollarSign,
  Truck,
  BookOpen,
  Package,
  MessageCircle,
  Users,
  BarChart2,
  PenTool,
  Coffee,
  CheckCircle,
} from "lucide-react";

const ArtistSellPage = () => {
  const { mode } = useArtistSignupMode();
  const openSignup = mode === "open";

  return (
    <>
      <Navbar />

      {/* Hero */}
      <div className="bg-[#2C3E4C] text-white py-16 px-6">
        <div className="container-custom max-w-3xl">
          <h1 className="text-4xl md:text-5xl font-bold mb-5 leading-tight">
            A place built for makers,<br />
            not volume sellers.
          </h1>
          <p className="text-white/75 text-lg leading-relaxed max-w-xl">
            Artyssn is for artists who make things with their hands and want to reach
            buyers who actually care about that. {openSignup ? "Create an account and set up your shop directly." : "We review every application personally."}
            There are no listing fees. You keep 90% of every sale.
          </p>
        </div>
      </div>

      <div className="bg-neutral-200 py-14">
        <div className="container-custom space-y-14">

          {/* What you actually get */}
          <section className="bg-white rounded-xl shadow-sm p-8 md:p-10">
            <h2 className="text-2xl font-semibold text-[#1A4A5C] mb-2">
              What Artyssn actually gives you
            </h2>
            <p className="text-gray-500 mb-8">
              No vague promises. Here's what's built and how it works.
            </p>

            <div className="grid sm:grid-cols-2 gap-6">
              {[
                {
                  icon: DollarSign,
                  title: "90% of every sale, always",
                  body: "Artyssn takes 10% — that's it. No listing fees, no monthly subscription, no payment processing surprises. You set your prices and you keep the rest.",
                },
                {
                  icon: Truck,
                  title: "Integrated shipping with automatic payouts",
                  body: "Buy labels through the platform and your payout releases automatically 7 days after delivery — no chasing payments, no manual requests.",
                },
                {
                  icon: BookOpen,
                  title: "Your own story library",
                  body: "Write about your process, your materials, where you learned, what inspires you. Buyers who find your stories find your shop. It's a genuine differentiator.",
                },
                {
                  icon: Package,
                  title: "Tools built for one-of-a-kind work",
                  body: "Listings, orders, shipping, analytics — all designed for artists who make things in small quantities, not warehouses managing thousands of SKUs.",
                },
                {
                  icon: MessageCircle,
                  title: "Direct messaging with buyers",
                  body: "Customers can reach you directly before and after a sale. Custom orders, questions about materials, care instructions — handled through the platform.",
                },
                {
                  icon: Users,
                  title: "An artist forum, not a support ticket queue",
                  body: "Trade shipping tips, ask pricing questions, swap advice on materials and technique — a space where Artyssn sellers actually talk to each other, not just to us.",
                },
                {
                  icon: BarChart2,
                  title: "Simple analytics",
                  body: "See what's being viewed, what's selling, and what's bringing people to your shop. Enough to be useful, not so much that it becomes a job.",
                },
                {
                  icon: PenTool,
                  title: "A bio page that's actually yours",
                  body: "Not a template. Build your artist bio with the same block editor used for stories — text, photos, pull quotes, your process in your words.",
                },
                {
                  icon: Coffee,
                  title: "Take a break without losing your shop",
                  body: "Need time away? Put your shop on a break. Your listings hide from browse and search, your profile stays live, and everything comes back exactly as you left it.",
                },
              ].map(({ icon: Icon, title, body }) => (
                <div key={title} className="flex items-start gap-4">
                  <div className="w-9 h-9 rounded-lg bg-[#EEF5F8] flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon size={16} className="text-[#4A90A4]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1A4A5C] mb-1">{title}</p>
                    <p className="text-sm text-gray-500 leading-relaxed">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* The fee */}
          <section className="bg-[#2C3E4C] text-white rounded-xl p-8 md:p-10">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold mb-3">The only fee you'll pay</h2>
              <p className="text-white/70 leading-relaxed mb-6">
                Artyssn charges 10% of each sale. That covers payment processing,
                platform infrastructure, and keeps the lights on. You never pay to list,
                never pay a monthly fee, and never get surprised by a bill.
              </p>
              <div className="bg-white/10 rounded-lg p-5 text-sm font-mono">
                <div className="flex justify-between mb-2">
                  <span className="text-white/60">Customer pays</span>
                  <span>$100.00</span>
                </div>
                <div className="flex justify-between mb-2">
                  <span className="text-white/60">Artyssn fee (10%)</span>
                  <span className="text-white/60">− $10.00</span>
                </div>
                <div className="border-t border-white/20 pt-2 mt-2 flex justify-between font-semibold">
                  <span>You receive</span>
                  <span className="text-[#4A90A4]">$90.00</span>
                </div>
              </div>
              <p className="text-white/50 text-xs mt-4">
                Stripe processes all payments. Their fee (~2.9% + $0.30) is taken from
                Artyssn's share — not yours.
              </p>
            </div>
          </section>

          {/* How it works */}
          <section className="bg-white rounded-xl shadow-sm p-8 md:p-10">
            <h2 className="text-2xl font-semibold text-[#1A4A5C] mb-2">How it works</h2>
            <p className="text-gray-500 mb-8">
              {openSignup ? "From creating your account to your first sale." : "From application to your first sale."}
            </p>
            <div className="space-y-6">
              {[
                {
                  step: "01",
                  title: openSignup ? "Create your account" : "Apply",
                  body: openSignup
                    ? "Create an account, accept the artist agreement, and start setting up your shop."
                    : "Tell us about your craft — what you make, how you make it, and share a few photos of your work. We review every application personally. If your work is genuinely handmade, you're in.",
                },
                {
                  step: "02",
                  title: "Set up your shop",
                  body: "Write your bio, upload a banner, add your first listing. We walk you through each step. A checklist on your dashboard tells you exactly what's needed before your shop goes live.",
                },
                {
                  step: "03",
                  title: "Publish when you're ready",
                  body: "Nothing goes public until you say so. When your shop is set up the way you want it, you publish — and your listings appear in browse, search, and on your artist page.",
                },
                {
                  step: "04",
                  title: "Ship and get paid",
                  body: "When an order comes in, buy your shipping label through the platform. Once it's delivered and 7 days have passed, your payout goes out automatically. No requests, no waiting.",
                },
              ].map(({ step, title, body }) => (
                <div key={step} className="flex items-start gap-5">
                  <div className="text-2xl font-bold text-[#C2E0EA] flex-shrink-0 w-8 text-right leading-none mt-1">
                    {step}
                  </div>
                  <div className="flex-1 pb-6 border-b border-gray-100 last:border-0 last:pb-0">
                    <p className="text-base font-semibold text-[#1A4A5C] mb-1">{title}</p>
                    <p className="text-sm text-gray-500 leading-relaxed">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Who it's for */}
          <section className="bg-white rounded-xl shadow-sm p-8 md:p-10">
            <h2 className="text-2xl font-semibold text-[#1A4A5C] mb-2">
              Artyssn is for you if…
            </h2>
            <p className="text-gray-500 mb-6">
              We're not for everyone — and that's intentional.
            </p>
            <div className="grid sm:grid-cols-2 gap-x-12 gap-y-3">
              {[
                "You make things yourself, by hand",
                "You work in small batches or make one-of-a-kind pieces",
                "You want buyers to know who made their purchase",
                "You're tired of competing with mass-produced items on big platforms",
                "You want to tell the story behind your work, not just list a SKU",
                "You value a curated community over raw volume",
              ].map(line => (
                <div key={line} className="flex items-start gap-2.5">
                  <CheckCircle size={14} className="text-[#4A90A4] flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-gray-600">{line}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-gray-100">
              <p className="text-sm text-gray-400 italic">
                Artyssn isn't the right fit for resellers, print-on-demand shops,
                or anyone selling mass-produced goods. These standards apply to every seller.
              </p>
            </div>
          </section>

          {/* CTA */}
          <section className="text-center py-4">
            <h2 className="text-2xl font-semibold text-[#1A4A5C] mb-3">
              {openSignup ? "Ready to open your shop?" : "Ready to apply?"}
            </h2>
            <p className="text-gray-500 mb-6 max-w-md mx-auto text-sm leading-relaxed">
              {openSignup
                ? "Create an artist account and start building your shop. It stays unpublished until you're ready."
                : "Applications take about 5 minutes. We review each one personally and aim to respond within a few days."}
            </p>
            <Link
              to={openSignup ? "/auth?role=artist" : "/artist/apply"}
              className="inline-block bg-[#2C3E4C] hover:bg-[#2C3E4C]/90 text-white px-8 py-3 rounded-lg font-medium transition-colors"
            >
              {openSignup ? "Create Your Artist Shop →" : "Apply to Sell on Artyssn →"}
            </Link>
            <p className="text-xs text-gray-400 mt-4">
              Already have an invite code?{" "}
              <Link to="/artist/invite" className="text-[#4A90A4] hover:underline">
                Enter it here →
              </Link>
            </p>
          </section>

        </div>
      </div>

      <Footer />
    </>
  );
};

export default ArtistSellPage;

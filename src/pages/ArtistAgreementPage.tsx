import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { formatDate } from "@/lib/dateUtils";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { upgradeProfileToArtist } from "@/lib/artistInvite";
import { createArtistAccount, useArtistSignupMode } from "@/hooks/useArtistSignupMode";
import { AlertCircle, CheckCircle, XCircle, Loader2, Sparkles } from "lucide-react";
import { CURRENT_TERMS_VERSION, TERMS_CHANGES } from "@/lib/termsVersion";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section>
    <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">{title}</h2>
    {children}
  </section>
);

const BulletList = ({ items }: { items: string[] }) => (
  <ul className="list-disc pl-5 space-y-1.5 text-gray-600 text-sm">
    {items.map((item) => <li key={item}>{item}</li>)}
  </ul>
);

const ArtistAgreementPage = () => {
  const { user, fetchProfile } = useAuthStore();
  const navigate = useNavigate();
  const { mode: artistSignupMode, isLoading: artistSignupModeLoading } = useArtistSignupMode();
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const [termsVersion, setTermsVersion] = useState<number | null>(null);
  const [isCustomer, setIsCustomer] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const questionsSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!user) return;
    // get_own_profile() is scoped to auth.uid() server-side — needed here for
    // terms_agreed_at, which authenticated no longer has table-level SELECT on
    // for anyone but the row's owner.
    supabase
      .rpc("get_own_profile")
      .single()
      .then(({ data }) => {
        if (data?.terms_agreed_at) setAgreedAt(data.terms_agreed_at);
        if (data?.terms_version) setTermsVersion(data.terms_version);
        if (data?.role === "customer") setIsCustomer(true);
        setProfileLoaded(true);
      });
  }, [user?.id]);

  const isReagreement = agreedAt !== null && termsVersion !== null && termsVersion < CURRENT_TERMS_VERSION;

  useEffect(() => {
    if (!isReagreement) return;
    const check = () => {
      // Triggers as soon as the "Questions about these standards?" section
      // comes into view, rather than requiring a scroll all the way to the
      // literal bottom of the page — that section is effectively the end of
      // the substantive agreement content.
      const el = questionsSectionRef.current;
      if (el && el.getBoundingClientRect().top <= window.innerHeight) {
        setHasScrolledToBottom(true);
      }
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [isReagreement]);

  const handleAgree = async () => {
    if (!user) return;

    const inviteCode = sessionStorage.getItem("artyssn_invite_code");

    // Fail closed until the server-controlled signup mode has loaded.
    if (isCustomer && !inviteCode && artistSignupModeLoading) return;

    // Keep invite conversion available when the application mode is restored.
    if (isCustomer) {
      if (!inviteCode && artistSignupMode !== "open") {
        toast({
          title: "Artist invite required",
          description: "You'll need an invite code to set up a shop. Redirecting you to enter one.",
        });
        navigate("/artist/invite?then=agreement");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const now = new Date().toISOString();

      if (isCustomer) {
        if (inviteCode) {
          await upgradeProfileToArtist(inviteCode);
        } else {
          await createArtistAccount();
        }
      }

      // Record agreement via RPC, not a direct update — terms_agreed_at is
      // stamped server-side (now()) rather than trusting a client-supplied
      // value, which is also why authenticated no longer has UPDATE on that
      // column directly. terms_version is likewise read server-side from
      // current_terms_version() rather than passed in — the RPC used to take
      // it as a parameter, which let a raw call record agreement to an old
      // version and dodge the re-agreement banner. Clears the re-agreement
      // notice clock so it restarts cleanly on the next version bump.
      const { error } = await supabase.rpc("record_terms_agreement");
      if (error) throw error;

      setAgreedAt(now);
      setTermsVersion(CURRENT_TERMS_VERSION);
      await fetchProfile();
      toast({ title: "Agreement recorded", description: isCustomer ? "You can now set up your shop." : agreedAt ? "Thank you for reviewing the updated terms." : "You can now set up your shop." });
      navigate("/artist/dashboard");
    } catch (err) {
      toast({ title: "Failed to record agreement", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">
          <div className="bg-white rounded-xl shadow-sm p-8 md:p-12 max-w-3xl mx-auto">
            <h1 className="text-3xl md:text-4xl font-bold text-[#4A90A4] mb-2">Artist Agreement & Seller Standards</h1>
            <div className="flex items-center gap-3 mb-8">
              <p className="text-gray-500 text-sm">Last updated August 9, 2026</p>
              {agreedAt && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                  <CheckCircle size={12} />
                  Agreed {formatDate(agreedAt)}
                  {termsVersion && <span className="text-gray-400 ml-1">(v{termsVersion})</span>}
                </span>
              )}
            </div>

            {/* What's changed panel — only shown to artists re-agreeing, not first-timers */}
            {termsVersion !== null && termsVersion < CURRENT_TERMS_VERSION && (
              <div className="bg-[#EEF5F8] border border-[#C2E0EA] rounded-xl p-5 mb-6">
                <div className="flex items-start gap-2 mb-3 pb-3 border-b border-[#C2E0EA]">
                  <AlertCircle size={14} className="text-[#4A90A4] mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-[#1A4A5C]">
                    Scroll through the updated agreement below, then click <strong>I Agree — Accept Updated Terms</strong> to continue to your dashboard.
                  </p>
                </div>
                <p className="text-sm font-semibold text-[#1A4A5C] mb-3 flex items-center gap-2">
                  <Sparkles size={14} className="text-[#4A90A4]" />
                  What's changed since you last agreed
                </p>

                {(TERMS_CHANGES[CURRENT_TERMS_VERSION] || []).length > 0 ? (
                  <div className="space-y-3">
                    {TERMS_CHANGES[CURRENT_TERMS_VERSION].map((change, idx) => (
                      <div key={idx} className="flex items-start gap-2.5">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded mt-0.5 flex-shrink-0 uppercase ${
                          change.type === "added"    ? "bg-emerald-100 text-emerald-700" :
                          change.type === "modified" ? "bg-amber-100 text-amber-700" :
                                                       "bg-red-100 text-red-700"
                        }`}>
                          {change.type}
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-gray-700 mb-0.5">{change.section}</p>
                          <p className="text-xs text-gray-500 leading-relaxed">{change.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">
                    Minor updates and clarifications — no changes to your core obligations.
                  </p>
                )}

                <p className="text-xs text-gray-400 mt-4 pt-3 border-t border-[#C2E0EA]">
                  The full updated agreement is below for your reference.
                </p>
              </div>
            )}

            <div className="prose max-w-none text-gray-600 space-y-8">

              <Section title="Overview">
                <p className="text-sm leading-relaxed">
                  This agreement applies to everyone who sells on Artyssn. By creating a shop you agree to these standards. They exist to protect buyers, protect honest artists, and maintain the quality and integrity that makes Artyssn worth shopping on.
                </p>
                <p className="text-sm leading-relaxed mt-3">
                  Artyssn is a platform for genuine handmade work. We take that seriously, and we expect artists to as well.
                </p>
              </Section>

              <Separator />

              <Section title="Eligibility">
                <BulletList items={[
                  "You must be 18 or older to sell on Artyssn",
                  "You must have a valid payment account to receive payouts",
                  "By creating a shop, you confirm that all information you provide is accurate and current",
                  "You are responsible for complying with all laws applicable to your business in your jurisdiction, including business licensing, tax obligations outside the platform, and any regulations specific to your product category",
                ]} />
              </Section>

              <Separator />

              <Section title="The Handmade Standard">
                <p className="text-sm leading-relaxed mb-3">
                  Artyssn is a handmade marketplace. Every item listed must be made by the artist who lists it. This is the foundation of what we are.
                </p>
                <BulletList items={[
                  "Items must be physically made by you — designed, crafted, and produced by your hands",
                  "If you work with a production partner or assistant, this must be disclosed in your shop and in the relevant listings",
                  "Reselling commercially manufactured or mass-produced goods as handmade is not permitted and is grounds for immediate removal",
                  "Digital downloads and printable goods are permitted provided they are your original creative work",
                  "Craft supplies you have sourced (not made) are permitted as a secondary category only — your shop should be primarily original work",
                ]} />
              </Section>

              <Separator />

              <Section title="What You Can and Cannot Sell">
                <p className="text-sm text-gray-500 mb-4">Artyssn supports a broad range of handmade categories. The following are not permitted on the platform.</p>

                <div className="rounded-xl border border-gray-100 overflow-hidden mb-4">
                  <div className="bg-red-50 border-b border-red-100 px-4 py-2.5 flex items-center gap-2">
                    <XCircle size={15} className="text-red-500" />
                    <p className="text-sm font-semibold text-red-700">Prohibited items & content</p>
                  </div>
                  <div className="p-4 space-y-1.5">
                    {[
                      "Adult, explicit, or sexually suggestive content",
                      "Drug paraphernalia of any kind",
                      "Items making medical or health claims — nothing may be described as treating, curing, or preventing any condition",
                      "Counterfeit goods or items that infringe on trademarks, copyrights, or intellectual property",
                      "Hazardous materials, chemicals, or substances",
                      "Tobacco, nicotine, vaping, or alcohol products",
                      "Products derived from protected or endangered species (CITES-listed animals or plants)",
                      "Items designed primarily to cause harm, including weapons — note: handmade knives, woodworking tools, and similar craft items are permitted when listed accurately for their intended use",
                      "Recalled items or products with known safety hazards",
                      "Any item whose sale is prohibited under applicable federal, state, or local law",
                    ].map((item) => (
                      <div key={item} className="flex gap-2 text-sm text-gray-600">
                        <span className="text-red-400 mt-0.5 shrink-0">—</span>
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
                  <strong>If you are unsure whether an item is permitted,</strong> contact <a href="mailto:support@artyssn.com" className="underline">support@artyssn.com</a> before listing it. Listing a prohibited item after being informed it is not permitted is grounds for immediate account suspension.
                </div>
              </Section>

              <Separator />

              <Section title="Accurate Listings">
                <p className="text-sm leading-relaxed mb-3">
                  Buyers on Artyssn are purchasing items they cannot physically inspect before buying. Accurate listings are not optional — they are the basis of the transaction.
                </p>
                <BulletList items={[
                  "Photos must show the actual item being sold, not a similar item or a stock photo",
                  "Descriptions must accurately reflect the item's materials, dimensions, color, condition, and any relevant characteristics",
                  "If items are made to order, this must be clearly stated — buyers should never receive something different from what was shown",
                  "Processing and shipping times stated in your shop must be realistic and honored",
                  "You may not use another artist's photos or descriptions, even with modification",
                  "AI-generated or heavily edited images that misrepresent the actual item are not permitted",
                ]} />
              </Section>

              <Separator />

              <Section title="Content Use">
                <p className="text-sm leading-relaxed">
                  By listing on Artyssn, you grant Artyssn a non-exclusive, royalty-free license to display your listing images, profile photo, bio, and story content within the Artyssn platform and in promotional materials for the Artyssn marketplace. This includes: listing images appearing in browse, search, homepage, and the login page as clickable links to your product; profile photos and bios appearing on your artist page and in featured artist sections; and images from listings, bios, or stories being selected manually by Artyssn to feature in platform hero images and marketing surfaces. When your content is featured this way, it is because we believe your work represents something worth sharing with the broader Artyssn community. You retain full ownership of all your content. This license ends if you remove the content from the platform. You can control whether your images are eligible for hero and promotional use at any time from your artist dashboard.
                </p>
              </Section>

              <Separator />

              <Section title="Seller Conduct">
                <BulletList items={[
                  "Respond to customer messages within 72 hours — buyers should never be left without a response for more than 3 days",
                  "Ship orders within your stated processing time; if no processing time is specified, ship within 5 business days of payment",
                  "All orders must be shipped using a label purchased through Artyssn's integrated shipping. Shipping outside the platform prevents automatic delivery confirmation and payout release.",
                  "Honor your shop's return and cancellation policies as stated",
                  "Do not ask customers to leave only positive reviews, offer incentives for reviews, or request review changes",
                  "Maintain professional and respectful communication with all customers — disputes are part of any business, and how you handle them matters",
                  "Do not attempt to move transactions off the Artyssn platform to avoid fees — all sales to customers discovered through Artyssn must be completed through the platform",
                ]} />
              </Section>

              <Separator />

              <Section title="Performance Standards">
                <p className="text-sm leading-relaxed mb-3">
                  Artyssn monitors shop performance to protect buyers and maintain platform quality. Accounts that consistently underperform are reviewed and may be suspended.
                </p>
                <div className="grid sm:grid-cols-3 gap-3 mb-4">
                  {[
                    { label: "Minimum rating", value: "3.5 stars", note: "Below this triggers an account review" },
                    { label: "Response time", value: "72 hours", note: "Repeated late responses flagged" },
                    { label: "Dispute rate", value: "Under 5%", note: "Of total orders in any 90-day period" },
                  ].map(({ label, value, note }) => (
                    <div key={label} className="bg-neutral-50 rounded-lg p-3 text-center">
                      <p className="text-xs text-gray-600 uppercase tracking-wider mb-1">{label}</p>
                      <p className="text-lg font-bold text-[#4A90A4]">{value}</p>
                      <p className="text-xs text-gray-500 mt-1">{note}</p>
                    </div>
                  ))}
                </div>
                <p className="text-sm text-gray-500">
                  Falling below these thresholds does not result in automatic suspension — it triggers a review. We reach out before taking action wherever possible.
                </p>
              </Section>

              <Separator />

              <Section title="Fees & Payouts">
                <p className="text-sm leading-relaxed mb-4">
                  Artyssn charges a <strong>10% platform fee on the item price</strong> of each sale. In addition, Stripe charges a payment processing fee of <strong>2.9% + 30¢</strong> on the total transaction amount (items + shipping). Both are deducted before your payout is calculated.
                </p>

                <div className="bg-[#EEF5F8] rounded-xl p-5 text-sm space-y-2 mb-4">
                  {[
                    { label: "Item price", value: "$40.00" },
                    { label: "Stripe processing fee (2.9% + 30¢)", value: "− $1.46" },
                    { label: "Platform fee (10%)", value: "− $4.00" },
                    { label: "Shipping label (actual cost)", value: "− $7.50" },
                  ].map(({ label, value }) => (
                    <div key={label} className="flex justify-between text-gray-600">
                      <span>{label}</span><span>{value}</span>
                    </div>
                  ))}
                  <div className="flex justify-between font-semibold text-gray-800 border-t border-[#C8DFE8] pt-2 mt-1">
                    <span>Your payout</span><span className="text-emerald-600">$27.04</span>
                  </div>
                  <p className="text-xs text-gray-600 pt-1">Example only — actual amounts vary by sale price and shipping destination.</p>
                </div>

                <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 space-y-2 text-sm text-gray-600 mb-3">
                  <div className="flex items-start gap-2">
                    <CheckCircle size={15} className="text-emerald-500 mt-0.5 shrink-0" />
                    <p><strong>No fee on shipping.</strong> Artyssn does not charge a platform fee on shipping costs. Some marketplaces do this to prevent sellers from inflating shipping to avoid fees. Because Artyssn's shipping is handled entirely through our integrated carrier network (EasyPost), rates are set in real time by the carrier and reflect actual costs — there is no mechanism to inflate them, and no reason to charge a fee on them. Your shipping cost is always the exact amount charged by the carrier, nothing more. Because all orders must be shipped through the platform for delivery tracking and payout purposes, this real-time rate is always what you pay — there is no alternative carrier arrangement available for Artyssn orders.</p>
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800 mb-3">
                  <p className="font-semibold mb-1">7-day payout hold</p>
                  <p className="text-xs leading-relaxed">Payouts are held for <strong>7 days</strong> after an order is marked delivered. Delivery confirmation comes automatically from the carrier when you ship through Artyssn's integrated shipping — no manual action needed. Orders shipped outside the platform cannot be automatically confirmed as delivered and will not trigger payout release. Once the hold clears, the payout status changes to "Payout ready."</p>
                </div>

                <BulletList items={[
                  "Payouts are released 7 days after carrier-confirmed delivery via Artyssn's integrated shipping",
                  "Payouts may be held beyond 7 days during an open dispute until the dispute is resolved",
                  "Artyssn reserves the right to withhold payouts on accounts under review for policy violations",
                  "Use the Pricing Calculator in Artist Tools to see a full fee breakdown for any sale price before you list",
                ]} />
              </Section>

              <Separator />

              <Section title="Returns & Disputes">
                <p className="text-sm leading-relaxed mb-3">
                  Artyssn handles return logistics automatically. Customers can request a prepaid return label directly from their order page within 14 days of delivery — you will be notified when a return is initiated.
                </p>
                <BulletList items={[
                  "You are expected to cooperate with the returns process and accept returned items in good faith",
                  "When a returned item arrives, you are encouraged (not required) to submit a condition report through your Orders tab — this protects you if the return reason is disputed",
                  "If you believe a return is fraudulent or the returned item is not in the condition described, you may file a dispute through the condition report; our admin team will review",
                  "Repeated or patterns of disputed returns may be flagged for review",
                ]} />
                <p className="text-sm mt-3">
                  Full details: <Link to="/returns-policy" className="text-[#4A90A4] underline">Returns & Exchanges Policy</Link>
                </p>
              </Section>

              <Separator />

              <Section title="Chargebacks">
                <p className="text-sm leading-relaxed mb-3">
                  A chargeback is different from a return: it's when a customer disputes a charge directly with their bank or card issuer, rather than through Artyssn's own returns process. Because Artyssn is the merchant of record for all sales, we are directly liable to Stripe and the card networks for chargebacks — this liability exists regardless of whether a payout has already been released to you.
                </p>
                <p className="text-sm leading-relaxed mb-3">
                  If a chargeback occurs on an order involving your sale:
                </p>
                <div className="space-y-3">
                  <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 text-sm text-gray-600">
                    We'll notify you and may ask for evidence (proof of shipment, tracking, delivery confirmation, or relevant communication with the buyer) to help contest the dispute.
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
                    <p className="leading-relaxed">
                      If a chargeback is lost and Artyssn determines the loss resulted from your conduct — for example, the item was never shipped, or was materially not as described — Artyssn reserves the right to deduct the disputed amount from your current or future payouts. We'll notify you of the determination and the amount before any deduction is applied. This right is limited to the disputed amount itself and does not include additional penalties.
                    </p>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 text-sm text-gray-600">
                    Any hold or adjustment to your payouts related to a chargeback is reviewed individually by our admin team — it is not automatic.
                  </div>
                </div>
              </Section>

              <Separator />

              <Section title="Account Actions">
                <p className="text-sm leading-relaxed mb-4">
                  When a violation occurs, Artyssn's response depends on severity and history.
                </p>
                <div className="space-y-3">
                  {[
                    {
                      level: "Warning",
                      color: "bg-amber-50 border-amber-200 text-amber-800",
                      dot: "bg-amber-400",
                      desc: "First or minor violations — inaccurate listing, slow response time, late shipment. A warning is issued with guidance on correcting the issue.",
                    },
                    {
                      level: "Listing removal or temporary suspension",
                      color: "bg-orange-50 border-orange-200 text-orange-800",
                      dot: "bg-orange-400",
                      desc: "Repeated minor violations, a major violation (misrepresented item, review manipulation, off-platform transaction), or performance consistently below standards.",
                    },
                    {
                      level: "Permanent ban",
                      color: "bg-red-50 border-red-200 text-red-800",
                      dot: "bg-red-400",
                      desc: "Listing prohibited items, fraud, harassment, or any action that causes direct harm to buyers or the platform. No warning required. Outstanding payouts may be withheld pending investigation.",
                    },
                  ].map(({ level, color, dot, desc }) => (
                    <div key={level} className={`border rounded-lg px-4 py-3 text-sm ${color}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <div className={`w-2 h-2 rounded-full ${dot}`} />
                        <p className="font-semibold">{level}</p>
                      </div>
                      <p className="text-xs leading-relaxed opacity-80">{desc}</p>
                    </div>
                  ))}
                </div>
              </Section>

              <Separator />

              <Section title="Appeals">
                <p className="text-sm leading-relaxed">
                  If your shop or a listing has been suspended or removed, you may appeal within <strong>14 days</strong> by emailing <a href="mailto:support@artyssn.com" className="text-[#4A90A4] underline">support@artyssn.com</a> with your order or account ID and the reason for your appeal. We aim to respond to all appeals within 5 business days.
                </p>
              </Section>

              <Separator />

              <Section title="Artyssn's Right to Moderate">
                <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-4 text-sm text-gray-700 leading-relaxed">
                  <div className="flex items-start gap-2">
                    <AlertCircle size={15} className="text-gray-600 mt-0.5 shrink-0" />
                    <p>
                      Artyssn reserves the right to remove any listing, suspend, or permanently close any shop that conflicts with the platform's values, community standards, or the experience we are committed to providing buyers — even if no specific written rule is explicitly violated. We do not exercise this lightly, but we will exercise it when the integrity of the platform requires it.
                    </p>
                  </div>
                </div>
              </Section>

              <Separator />

              <Section title="Changes to This Agreement">
                <p className="text-sm leading-relaxed">
                  Artyssn may update these standards as the platform evolves. When material changes are made, artists will be notified by email at least 14 days before the changes take effect. Continuing to sell on the platform after that date constitutes acceptance of the updated agreement.
                </p>
              </Section>

              <Separator />

              <section ref={questionsSectionRef} className="bg-[#EEF5F8] rounded-xl p-6">
                <h2 className="text-xl font-semibold text-[#4A90A4] mb-2">Questions about these standards?</h2>
                <p className="text-gray-600 mb-4 text-sm">
                  If something here is unclear or you want to check whether a specific item or practice is permitted, reach out before listing — not after.
                </p>
                <a
                  href="mailto:support@artyssn.com"
                  className="inline-block bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
                >
                  Contact Support
                </a>
              </section>

            </div>
          </div>
        </div>
      </div>
      {(!agreedAt || (termsVersion !== null && termsVersion < CURRENT_TERMS_VERSION)) && user && (
        <div className="sticky bottom-0 bg-white border-t border-gray-200 shadow-lg z-10">
          <div className="container-custom max-w-3xl py-4 flex flex-col sm:flex-row items-center justify-end gap-4">
            {isReagreement && !hasScrolledToBottom ? (
              <p className="text-sm text-amber-600 flex items-center gap-1.5">
                <AlertCircle size={14} className="flex-shrink-0" /> Scroll to the bottom to continue
              </p>
            ) : (
              <p className="text-sm text-gray-500">By clicking the button you confirm you have read and agree to these standards.</p>
            )}
            <Button
              onClick={handleAgree}
              disabled={isSubmitting || !profileLoaded || (isCustomer && !sessionStorage.getItem("artyssn_invite_code") && artistSignupModeLoading) || (isReagreement && !hasScrolledToBottom)}
              className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white shrink-0 w-full sm:w-auto"
            >
              {isSubmitting
                ? <><Loader2 size={15} className="animate-spin mr-2" /> Submitting…</>
                : isCustomer ? "I Agree — Become an Artist"
                : agreedAt ? "I Agree — Accept Updated Terms"
                : "I Agree — Create My Shop"}
            </Button>
          </div>
        </div>
      )}
      <Footer />
    </>
  );
};

export default ArtistAgreementPage;

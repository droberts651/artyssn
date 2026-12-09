
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Separator } from "@/components/ui/separator";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { useArtistSignupMode } from "@/hooks/useArtistSignupMode";

const faqs = [
  {
    question: "How do I place an order?",
    answer: "Browse our categories or search for specific items. When you find something you like, click on it to view details, then click 'Add to Cart'. When you're ready to checkout, proceed to your cart and follow the checkout process."
  },
  {
    question: "What payment methods do you accept?",
    answer: "We accept all major credit and debit cards through Stripe — Visa, Mastercard, American Express, and Discover. Payment is processed securely at checkout."
  },
  {
    question: "How long will shipping take?",
    answer: "Because every item is handmade, each artist sets their own processing time — how long it takes to prepare your order before shipping. Most artists ship within 3–5 business days. Once shipped, delivery typically takes another 3–7 business days depending on your location and the carrier service chosen."
  },
  {
    question: "Can I return or exchange an item?",
    answer: "Yes, we offer returns and exchanges within 14 days of receiving your order. Please note that custom-made items may have different return policies. Check our Returns & Exchanges policy for details."
  },
  {
    question: "Are all items handcrafted?",
    answer: "Yes, every item on Artyssn is handcrafted by our verified artists. We personally vet each maker to ensure they meet our standards for quality and craftsmanship."
  },
  {
    question: "How do I contact an artist with questions?",
    answer: "Each artist has a profile page where you can send them a direct message — that's the fastest way to get a response. If you're having trouble reaching them, you can also contact us at support@artyssn.com."
  },
  {
    question: "Can I request custom orders?",
    answer: "Many artists accept custom orders. Check the artist's profile to see if they've indicated they're open to commissions, or send them a direct message to ask — most are happy to discuss what's possible."
  },
  {
    question: "How do I become a seller on Artyssn?",
    answer: "Apply at artyssn.com/artist/apply — it takes about 5 minutes. Tell us about your craft, describe your process, and share a few photos of your work. We review every application personally and respond within a few days. If your work is genuinely handmade by you, we'd love to have you."
  },
  {
    question: "Do you ship internationally?",
    answer: "Not at the moment, but that may change in the future as the platform grows."
  },
  {
    question: "How are artists compensated?",
    answer: "Artists set their own prices and keep 90% of every sale. Artyssn takes a 10% platform fee — there are no listing fees, no monthly costs, and no hidden charges."
  }
];

const FAQPage = () => {
  const { mode } = useArtistSignupMode();
  useDocumentMeta({
    title: "FAQ | Artyssn",
    canonical: "https://artyssn.com/faq",
  });
  const artistSignupAnswer = mode === "open"
    ? "Create an account, accept the artist agreement, and set up your shop. Your shop stays unpublished until you're ready."
    : "Apply at artyssn.com/artist/apply — it takes about 5 minutes. Tell us about your craft, describe your process, and share a few photos of your work. We review every application personally and respond within a few days. If your work is genuinely handmade by you, we'd love to have you.";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow bg-neutral-200">
        <div className="container-custom py-12">
          <h1 className="text-3xl md:text-4xl font-bold text-[#4A90A4] mb-8">Frequently Asked Questions</h1>
          
          <p className="text-gray-600 mb-8 max-w-3xl">
            Find answers to common questions about Artyssn, our products, ordering, shipping, and more. If you can't find what you're looking for, please don't hesitate to reach out to us directly.
          </p>
          
          <div className="space-y-6">
            {faqs.map((faq, index) => (
              <div key={index} className="bg-[#F6F6F7] rounded-lg p-6">
                <h3 className="text-xl font-semibold text-[#4A90A4] mb-2">{faq.question}</h3>
                <p className="text-gray-600">{faq.question === "How do I become a seller on Artyssn?" ? artistSignupAnswer : faq.answer}</p>
              </div>
            ))}
          </div>
          
          <div className="mt-12 bg-[#E3F2FD] rounded-lg p-8 text-center">
            <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Still Have Questions?</h2>
            <p className="text-gray-600 mb-6">
              We're happy to help. Reach out and we'll respond within 1–2 business days.
            </p>
            <a href="mailto:support@artyssn.com" className="btn-primary">Contact Support</a>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default FAQPage;



import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Separator } from "@/components/ui/separator";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

const TermsOfServicePage = () => {
  useDocumentMeta({
    title: "Terms of Service | Artyssn",
    canonical: "https://artyssn.com/terms-of-service",
  });

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow bg-neutral-200">
        <div className="container-custom py-12">
          <h1 className="text-3xl md:text-4xl font-bold text-[#4A90A4] mb-8">Terms of Service</h1>

          <p className="text-gray-600 mb-8">
            By accessing or using Artyssn ("the Platform," "we," "us"), you agree to these Terms of Service. If you don't agree, please don't use the Platform.
          </p>

          <div className="prose max-w-none text-gray-600">
            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">1. What Artyssn Is</h2>
              <p>
                Artyssn is an online marketplace connecting independent artists and makers ("Artists") with buyers ("Customers"). Artyssn facilitates listings, payments, and shipping between Artists and Customers but does not manufacture, own, or take title to the items sold.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">2. Accounts</h2>
              <p>
                You must provide accurate information when creating an account and are responsible for maintaining the security of your login credentials. You must be at least 18 years old to create an account or make a purchase.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">3. Purchases</h2>
              <p>
                When you purchase an item, you're entering into a transaction directly with the Artist who made it. Artyssn processes payment on the Artist's behalf and charges a platform fee, as described in our payout information for artists. Prices, availability, and item descriptions are set by individual Artists.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">4. Artists</h2>
              <p>
                Artists selling on Artyssn agree to the separate Artist Agreement, which governs listing, fulfillment, payout, and conduct requirements specific to selling on the Platform.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">5. Prohibited Conduct</h2>
              <p className="mb-4">
                You agree not to:
              </p>
              <ul className="list-disc pl-6 mb-4 space-y-2">
                <li>Use the Platform for any unlawful purpose</li>
                <li>Misrepresent your identity or affiliation</li>
                <li>Attempt to circumvent or interfere with the Platform's security, payment, or fee systems</li>
                <li>Upload content that infringes on others' intellectual property or violates any applicable law</li>
              </ul>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">6. Intellectual Property</h2>
              <p>
                Artists retain all rights to their own work. By listing an item, an Artist grants Artyssn a license to display images, descriptions, and related content for the purpose of operating the Platform. The Artyssn name, logo, and platform design are the property of Artyssn.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">7. Disclaimers</h2>
              <p>
                The Platform is provided "as is." Artyssn does not guarantee the accuracy of listings, the quality of items sold, or uninterrupted availability of the service. Artyssn is not a party to the transaction between Artist and Customer beyond facilitating payment and, where applicable, shipping.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">8. Limitation of Liability</h2>
              <p>
                To the fullest extent permitted by law, Artyssn's liability to you for any claim arising from your use of the Platform is limited to the amount you paid to Artyssn in the preceding 12 months, if any.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">9. Changes to These Terms</h2>
              <p>
                We may update these Terms from time to time. Continued use of the Platform after changes take effect constitutes acceptance of the revised Terms.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">10. Governing Law</h2>
              <p>
                These Terms are governed by the laws of the State of New Hampshire, without regard to conflict-of-law principles.
              </p>
            </section>

            <Separator className="my-8" />

            <section>
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">11. Contact</h2>
              <p>
                Questions about these Terms can be sent to:
              </p>
              <div className="mt-4">
                <p>Email: <a href="mailto:hello@artyssn.com" className="text-[#4A90A4] underline">hello@artyssn.com</a></p>
              </div>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default TermsOfServicePage;

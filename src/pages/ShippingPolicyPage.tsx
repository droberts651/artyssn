import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Separator } from "@/components/ui/separator";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

const ShippingPolicyPage = () => {
  useDocumentMeta({
    title: "Shipping Policy | Artyssn",
    canonical: "https://artyssn.com/shipping-policy",
  });

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow bg-neutral-200">
        <div className="container-custom py-12">
          <h1 className="text-3xl md:text-4xl font-bold text-[#4A90A4] mb-8">Shipping Policy</h1>

          <div className="prose max-w-none text-gray-600">
            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">How Shipping Works on Artyssn</h2>
              <p className="mb-4">
                Artyssn is a marketplace connecting buyers directly with independent artists. Each order is shipped by the artist who made your item — not from a central warehouse. This means your purchase ships with the care and personal attention of the maker.
              </p>
              <p className="mb-4">
                When your order is ready, the artist purchases a shipping label through our integrated carrier network and your order is on its way. You'll receive a tracking number as soon as the label is created so you can follow your package every step of the way.
              </p>
              <p>
                All Artyssn orders are shipped through our integrated carrier network — artists purchase labels directly through the platform, which is how your tracking number is automatically attached to your order and how delivery confirmation is recorded. If you haven't received a tracking number within your artist's stated processing time, contact the artist through their shop page or reach out to Artyssn support.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Processing Times</h2>
              <p className="mb-4">
                Because every item on Artyssn is handcrafted, processing times vary by artist and item. Most artists ship within 3–5 business days of receiving your order. Custom or made-to-order items may take longer — check the individual listing for the artist's stated processing time.
              </p>
              <p>
                If you have a deadline or special request, use the order notes field at checkout to let the artist know.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Shipping Methods & Rates</h2>
              <p className="mb-4">
                Artists on Artyssn ship via USPS, UPS, and FedEx. The available rates and services for your order are calculated at the time of fulfillment based on the package size, weight, and your delivery address. Rates vary by carrier and service level.
              </p>
              <p className="mb-4">
                Estimated delivery times after shipment:
              </p>
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse border border-gray-200 mb-4">
                  <thead>
                    <tr className="bg-[#D1E8E2]">
                      <th className="border border-gray-200 px-4 py-2 text-left">Service Level</th>
                      <th className="border border-gray-200 px-4 py-2 text-left">Estimated Delivery</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-gray-200 px-4 py-2">Ground / Standard</td>
                      <td className="border border-gray-200 px-4 py-2">3–7 business days</td>
                    </tr>
                    <tr className="bg-gray-50">
                      <td className="border border-gray-200 px-4 py-2">Priority / Expedited</td>
                      <td className="border border-gray-200 px-4 py-2">2–3 business days</td>
                    </tr>
                    <tr>
                      <td className="border border-gray-200 px-4 py-2">Express / Overnight</td>
                      <td className="border border-gray-200 px-4 py-2">1–2 business days</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                Delivery estimates are provided by the carrier and may vary due to weather, holidays, or other delays outside our control.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Domestic Shipping Only</h2>
              <p className="mb-4">
                At this time, Artyssn supports shipping within the United States only. We are not able to fulfill orders to international addresses. We're working to expand our shipping reach — international shipping will be available in a future update.
              </p>
              <p>
                If you are located outside the US and are interested in a specific artist's work, we encourage you to reach out to the artist directly through their shop page.
              </p>
            </section>

            <Separator className="my-8" />

            <section className="mb-8">
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Order Tracking</h2>
              <p className="mb-4">
                Once an artist purchases a shipping label for your order, a tracking number is recorded automatically. You can use this number on the carrier's website (USPS, UPS, or FedEx) to follow your package in real time.
              </p>
              <p className="mb-4">
                Your order status on Artyssn will update automatically when the carrier confirms delivery — no action needed on your part.
              </p>
              <p className="text-sm text-gray-600">
                Tracking is available for all Artyssn orders, which are required to ship through our integrated carrier network. If your order tracking is not updating, please contact the artist or Artyssn support.
              </p>
            </section>

            <Separator className="my-8" />

            <section>
              <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Questions About Your Shipment?</h2>
              <p className="mb-4">
                For questions about a specific order, the best first step is to contact the artist directly through their shop page — they have the most up-to-date information about your package.
              </p>
              <p className="mb-4">
                For platform-level shipping support, reach out to us at <a href="mailto:support@artyssn.com" className="text-[#4A90A4] underline">support@artyssn.com</a>.
              </p>
              <p className="text-sm text-gray-600">
                Last updated May 12, 2026.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ShippingPolicyPage;

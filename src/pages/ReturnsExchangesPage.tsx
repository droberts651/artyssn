import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Separator } from "@/components/ui/separator";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

const ReturnsExchangesPage = () => {
  useDocumentMeta({
    title: "Returns & Exchanges | Artyssn",
    canonical: "https://artyssn.com/returns-policy",
  });

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">
          <div className="bg-white rounded-xl shadow-sm p-8 md:p-12 max-w-3xl mx-auto">
            <h1 className="text-3xl md:text-4xl font-bold text-[#4A90A4] mb-2">Returns & Exchanges</h1>
            <p className="text-gray-500 mb-8 text-sm">Last updated May 14, 2026</p>

            <div className="prose max-w-none text-gray-600 space-y-8">

              {/* Policy overview */}
              <section>
                <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Our Return Policy</h2>
                <p className="mb-4">
                  We want you to love what you ordered. If something isn't right, you can request a return within <strong>14 days of delivery</strong>. When you do, we'll automatically generate a prepaid return shipping label through our carrier network — no need to find your own box or hunt for rates.
                </p>
                <ul className="list-disc pl-5 space-y-2">
                  <li>Returns must be requested within <strong>14 days of delivery</strong></li>
                  <li>Items must be <strong>unused and in original condition</strong></li>
                  <li>Custom-made or personalized items are <strong>not eligible for return</strong> unless defective or misrepresented</li>
                  <li>The cost of the prepaid return label is <strong>deducted from your refund</strong></li>
                  <li>Refunds are processed within <strong>5–7 business days</strong> after the artist receives and inspects the item</li>
                </ul>
              </section>

              <Separator />

              {/* How it works */}
              <section>
                <h2 className="text-2xl font-semibold text-[#4A90A4] mb-6">How Returns Work</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  {[
                    {
                      step: "1",
                      title: "Request online",
                      body: "Open your order in My Orders, expand it, and click 'Request Return.' Select the reason that best describes your situation. For any damage claim, you can attach a photo — it helps resolve the return faster.",
                    },
                    {
                      step: "2",
                      title: "Get your prepaid label",
                      body: "A prepaid shipping label is generated instantly via our carrier network. Download it right from the order page and print it at home or at any carrier location.",
                    },
                    {
                      step: "3",
                      title: "Ship the item back",
                      body: "Pack the item securely in its original packaging if possible, attach the label, and drop it off at any compatible carrier location.",
                    },
                    {
                      step: "4",
                      title: "Receive your refund",
                      body: "Once the artist receives and verifies the returned item, your refund is issued within 5–7 business days. The return label cost is deducted unless your return qualifies for a full refund.",
                    },
                  ].map(({ step, title, body }) => (
                    <div key={step} className="bg-neutral-100 p-5 rounded-xl">
                      <div className="w-9 h-9 bg-[#4A90A4] rounded-full flex items-center justify-center mb-3 text-white font-bold text-sm">{step}</div>
                      <h3 className="font-semibold text-gray-800 mb-1">{title}</h3>
                      <p className="text-sm text-gray-600">{body}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Return reason outcomes */}
              <section>
                <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">Return Reasons & What Happens</h2>
                <p className="mb-4 text-sm">The reason you select affects how your refund is calculated.</p>
                <div className="overflow-x-auto rounded-xl border border-gray-100">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {["Reason", "Label cost", "Refund"].map((h) => (
                          <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-600 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {[
                        { reason: "Changed my mind",           label: "Deducted from refund",  refund: "Order total − label cost" },
                        { reason: "Not as described",          label: "Deducted from refund",  refund: "Order total − label cost" },
                        { reason: "Wrong item received",       label: "Deducted from refund",  refund: "Order total − label cost" },
                        { reason: "Item damaged or defective", label: "Deducted from refund",  refund: "Order total − label cost" },
                        { reason: "Damaged in transit",        label: "Covered — carrier claim", refund: "Full order total" },
                        { reason: "Other",                     label: "Deducted from refund",  refund: "Order total − label cost" },
                      ].map(({ reason, label, refund }) => (
                        <tr key={reason} className={`hover:bg-gray-50 ${reason === "Damaged in transit" ? "bg-emerald-50" : ""}`}>
                          <td className="px-4 py-3 font-medium text-gray-800">{reason}</td>
                          <td className="px-4 py-3 text-gray-600">{label}</td>
                          <td className={`px-4 py-3 ${reason === "Damaged in transit" ? "text-emerald-700 font-medium" : "text-gray-600"}`}>{refund}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-gray-600 mt-3">
                  For transit damage claims, a carrier claim is filed on your behalf to recover the cost. Attaching a photo of the damaged packaging strengthens the claim.
                </p>
              </section>

              <Separator />

              {/* Refund calculation */}
              <section>
                <h2 className="text-2xl font-semibold text-[#4A90A4] mb-4">How Your Refund Is Calculated</h2>
                <p className="mb-4">
                  When you request a return, we purchase the most cost-effective ground shipping label for your return package. That label cost is transparently shown to you before you confirm, and deducted from your refund.
                </p>
                <div className="bg-[#EEF5F8] rounded-xl p-5 text-sm space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Original order total</span>
                    <span className="font-medium text-gray-800">$42.00</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Return label cost</span>
                    <span className="font-medium text-gray-800">− $7.50</span>
                  </div>
                  <div className="flex justify-between border-t border-[#C8DFE8] pt-2">
                    <span className="font-semibold text-gray-800">Estimated refund</span>
                    <span className="font-semibold text-emerald-600">$34.50</span>
                  </div>
                  <p className="text-xs text-gray-600 pt-1">
                    Example only — actual label cost varies by package weight and destination.
                  </p>
                </div>
              </section>

              <Separator />

              {/* FAQ */}
              <section>
                <h2 className="text-2xl font-semibold text-[#4A90A4] mb-5">Frequently Asked Questions</h2>
                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="damaged">
                    <AccordionTrigger className="text-left font-medium text-gray-800">What if my item arrives damaged?</AccordionTrigger>
                    <AccordionContent className="text-gray-600 space-y-2">
                      <p>There are two types of damage — choose the reason that matches your situation:</p>
                      <p><strong>Damaged in transit</strong> — the packaging is visibly crushed, punctured, or wet and the damage was clearly caused by the carrier. Select this reason and you'll receive a <strong>full refund with no label cost deducted</strong>. A carrier claim is filed on your behalf. Attaching a photo of the damaged box and item speeds up the process.</p>
                      <p><strong>Item damaged or defective</strong> — the item arrived broken, defective, or significantly different from its listing photos without any obvious carrier damage. Select this reason, optionally attach a photo, and you'll receive a refund minus the return label cost. If the artist disputes the claim, we review both sides before issuing a final decision.</p>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="custom">
                    <AccordionTrigger className="text-left font-medium text-gray-800">Can I return a custom or personalized item?</AccordionTrigger>
                    <AccordionContent className="text-gray-600">
                      Custom and personalized items are generally non-returnable because they were made specifically for you. The exception is if the item is defective or significantly different from what was described — in that case, contact <a href="mailto:support@artyssn.com" className="text-[#4A90A4] underline">support@artyssn.com</a> and we'll review your case.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="exchange">
                    <AccordionTrigger className="text-left font-medium text-gray-800">Can I exchange instead of returning?</AccordionTrigger>
                    <AccordionContent className="text-gray-600">
                      Exchanges aren't currently handled automatically through the platform. To arrange an exchange, request a return for the original item and place a new order for the item you want. You can also message the artist directly through their shop page to discuss options.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="window">
                    <AccordionTrigger className="text-left font-medium text-gray-800">What if I miss the 14-day window?</AccordionTrigger>
                    <AccordionContent className="text-gray-600">
                      Returns must be initiated within 14 days of delivery. If you've missed the window due to an extenuating circumstance, reach out to <a href="mailto:support@artyssn.com" className="text-[#4A90A4] underline">support@artyssn.com</a> and we'll do our best to help.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="label">
                    <AccordionTrigger className="text-left font-medium text-gray-800">Where do I print the return label?</AccordionTrigger>
                    <AccordionContent className="text-gray-600">
                      The label downloads as a PDF. You can print it at home, at a library, or at a shipping carrier location. Most USPS, UPS, and FedEx stores can print it for you if you bring the PDF on your phone or a USB drive.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="refund-timing">
                    <AccordionTrigger className="text-left font-medium text-gray-800">How long does the refund take?</AccordionTrigger>
                    <AccordionContent className="text-gray-600">
                      Once the artist confirms receipt of the returned item, your refund is processed within 5–7 business days. The funds return to your original payment method. You'll receive an email confirmation when the refund is issued.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="gift">
                    <AccordionTrigger className="text-left font-medium text-gray-800">Can a gift recipient request a return?</AccordionTrigger>
                    <AccordionContent className="text-gray-600">
                      Returns must be initiated by the account that placed the original order, since that's where the refund is sent. If you received an item as a gift and need to return it, ask the purchaser to initiate the return from their account, or contact <a href="mailto:support@artyssn.com" className="text-[#4A90A4] underline">support@artyssn.com</a> for assistance.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="dispute">
                    <AccordionTrigger className="text-left font-medium text-gray-800">What if the artist disputes my return?</AccordionTrigger>
                    <AccordionContent className="text-gray-600 space-y-2">
                      <p>When an artist receives a returned item, they may submit a condition report. If their report indicates the item arrived in a condition inconsistent with your stated reason — for example, they received a visibly used or physically damaged item after a "changed my mind" return — they can flag a dispute.</p>
                      <p>If a dispute is filed, your refund is paused and our admin team reviews both sides, including any photos submitted by you and the artist. We aim to resolve disputes within 3–5 business days and will contact both parties with the outcome.</p>
                      <p>Submitting a photo with your return request is the simplest way to protect yourself and prevent a dispute from arising.</p>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </section>

              <Separator />

              {/* CTA */}
              <section className="bg-[#EEF5F8] rounded-xl p-6">
                <h2 className="text-xl font-semibold text-[#4A90A4] mb-2">Ready to start a return?</h2>
                <p className="text-gray-600 mb-5 text-sm">
                  Head to your order history — eligible orders will show a "Request Return" button.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/orders"
                    className="inline-block bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
                  >
                    View My Orders
                  </Link>
                  <a
                    href="mailto:support@artyssn.com"
                    className="inline-block bg-white border border-gray-200 hover:border-[#4A90A4] text-gray-700 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
                  >
                    Contact Support
                  </a>
                </div>
              </section>

            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ReturnsExchangesPage;

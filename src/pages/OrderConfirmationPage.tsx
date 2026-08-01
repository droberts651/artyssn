
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle, Clock, AlertTriangle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LoadingSpinner from "@/components/LoadingSpinner";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/lib/auth";
import { formatDate } from "@/lib/dateUtils";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

// Statuses that mean the payment did not go through — shown as a failure state
// rather than the default "thank you", however the customer arrived here.
const FAILED_STATUSES = new Set(["payment_failed", "canceled", "cancelled"]);

type ConfirmState = "loading" | "paid" | "processing" | "failed";

const OrderConfirmationPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { clearCart } = useCartStore();
  const { user } = useAuthStore();

  const orderId = searchParams.get("order_id");
  const redirectStatus = searchParams.get("redirect_status");

  const [state, setState] = useState<ConfirmState>("loading");

  useEffect(() => {
    clearCart();
  }, [clearCart]);

  // The order's real status is set exclusively by the Stripe webhook (server-side,
  // verified against Stripe directly) — this page only ever *reads* it. It used to
  // write status:"paid" here based on nothing but the order_id/redirect_status URL
  // params, which are entirely client-controlled and unverified; RLS happened to
  // block that write for ordinary customers, but the page shouldn't have been able
  // to attempt it in the first place.
  useEffect(() => {
    if (!orderId) { setState("failed"); return; }

    // Stripe's own redirect already tells us the outcome for methods that require
    // a redirect (e.g. failed/canceled 3DS) — no need to poll for those.
    if (redirectStatus === "failed" || redirectStatus === "canceled") {
      setState("failed");
      return;
    }
    if (redirectStatus === "processing") {
      setState("processing");
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const MAX_ATTEMPTS = 6; // ~12s of polling for the webhook to land

    const poll = async () => {
      const { data } = await supabase.from("orders").select("status").eq("id", orderId).maybeSingle();
      if (cancelled) return;

      const status = data?.status;
      if (status && FAILED_STATUSES.has(status)) { setState("failed"); return; }
      if (status && status !== "pending") { setState("paid"); return; }

      attempts++;
      if (attempts >= MAX_ATTEMPTS) {
        // Webhook hasn't landed yet — reassure rather than block; it'll resolve
        // shortly and the customer's order history will reflect it either way.
        setState("processing");
        return;
      }
      setTimeout(poll, 2000);
    };
    poll();

    return () => { cancelled = true; };
  }, [orderId, redirectStatus]);

  // Generate a random order number
  const orderNumber = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;

  const handleContinueShopping = () => {
    // Get the last visited category from localStorage, if available. Nothing
    // in the app currently writes this key, but localStorage isn't otherwise
    // trusted input (an XSS elsewhere, a malicious extension, or a future
    // feature could write it) — validate the same way AuthPage validates its
    // redirect param before handing it to navigate(), rather than assuming
    // it's always safe just because it's internally-named.
    const lastCategory = localStorage.getItem("lastVisitedCategory");

    if (lastCategory && /^\/(?!\/|\\)/.test(lastCategory)) {
      navigate(lastCategory);
    } else {
      // Default to categories page if no last category
      navigate("/categories");
    }
  };

  if (state === "loading") {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex-grow flex items-center justify-center py-16">
          <LoadingSpinner />
        </div>
        <Footer />
      </div>
    );
  }

  if (state === "failed") {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow py-16">
          <div className="container-custom max-w-3xl">
            <div className="bg-white rounded-lg shadow-sm p-8 text-center">
              <div className="flex justify-center mb-6">
                <AlertTriangle size={64} className="text-red-500" />
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-craft-navy mb-4">
                We Couldn't Confirm Your Payment
              </h1>
              <p className="text-gray-600 mb-8">
                Something went wrong processing your payment, so this order hasn't been placed.
                You haven't been charged. Please try again, or contact support if the problem continues.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button
                  onClick={() => navigate("/cart")}
                  className="bg-craft-slateblue hover:bg-craft-slateblue/90 text-white"
                >
                  Back to Cart <ArrowRight className="ml-2" size={16} />
                </Button>
                <Button variant="outline" onClick={() => navigate("/contact-us")}>
                  Contact Support
                </Button>
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const isProcessing = state === "processing";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow py-16">
        <div className="container-custom max-w-3xl">
          <div className="bg-white rounded-lg shadow-sm p-8 text-center">
            <div className="flex justify-center mb-6">
              {isProcessing
                ? <Clock size={64} className="text-amber-500" />
                : <CheckCircle size={64} className="text-green-500" />}
            </div>

            <h1 className="text-2xl md:text-3xl font-bold text-craft-navy mb-4">
              {isProcessing ? "Your Order is Being Processed" : "Thank You for Your Order!"}
            </h1>

            <p className="text-gray-600 mb-6">
              {isProcessing
                ? "Your payment is being processed — this can take a few minutes to several business days depending on your payment method."
                : "Your order has been placed and is being prepared."}
              {user?.email && (
                <> {isProcessing
                  ? <>We'll send a confirmation to <span className="font-medium">{user.email}</span> once your payment clears.</>
                  : <>A confirmation has been sent to <span className="font-medium">{user.email}</span>.</>}
                </>
              )}
            </p>

            <div className="bg-gray-50 rounded-lg p-6 mb-8">
              <h2 className="text-lg font-semibold text-craft-navy mb-4">Order Details</h2>

              <div className="flex flex-col md:flex-row justify-between items-center mb-4 text-gray-700">
                <div className="mb-2 md:mb-0">
                  <span className="font-medium">Order Number:</span>
                  <span className="ml-2">{orderNumber}</span>
                </div>
                <div>
                  <span className="font-medium">Order Date:</span>
                  <span className="ml-2">{formatDate(new Date())}</span>
                </div>
              </div>

              <p className="text-sm text-gray-500">
                Please save your order number for future reference. You'll need it if you have any questions about your order.
              </p>
            </div>

            <div className="space-y-4">
              <p className="text-gray-600">
                {isProcessing
                  ? "We'll notify you once your payment is confirmed and your order is ready to ship. For questions, please contact our customer support."
                  : "We'll notify you once your order has shipped. For any questions or concerns, please contact our customer support."}
              </p>

              <div className="flex flex-col sm:flex-row gap-4 justify-center mt-6">
                <Button
                  onClick={handleContinueShopping}
                  className="bg-craft-slateblue hover:bg-craft-slateblue/90 text-white"
                >
                  Continue Shopping <ArrowRight className="ml-2" size={16} />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("/account/orders")}
                >
                  View My Orders
                </Button>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default OrderConfirmationPage;


import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useUpdateGuardStore } from "@/store/updateGuardStore";
import { ChevronLeft, CreditCard, Clock, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { toast } from "@/hooks/use-toast";
import { useCartStore } from "@/store/cartStore";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errorUtils";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";

const US_STATES: [string, string][] = [
  ["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],
  ["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],["GA","Georgia"],
  ["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],
  ["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],
  ["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],
  ["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],
  ["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],
  ["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],
  ["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],
  ["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],
  ["DC","District of Columbia"],
];

const STRIPE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
if (!STRIPE_KEY) throw new Error("Missing VITE_STRIPE_PUBLISHABLE_KEY environment variable");
const stripePromise = loadStripe(STRIPE_KEY);

const RESERVATION_SECONDS = 15 * 60;

const PaymentForm = ({
  clientSecret,
  orderId,
  onSuccess,
}: {
  clientSecret: string;
  orderId: string;
  onSuccess: () => void;
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const navigate = useNavigate();
  const { clearCart } = useCartStore();
  const { addLock, removeLock } = useUpdateGuardStore();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setIsProcessing(true);
    addLock();

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: window.location.origin + "/order-confirmation?order_id=" + orderId,
      },
      redirect: "if_required",
    });

    if (error) {
      toast({ title: "Payment failed", description: getErrorMessage(error, "An unexpected error occurred. Please try again."), variant: "destructive" });
      setIsProcessing(false);
      removeLock();
    } else {
      onSuccess();
      clearCart();
      removeLock();
      toast({ title: "Order placed successfully!", description: "Thank you for shopping with Artyssn" });
      navigate("/order-confirmation?order_id=" + orderId);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PaymentElement />
      <Button
        type="submit"
        className="w-full bg-craft-slateblue hover:bg-craft-slateblue/90 mt-4 text-white"
        disabled={isProcessing || !stripe || !elements}
      >
        {isProcessing ? "Processing..." : <><CreditCard className="mr-2" size={16} /> Complete Order</>}
      </Button>
    </form>
  );
};

const CheckoutPage = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { items, removeItem, updateQuantity, clearCart, calculateTotal } = useCartStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const { addLock, removeLock } = useUpdateGuardStore();

  // Block SW updates for the entire checkout session — a forced reload mid-checkout
  // could lose cart state, confuse the user about payment status, or interrupt
  // an in-flight Stripe confirmation.
  useEffect(() => {
    addLock();
    return () => removeLock();
  }, []);
  const [clientSecret, setClientSecret] = useState("");
  const [orderId, setOrderId] = useState("");
  const [shippingCents, setShippingCents] = useState<number | null>(null);
  const [previewShipping, setPreviewShipping] = useState<number | null>(null);
  const [isCalculatingPreview, setIsCalculatingPreview] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const reservationExpiresAt = useRef<Date | null>(null);
  const paymentCompleted = useRef(false);
  const previewAddressRef = useRef<{ address: string; city: string; state: string; zipCode: string } | null>(null);

  const [formData, setFormData] = useState({
    fullName: "",
    email: user?.email ?? "",
    address: "",
    city: "",
    state: "",
    zipCode: "",
  });
  const [artistGroups, setArtistGroups] = useState<{ artistId: string; storeName: string }[]>([]);
  const [isLoadingGroups, setIsLoadingGroups] = useState(false);
  const [artistNotes, setArtistNotes] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Set<string>>(new Set());

  type StockIssue = { itemId: string; title: string; available: number };
  const [stockIssues, setStockIssues] = useState<StockIssue[]>([]);

  // Check item availability as soon as the page loads so customers know
  // before they fill in any form fields — not after clicking Proceed.
  useEffect(() => {
    if (items.length === 0) return;
    supabase
      .from("items")
      .select("id, title, quantity, status")
      .in("id", items.map((i) => i.id))
      .then(({ data }) => {
        if (!data) return;
        const issues: StockIssue[] = [];
        for (const dbItem of data) {
          const cartItem = items.find((ci) => ci.id === dbItem.id);
          if (!cartItem) continue;
          const effectiveQty = dbItem.status === "active" ? dbItem.quantity : 0;
          if (effectiveQty < cartItem.quantity) {
            issues.push({ itemId: dbItem.id, title: dbItem.title ?? cartItem.name, available: effectiveQty });
          }
        }
        setStockIssues(issues);
      });
  }, []); // mount only — re-checked server-side at reservation time

  const handleResolveIssue = (itemId: string, newQty?: number) => {
    if (newQty && newQty > 0) {
      updateQuantity(itemId, newQty);
    } else {
      removeItem(itemId);
    }
    setStockIssues((prev) => prev.filter((i) => i.itemId !== itemId));
  };

  // If auth state resolves after initial render, back-fill the email.
  useEffect(() => {
    if (user?.email) {
      setFormData((prev) => ({ ...prev, email: prev.email || user.email! }));
    }
  }, [user?.email]);

  // Fetch artist info for cart items so we can show per-artist note fields.
  // artist_accounts has no public SELECT policy, so we use the get_store_names
  // RPC (SECURITY DEFINER) which returns only store_name for given user_ids.
  useEffect(() => {
    if (items.length === 0) return;
    setIsLoadingGroups(true);
    const itemIds = items.map((i) => i.id);
    (async () => {
      try {
        const { data: itemData } = await supabase
          .from("items")
          .select("id, artist_id")
          .in("id", itemIds);
        if (!itemData) return;

        const artistIds = [...new Set(itemData.map((i) => i.artist_id).filter(Boolean))] as string[];
        if (artistIds.length === 0) return;

        const { data: storeData } = await supabase.rpc("get_store_names", { p_user_ids: artistIds });
        const storeMap = new Map<string, string>(
          ((storeData as { user_id: string; store_name: string }[]) ?? []).map((s) => [s.user_id, s.store_name])
        );

        setArtistGroups(
          artistIds.map((artistId) => ({
            artistId,
            storeName: storeMap.get(artistId) ?? "the artist",
          }))
        );
      } catch {
        // Notes are optional — silently fail so checkout isn't blocked
      } finally {
        setIsLoadingGroups(false);
      }
    })();
  }, [items.map((i) => i.id).join(",")]);

  // Show shipping cost as soon as the customer's address is complete —
  // debounced so we don't hammer the edge function on every keystroke.
  useEffect(() => {
    if (clientSecret) return; // Already at payment step; authoritative value is set there
    const { address, city, state, zipCode } = formData;
    if (!address || !city || !state || !zipCode || items.length === 0) {
      setPreviewShipping(null);
      return;
    }
    setIsCalculatingPreview(true);
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase.functions.invoke("calculate-shipping", {
          body: {
            items,
            shippingInfo: {
              name: formData.fullName || "Customer",
              email: formData.email || "preview@artyssn.com",
              address,
              city,
              state,
              zipCode,
            },
          },
        });
        if (!error && data && typeof data.shippingCents === "number") {
          setPreviewShipping(data.shippingCents);
          previewAddressRef.current = { address, city, state, zipCode };
        }
      } catch {
        // Silent fail — customer sees real shipping after clicking Proceed
      } finally {
        setIsCalculatingPreview(false);
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [formData.address, formData.city, formData.state, formData.zipCode, clientSecret]);

  // Countdown timer — ticks every second once a reservation is active
  useEffect(() => {
    if (!clientSecret) return;
    const id = setInterval(() => {
      if (!reservationExpiresAt.current) return;
      const left = Math.max(0, Math.floor((reservationExpiresAt.current.getTime() - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        clearInterval(id);
        toast({
          title: "Reservation expired",
          description: "Your items have been released. Please start checkout again.",
          variant: "destructive",
        });
        navigate("/cart");
      }
    }, 1000);
    return () => clearInterval(id);
  }, [clientSecret]);

  // Release reservation if user navigates away without completing payment
  useEffect(() => {
    return () => {
      if (!paymentCompleted.current && user) {
        supabase.from("cart_reservations").delete().eq("user_id", user.id).then(() => {});
      }
    };
  }, [user?.id]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    if (value) setFieldErrors((prev) => { const next = new Set(prev); next.delete(name); return next; });
  };

  const createPaymentIntent = async () => {
    if (items.length === 0) {
      toast({ title: "Cart is empty", description: "Please add items to your cart before proceeding to checkout", variant: "destructive" });
      return;
    }
    const missing = new Set(
      (["fullName", "email", "address", "city", "state", "zipCode"] as const)
        .filter((f) => !formData[f])
    );
    if (missing.size > 0) {
      setFieldErrors(missing);
      toast({ title: "Missing information", description: "Please fill in the highlighted fields", variant: "destructive" });
      return;
    }
    if (!user) {
      toast({ title: "Sign in required", description: "Please sign in to complete your purchase", variant: "destructive" });
      navigate("/auth");
      return;
    }

    setIsProcessing(true);

    try {
      // Step 1 — reserve items atomically before creating the payment intent.
      // This prevents two customers from buying the last item simultaneously.
      const { data: reserveData, error: reserveError } = await supabase.rpc("reserve_cart_items", {
        p_user_id: user.id,
        p_items: items.map((i) => ({ item_id: i.id, quantity: i.quantity })),
      });

      if (reserveError) throw new Error(reserveError.message);

      if (!reserveData?.success) {
        const issues: StockIssue[] = (reserveData?.errors ?? []).map((e: any) => ({
          itemId: e.item_id,
          title: e.title ?? "Unknown item",
          available: e.available ?? 0,
        }));
        setStockIssues(issues);
        return;
      }

      reservationExpiresAt.current = new Date(reserveData.expires_at);
      setSecondsLeft(RESERVATION_SECONDS);

      // Step 2 — calculate shipping.
      // If the preview already ran for this exact address, reuse it — no
      // second EasyPost round-trip needed.
      const shippingInfo = {
        name: formData.fullName,
        email: formData.email,
        address: formData.address,
        city: formData.city,
        state: formData.state,
        zipCode: formData.zipCode,
      };

      let calculatedShipping: number | null = null;
      const p = previewAddressRef.current;
      const previewStillValid =
        previewShipping !== null &&
        p !== null &&
        p.address === formData.address &&
        p.city === formData.city &&
        p.state === formData.state &&
        p.zipCode === formData.zipCode;

      if (previewStillValid) {
        calculatedShipping = previewShipping;
        setShippingCents(previewShipping);
      } else {
        const { data: shippingData, error: shippingError } = await supabase.functions.invoke("calculate-shipping", {
          body: { items, shippingInfo },
        });
        if (!shippingError && shippingData && typeof shippingData.shippingCents === "number") {
          calculatedShipping = shippingData.shippingCents;
          setShippingCents(calculatedShipping);
        }
      }

      // Step 3 — create payment intent (process-payment also verifies reservation + decrements stock)
      const filteredNotes = Object.fromEntries(
        Object.entries(artistNotes).filter(([, v]) => v.trim().length > 0)
      );
      const { data, error } = await supabase.functions.invoke("process-payment", {
        body: {
          items,
          shippingInfo,
          ...(Object.keys(filteredNotes).length > 0 ? { artistNotes: filteredNotes } : {}),
          ...(calculatedShipping !== null ? { shippingCents: calculatedShipping } : {}),
        },
      });
      if (error) {
        const body = await (error as any).context?.json?.().catch(() => null);
        throw new Error(body?.error || error.message);
      }
      if (data?.error) throw new Error(data.error);

      setClientSecret(data.clientSecret);
      setOrderId(data.orderId);
    } catch (error) {
      console.error("Checkout error (raw):", error);
      toast({
        title: "Error creating payment",
        description: getErrorMessage(error, "Please try again later."),
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const countdownColor = secondsLeft > 300 ? "text-green-600" : secondsLeft > 120 ? "text-amber-600" : "text-red-600";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow py-12 bg-gray-50">
        <div className="container-custom">
          <Button variant="ghost" className="mb-6 flex items-center gap-2" onClick={() => navigate(-1)}>
            <ChevronLeft size={16} /> Back to Cart
          </Button>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Checkout Form */}
            <div className="lg:col-span-2">
              <div className="bg-white p-6 rounded-lg shadow-sm">
                <h1 className="text-2xl font-bold text-craft-navy mb-6">Checkout</h1>

                {!clientSecret ? (
                  <div>
                    {stockIssues.length > 0 && (
                      <div className="mb-6 bg-amber-50 border border-amber-200 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <AlertTriangle size={15} className="text-amber-600 flex-shrink-0" />
                          <p className="text-sm font-semibold text-amber-800">
                            {stockIssues.length === 1 ? "An item in your cart is" : "Some items in your cart are"} no longer available
                          </p>
                        </div>
                        <div className="space-y-2">
                          {stockIssues.map((issue) => (
                            <div key={issue.itemId} className="flex items-center justify-between gap-4 bg-white rounded-lg px-3 py-2.5 border border-amber-100">
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">{issue.title}</p>
                                <p className="text-xs text-amber-700 mt-0.5">
                                  {issue.available === 0 ? "No longer available" : `Only ${issue.available} left in stock`}
                                </p>
                              </div>
                              <div className="flex items-center gap-3 flex-shrink-0 text-xs">
                                {issue.available > 0 && (
                                  <button
                                    onClick={() => handleResolveIssue(issue.itemId, issue.available)}
                                    className="text-amber-700 underline hover:text-amber-900"
                                  >
                                    Update to {issue.available}
                                  </button>
                                )}
                                <button
                                  onClick={() => handleResolveIssue(issue.itemId)}
                                  className="text-red-600 underline hover:text-red-800"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mb-6">
                      <h2 className="text-lg font-semibold mb-4 text-craft-navy">Contact Information</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="fullName" className={fieldErrors.has("fullName") ? "text-red-600" : ""}>Full Name</Label>
                          <Input id="fullName" name="fullName" value={formData.fullName} onChange={handleInputChange} required className={fieldErrors.has("fullName") ? "border-red-500 focus-visible:ring-red-500" : ""} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="email" className={fieldErrors.has("email") ? "text-red-600" : ""}>Email</Label>
                          <Input id="email" name="email" type="email" value={formData.email} onChange={handleInputChange} required className={fieldErrors.has("email") ? "border-red-500 focus-visible:ring-red-500" : ""} />
                          <p className="text-xs text-gray-500">Order confirmations and shipping updates will be sent here.</p>
                        </div>
                      </div>
                    </div>

                    <div className="mb-6">
                      <h2 className="text-lg font-semibold mb-4 text-craft-navy">Shipping Address</h2>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="address" className={fieldErrors.has("address") ? "text-red-600" : ""}>Address</Label>
                          <Input id="address" name="address" value={formData.address} onChange={handleInputChange} required className={fieldErrors.has("address") ? "border-red-500 focus-visible:ring-red-500" : ""} />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="city" className={fieldErrors.has("city") ? "text-red-600" : ""}>City</Label>
                            <Input id="city" name="city" value={formData.city} onChange={handleInputChange} required className={fieldErrors.has("city") ? "border-red-500 focus-visible:ring-red-500" : ""} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="state" className={fieldErrors.has("state") ? "text-red-600" : ""}>State</Label>
                            <Select value={formData.state} onValueChange={(val) => {
                              setFormData(prev => ({ ...prev, state: val }));
                              setFieldErrors((prev) => { const next = new Set(prev); next.delete("state"); return next; });
                            }}>
                              <SelectTrigger id="state" className={fieldErrors.has("state") ? "border-red-500 ring-red-500" : ""}>
                                <SelectValue placeholder="Select state" />
                              </SelectTrigger>
                              <SelectContent>
                                {US_STATES.map(([code, name]) => (
                                  <SelectItem key={code} value={code}>{name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="zipCode" className={fieldErrors.has("zipCode") ? "text-red-600" : ""}>ZIP Code</Label>
                            <Input id="zipCode" name="zipCode" value={formData.zipCode} onChange={handleInputChange} required className={fieldErrors.has("zipCode") ? "border-red-500 focus-visible:ring-red-500" : ""} />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mb-6">
                      <h2 className="text-lg font-semibold mb-4 text-craft-navy">Order Notes</h2>
                      {isLoadingGroups ? (
                        <div className="h-20 bg-gray-100 rounded-lg animate-pulse" />
                      ) : (
                        <div className="space-y-4">
                          {artistGroups.map(({ artistId, storeName }) => (
                            <div key={artistId} className="space-y-2">
                              <Label htmlFor={`note-${artistId}`}>
                                Note to {storeName}{" "}
                                <span className="text-gray-400 font-normal">(optional)</span>
                              </Label>
                              <Textarea
                                id={`note-${artistId}`}
                                value={artistNotes[artistId] ?? ""}
                                onChange={(e) =>
                                  setArtistNotes((prev) => ({ ...prev, [artistId]: e.target.value }))
                                }
                                placeholder="Special requests, personalization details, or questions..."
                                className="min-h-20"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <Button
                      onClick={createPaymentIntent}
                      className="w-full bg-craft-slateblue hover:bg-craft-slateblue/90 mt-4 text-white"
                      disabled={isProcessing || items.length === 0 || stockIssues.length > 0}
                    >
                      {isProcessing ? "Reserving items..." : "Proceed to Payment"}
                    </Button>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-lg font-semibold text-craft-navy">Payment Information</h2>
                      {secondsLeft > 0 && (
                        <div className={`flex items-center gap-1.5 text-sm font-medium ${countdownColor}`}>
                          <Clock size={14} />
                          <span>Items reserved · {formatCountdown(secondsLeft)}</span>
                        </div>
                      )}
                    </div>
                    <Elements stripe={stripePromise} options={{ clientSecret }}>
                      <PaymentForm
                        clientSecret={clientSecret}
                        orderId={orderId}
                        onSuccess={() => { paymentCompleted.current = true; }}
                      />
                    </Elements>
                  </div>
                )}
              </div>
            </div>

            {/* Order Summary */}
            <div>
              <div className="bg-white p-6 rounded-lg shadow-sm sticky top-6">
                <h2 className="text-lg font-semibold mb-4 text-craft-navy">Order Summary</h2>

                {items.length === 0 ? (
                  <p className="text-gray-500 py-4">Your cart is empty</p>
                ) : (
                  <>
                    <div className="divide-y">
                      {items.map((item) => (
                        <div key={item.id} className="py-3 flex items-center gap-3">
                          <div className="w-16 h-16 bg-gray-100 rounded overflow-hidden flex-shrink-0">
                            <img src={item.image} alt={item.name} loading="lazy" className="w-full h-full object-cover" />
                          </div>
                          <div className="flex-1">
                            <h4 className="font-medium text-sm">{item.name}</h4>
                            <div className="text-gray-500 text-sm mt-1">Qty: {item.quantity} &times; ${item.price.toFixed(2)}</div>
                          </div>
                          <div className="font-medium">${(item.price * item.quantity).toFixed(2)}</div>
                        </div>
                      ))}
                    </div>

                    <div className="border-t border-gray-200 mt-4 pt-4 space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Subtotal:</span>
                        <span>${calculateTotal().toFixed(2)}</span>
                      </div>
                      {(() => {
                        // At the payment step, shippingCents is authoritative.
                        // Before that, show the live preview as soon as the address is complete.
                        const displayShipping = clientSecret ? shippingCents : previewShipping;
                        const addressComplete = !!(formData.address && formData.city && formData.state && formData.zipCode);
                        const isSpinning = !clientSecret && isCalculatingPreview;

                        let shippingLabel: React.ReactNode;
                        let shippingClass = "";
                        if (isSpinning) {
                          shippingLabel = "Calculating...";
                          shippingClass = "text-gray-500 italic";
                        } else if (displayShipping !== null) {
                          shippingLabel = displayShipping === 0 ? "Free" : `$${(displayShipping / 100).toFixed(2)}`;
                          shippingClass = displayShipping === 0 ? "text-green-600 font-medium" : "";
                        } else if (!clientSecret && !addressComplete) {
                          shippingLabel = "Enter your address";
                          shippingClass = "text-gray-400 italic text-xs";
                        } else {
                          shippingLabel = "Calculated at checkout";
                          shippingClass = "text-gray-500 italic";
                        }

                        return (
                          <>
                            <div className="flex justify-between text-sm">
                              <span>Shipping:</span>
                              <span className={shippingClass}>{shippingLabel}</span>
                            </div>
                            <div className="flex justify-between font-semibold text-craft-navy pt-2 text-lg">
                              <span>Total:</span>
                              <span>
                                {displayShipping !== null
                                  ? `$${(calculateTotal() + displayShipping / 100).toFixed(2)}`
                                  : `$${calculateTotal().toFixed(2)}+`}
                              </span>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default CheckoutPage;

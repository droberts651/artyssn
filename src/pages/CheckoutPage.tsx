
import { useState, useEffect, useRef } from "react";
import * as Sentry from "@sentry/react";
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
import { useRefreshCartPrices } from "@/hooks/useRefreshCartPrices";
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

// ── Shipping tier types (mirrors the shape returned by calculate-shipping) ────

type TierName = "standard" | "faster" | "express";

type ShippingTier = {
  tier: TierName;
  carrier: string;
  service: string;
  rate_id: string;
  shipment_id: string;
  cents: number;
  delivery_days: number | null;
};

type ShippingGroup = {
  artistId: string;
  tiers: ShippingTier[];
};

// Sum the selected tier's cost across all groups.
// Groups with no tiers (all-free-shipping group) contribute 0.
function computeSelectedCents(
  groups: ShippingGroup[],
  sels: Record<string, TierName>,
): number {
  return groups.reduce((sum, g) => {
    if (g.tiers.length === 0) return sum;
    const tierName = sels[g.artistId] ?? "standard";
    const tier = g.tiers.find((t) => t.tier === tierName) ?? g.tiers[0];
    return sum + (tier?.cents ?? 0);
  }, 0);
}

// ── PaymentForm ───────────────────────────────────────────────────────────────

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
  // useElements() returns non-null as soon as the Elements provider initializes,
  // which is earlier than the child PaymentElement finishing its own mount — on a
  // slow connection stripe.confirmPayment() can fire in that gap and throw
  // "elements should have a mounted Payment Element". onReady is the real signal.
  const [isPaymentElementReady, setIsPaymentElementReady] = useState(false);
  const navigate = useNavigate();
  const { clearCart } = useCartStore();
  const { addLock, removeLock } = useUpdateGuardStore();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!stripe || !elements || !isPaymentElementReady) return;
    setIsProcessing(true);
    addLock();

    // Breadcrumbs + explicit try/catch around confirmPayment — a prior incident (silent
    // hang after a successful charge: no toast, no redirect, no thrown error) left no
    // trace of where the flow actually stopped. This turns the next occurrence into a
    // traceable Sentry event instead of silence.
    Sentry.addBreadcrumb({ category: "checkout", message: "confirmPayment: calling", level: "info" });

    try {
      const { error } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: window.location.origin + "/order-confirmation?order_id=" + orderId,
        },
        redirect: "if_required",
      });

      Sentry.addBreadcrumb({
        category: "checkout",
        message: error ? "confirmPayment: resolved with error" : "confirmPayment: resolved without error",
        level: "info",
      });

      if (error) {
        toast({ title: "Payment failed", description: getErrorMessage(error, "An unexpected error occurred. Please try again."), variant: "destructive" });
        setIsProcessing(false);
        removeLock();
        return;
      }

      onSuccess();
      clearCart();
      removeLock();
      toast({ title: "Order placed successfully!", description: "Thank you for shopping with Artyssn" });
      Sentry.addBreadcrumb({ category: "checkout", message: "navigating to order-confirmation", level: "info" });
      navigate("/order-confirmation?order_id=" + orderId);
    } catch (err) {
      Sentry.captureException(err, { tags: { area: "checkout-confirm-payment" } });
      toast({ title: "Payment failed", description: getErrorMessage(err, "An unexpected error occurred. Please try again."), variant: "destructive" });
      setIsProcessing(false);
      removeLock();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PaymentElement onReady={() => setIsPaymentElementReady(true)} />
      <Button
        type="submit"
        className="w-full bg-craft-slateblue hover:bg-craft-slateblue/90 mt-4 text-white"
        disabled={isProcessing || !stripe || !elements || !isPaymentElementReady}
      >
        {isProcessing ? "Processing..." : <><CreditCard className="mr-2" size={16} /> Complete Order</>}
      </Button>
    </form>
  );
};

// ── CheckoutPage ──────────────────────────────────────────────────────────────

const CheckoutPage = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { items, removeItem, updateQuantity, clearCart, calculateTotal, dealSavings } = useCartStore();
  useRefreshCartPrices();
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

  // Shipping tier state — populated from calculate-shipping's shippingGroups field.
  // selectedTiers defaults each artistId to "standard" when groups first arrive.
  const [shippingGroups, setShippingGroups] = useState<ShippingGroup[] | null>(null);
  const [selectedTiers, setSelectedTiers] = useState<Record<string, TierName>>({});
  // Tracks which artistIds the customer has explicitly clicked a shipping option for.
  // selectedTiers defaults every group to "standard" as soon as rates load, so it can't
  // be used on its own to tell whether the customer actually made a choice.
  const [touchedShippingGroups, setTouchedShippingGroups] = useState<Set<string>>(new Set());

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

  // reserve_cart_items is a jsonb-returning RPC (see reserve_cart_items in
  // 20260628000002_fix_reserve_cart_items_ambiguity.sql) — Supabase types it
  // as the generic Json union, so its actual shape has to be asserted here.
  type ReserveCartItemsResult = {
    success: boolean;
    errors?: Array<{ item_id: string; title?: string; available?: number }>;
    expires_at?: string;
  };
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
      setShippingGroups(null); // groups are address-specific; clear on incomplete address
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
          // Seed group state from preview response.
          // Preserve existing tier selections when groups share the same artistId
          // (e.g. user changed ZIP but the artist is the same).
          if (data.shippingGroups && Array.isArray(data.shippingGroups)) {
            const groups = data.shippingGroups as ShippingGroup[];
            setShippingGroups(groups);
            setSelectedTiers((prev) => {
              const next: Record<string, TierName> = {};
              for (const g of groups) {
                next[g.artistId] = prev[g.artistId] ?? "standard";
              }
              return next;
            });
            // Preview shipping = sum of default (standard) tiers, same as API's shippingCents
            setPreviewShipping(computeSelectedCents(groups, {})); // {} → all default to standard
          } else {
            setPreviewShipping(data.shippingCents);
          }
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
      const { data: reserveData, error: reserveError } = await supabase.rpc("reserve_cart_items", {
        p_items: items.map((i) => ({ item_id: i.id, quantity: i.quantity })),
      }) as { data: ReserveCartItemsResult | null; error: { message: string } | null };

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

      // reserve_cart_items always sets expires_at when success=true (checked
      // above) — the fallback below only guards against that contract ever
      // slipping, not a real expected case.
      reservationExpiresAt.current = new Date(reserveData.expires_at ?? Date.now() + RESERVATION_SECONDS * 1000);
      setSecondsLeft(RESERVATION_SECONDS);

      // Step 2 — calculate shipping.
      // Track the groups and tier selections in local vars so we can use them
      // synchronously for the process-payment call in Step 3 (state updates are
      // async; local vars reflect the values we'll actually send).
      let groupsForPayment: ShippingGroup[] | null = shippingGroups;
      let tiersForPayment: Record<string, TierName> = selectedTiers;
      let calculatedShipping: number | null = null;

      const shippingInfo = {
        name: formData.fullName,
        email: formData.email,
        address: formData.address,
        city: formData.city,
        state: formData.state,
        zipCode: formData.zipCode,
      };

      const p = previewAddressRef.current;
      const previewStillValid =
        previewShipping !== null &&
        shippingGroups !== null &&
        p !== null &&
        p.address === formData.address &&
        p.city === formData.city &&
        p.state === formData.state &&
        p.zipCode === formData.zipCode;

      if (previewStillValid && groupsForPayment) {
        // Reuse the preview response — no extra EasyPost round-trip.
        calculatedShipping = computeSelectedCents(groupsForPayment, tiersForPayment);
        setShippingCents(calculatedShipping);
      } else {
        const { data: shippingData, error: shippingError } = await supabase.functions.invoke("calculate-shipping", {
          body: { items, shippingInfo },
        });
        if (!shippingError && shippingData) {
          if (shippingData.shippingGroups && Array.isArray(shippingData.shippingGroups)) {
            groupsForPayment = shippingData.shippingGroups as ShippingGroup[];
            // Preserve any selections the user already made; default new groups to "standard"
            const freshDefaults: Record<string, TierName> = {};
            for (const g of groupsForPayment) {
              freshDefaults[g.artistId] = tiersForPayment[g.artistId] ?? "standard";
            }
            tiersForPayment = freshDefaults;
            setShippingGroups(groupsForPayment);
            setSelectedTiers(tiersForPayment);
            calculatedShipping = computeSelectedCents(groupsForPayment, tiersForPayment);
          } else if (typeof shippingData.shippingCents === "number") {
            calculatedShipping = shippingData.shippingCents;
          }
          if (calculatedShipping !== null) setShippingCents(calculatedShipping);
        }
      }

      // Step 3 — create payment intent.
      // Build the selectedTiers array from the local snapshots, not React state,
      // so they're guaranteed consistent with calculatedShipping above.
      const selectedTiersPayload = groupsForPayment?.reduce<Array<{
        artistId: string; tier: TierName;
        carrier: string; service: string; rate_id: string;
        shipment_id: string; cents: number; delivery_days: number | null;
      }>>((acc, group) => {
        if (group.tiers.length === 0) return acc; // free-shipping group
        const tierName = tiersForPayment[group.artistId] ?? "standard";
        const tier = group.tiers.find((t) => t.tier === tierName) ?? group.tiers[0];
        if (tier) {
          acc.push({
            artistId: group.artistId,
            tier: tier.tier,
            carrier: tier.carrier,
            service: tier.service,
            rate_id: tier.rate_id,
            shipment_id: tier.shipment_id,
            cents: tier.cents,
            delivery_days: tier.delivery_days,
          });
        }
        return acc;
      }, []);

      const filteredNotes = Object.fromEntries(
        Object.entries(artistNotes).filter(([, v]) => v.trim().length > 0)
      );
      const { data, error } = await supabase.functions.invoke("process-payment", {
        body: {
          items,
          subtotalCents: Math.round(calculateTotal() * 100),
          shippingInfo,
          ...(Object.keys(filteredNotes).length > 0 ? { artistNotes: filteredNotes } : {}),
          ...(calculatedShipping !== null ? { shippingCents: calculatedShipping } : {}),
          ...(selectedTiersPayload && selectedTiersPayload.length > 0 ? { selectedTiers: selectedTiersPayload } : {}),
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
      void useCartStore.getState().refreshPrices();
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

  // Live shipping total: sum of whichever tier is selected per group.
  // Falls back to the flat previewShipping value if groups haven't loaded yet.
  const liveShippingCents = shippingGroups !== null
    ? computeSelectedCents(shippingGroups, selectedTiers)
    : null;

  // Groups that have more than one tier (otherwise nothing to choose from)
  const choosableGroups = shippingGroups?.filter((g) => g.tiers.length > 1) ?? [];
  // Only show a store-name label if there are multiple non-free groups
  const multipleGroups = (shippingGroups?.filter((g) => g.tiers.length > 0) ?? []).length > 1;
  // Block checkout until the customer has explicitly picked a shipping speed
  // for every group that actually has a choice to make.
  const shippingSelectionPending = choosableGroups.some((g) => !touchedShippingGroups.has(g.artistId));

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

                    {/* Shipping Speed — visible once EasyPost returns multiple tiers */}
                    {choosableGroups.length > 0 && (
                      <div className="mb-6">
                        <h2 className="text-lg font-semibold mb-4 text-craft-navy">Shipping Speed</h2>
                        <div className="space-y-4">
                          {choosableGroups.map((group) => (
                            <div key={group.artistId}>
                              {multipleGroups && (
                                <p className="text-sm font-medium text-gray-600 mb-2">
                                  {artistGroups.find((ag) => ag.artistId === group.artistId)?.storeName ?? "Items"}
                                </p>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {group.tiers.map((tier) => {
                                  const isSelected = (selectedTiers[group.artistId] ?? "standard") === tier.tier;
                                  const tierLabel =
                                    tier.tier === "standard" ? "Standard"
                                    : tier.tier === "faster" ? "Faster"
                                    : "Express";
                                  const serviceLabel =
                                    tier.carrier !== "fallback"
                                      ? `${tier.carrier} · ${tier.service}`
                                      : "Standard shipping";
                                  return (
                                    <button
                                      key={tier.tier}
                                      type="button"
                                      onClick={() => {
                                        setSelectedTiers((prev) => ({
                                          ...prev,
                                          [group.artistId]: tier.tier,
                                        }));
                                        setTouchedShippingGroups((prev) => new Set(prev).add(group.artistId));
                                      }}
                                      className={`flex flex-col items-start p-3 rounded-lg border-2 text-left transition-colors ${
                                        isSelected
                                          ? "border-craft-slateblue bg-craft-slateblue/5"
                                          : "border-gray-200 hover:border-gray-300 bg-white"
                                      }`}
                                    >
                                      <span className="text-sm font-semibold text-gray-800">{tierLabel}</span>
                                      <span className="text-xs text-gray-500 mt-0.5 leading-snug">{serviceLabel}</span>
                                      {tier.delivery_days !== null && (
                                        <span className="text-xs text-gray-400">
                                          ~{tier.delivery_days === 1 ? "1 day" : `${tier.delivery_days} days`}
                                        </span>
                                      )}
                                      <span className="text-sm font-medium text-gray-800 mt-1.5">
                                        {tier.cents === 0 ? "Free" : `$${(tier.cents / 100).toFixed(2)}`}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {shippingSelectionPending && (
                      <p className="text-sm text-amber-600 mb-2">
                        Please select a shipping speed above before proceeding.
                      </p>
                    )}
                    <Button
                      onClick={createPaymentIntent}
                      className="w-full bg-craft-slateblue hover:bg-craft-slateblue/90 mt-4 text-white"
                      disabled={isProcessing || items.length === 0 || stockIssues.length > 0 || shippingSelectionPending}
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
                      {dealSavings() > 0 && (
                        <div className="flex justify-between text-sm text-red-600">
                          <span>Buy one, get one savings:</span>
                          <span>−${dealSavings().toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm">
                        <span>Subtotal:</span>
                        <span>${calculateTotal().toFixed(2)}</span>
                      </div>
                      {(() => {
                        // At the payment step, shippingCents is authoritative (already charged).
                        // Before that, prefer the live tier-computed value; fall back to the
                        // flat previewShipping when groups haven't loaded yet.
                        const displayShipping = clientSecret
                          ? shippingCents
                          : liveShippingCents !== null ? liveShippingCents : previewShipping;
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

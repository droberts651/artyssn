import { useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import LoadingSpinner from "@/components/LoadingSpinner";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { formatDate } from "@/lib/dateUtils";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { compressImage } from "@/lib/imageUtils";
import {
  Package, Truck, CheckCircle, Clock, AlertCircle, RotateCcw, ShieldCheck, LayoutList, Download, MessageSquare, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useArtistOrders, Order, OrderItem, PENDING_STATUSES, READY_STATUSES } from "@/hooks/useArtistOrders";
import { useShippingWorkflow } from "@/hooks/useShippingWorkflow";
import ShippingWorkflow from "@/components/orders/ShippingWorkflow";
import ConditionReportForm, { CONDITION_OPTIONS } from "@/components/orders/ConditionReportForm";
import SelfAttestationModal from "@/components/orders/SelfAttestationModal";

const STATUS_CONFIG: Record<string, { label: string; icon: LucideIcon; badge: string }> = {
  pending:          { label: "Pending",          icon: Clock,        badge: "bg-transparent text-amber-700 border-amber-400" },
  paid:             { label: "Ready to Ship",    icon: Package,      badge: "bg-white text-blue-700 border-blue-500" },
  processing:       { label: "Ready to Ship",    icon: Package,      badge: "bg-white text-blue-700 border-blue-500" },
  shipped:          { label: "Shipped",          icon: Truck,        badge: "bg-white text-green-700 border-green-500" },
  completed:        { label: "Completed",        icon: CheckCircle,  badge: "bg-white text-purple-700 border-purple-500" },
  delivered:        { label: "Delivered",        icon: CheckCircle,  badge: "bg-white text-purple-700 border-purple-500" },
  cancelled:        { label: "Cancelled",        icon: AlertCircle,  badge: "bg-transparent text-red-700 border-red-500" },
  return_requested: { label: "Return Requested", icon: RotateCcw,    badge: "bg-[#EEF5F8] text-[#1A4A5C] border-[#C2E0EA]" },
};

const formatAddress = (address: unknown): string => {
  if (!address) return "No address provided";
  try {
    const a = typeof address === "string" ? JSON.parse(address) : address;
    return [a.name, a.address, `${a.city}, ${a.state} ${a.zipCode}`].filter(Boolean).join(" · ");
  } catch {
    return "Address unavailable";
  }
};

const formatCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const computeParcelFromItems = (items: OrderItem[]) => {
  const active = items.filter((i) => !i.cancelled_at);
  if (active.length === 0) return {};
  const totalWeight = active.reduce((sum, i) => sum + (i.items?.weight_oz ?? 16) * i.quantity, 0);
  const maxLength = Math.max(...active.map((i) => i.items?.length_in ?? 12));
  const maxWidth = Math.max(...active.map((i) => i.items?.width_in ?? 9));
  const maxHeight = Math.max(...active.map((i) => i.items?.height_in ?? 4));
  return {
    weight: String(totalWeight),
    length: String(maxLength),
    width: String(maxWidth),
    height: String(maxHeight),
  };
};

const FILTER_COLORS: Record<string, { base: string; active: string }> = {
  all:       { base: "bg-white text-[#4A90A4] border-[#4A90A4] hover:bg-[#EEF5F8]",         active: "ring-2 ring-offset-1 ring-[#4A90A4] bg-[#EEF5F8]" },
  pending:   { base: "bg-white text-amber-700 border-amber-400 hover:bg-amber-50",            active: "ring-2 ring-offset-1 ring-amber-400 bg-amber-50" },
  ready:     { base: "bg-white text-blue-700 border-blue-500 hover:bg-blue-50",               active: "ring-2 ring-offset-1 ring-blue-500 bg-blue-50" },
  shipped:   { base: "bg-white text-green-700 border-green-500 hover:bg-green-50",            active: "ring-2 ring-offset-1 ring-green-500 bg-green-50" },
  completed: { base: "bg-white text-purple-700 border-purple-500 hover:bg-purple-50",         active: "ring-2 ring-offset-1 ring-purple-500 bg-purple-50" },
  returns:   { base: "bg-[#EEF5F8] text-[#1A4A5C] border-[#4A90A4] hover:bg-[#D8ECF2]",    active: "ring-2 ring-offset-1 ring-[#4A90A4]" },
  cancelled: { base: "bg-white text-red-700 border-red-400 hover:bg-red-50",                active: "ring-2 ring-offset-1 ring-red-400 bg-red-50" },
};

const FILTER_ICONS: Record<string, LucideIcon> = {
  all:       LayoutList,
  pending:   Clock,
  ready:     Package,
  shipped:   Truck,
  completed: CheckCircle,
  returns:   RotateCcw,
  cancelled: AlertCircle,
};

const ArtistOrders = () => {
  const { user } = useAuthStore();
  const { orders, isLoading, filteredOrders, counts, statusFilter, setStatusFilter, fetchOrders, handleSelfAttest, isUpdating } = useArtistOrders(user?.id);
  const shipping = useShippingWorkflow(user?.id, fetchOrders);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [conditionReportOrderId, setConditionReportOrderId] = useState<string | null>(null);
  const [selfAttestOrderId, setSelfAttestOrderId] = useState<string | null>(null);
  const [conditionChoice, setConditionChoice] = useState("good");
  const [conditionPhotoFile, setConditionPhotoFile] = useState<File | null>(null);
  const [isSubmittingConditionReport, setIsSubmittingConditionReport] = useState(false);

  const handleSubmitConditionReport = async (order: Order) => {
    const rr = order.return_request;
    if (!rr) return;
    setIsSubmittingConditionReport(true);
    try {
      let photoUrl: string | null = null;
      if (conditionPhotoFile) {
        const compressedPhoto = await compressImage(conditionPhotoFile);
        const ext = compressedPhoto.name.split(".").pop() ?? "jpg";
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("return-photos")
          .upload(`artist/${rr.id}.${ext}`, compressedPhoto, { upsert: true });
        if (!uploadError) {
          const { data: { publicUrl } } = supabase.storage.from("return-photos").getPublicUrl(uploadData.path);
          photoUrl = publicUrl;
        }
      }

      const isDisputed = conditionChoice !== "good";
      const { error } = await supabase
        .from("return_requests")
        .update({
          artist_condition: conditionChoice,
          artist_condition_photo_url: photoUrl,
          artist_reported_at: new Date().toISOString(),
          dispute_flagged: isDisputed,
          status: isDisputed ? "disputed" : "received",
        })
        .eq("id", rr.id);

      if (error) throw error;

      toast({
        title: isDisputed ? "Dispute filed" : "Condition report saved",
        description: isDisputed
          ? "We've been notified and will review this return."
          : "Thank you for confirming receipt.",
      });

      setConditionReportOrderId(null);
      setConditionPhotoFile(null);
      fetchOrders();
    } catch (err) {
      toast({ title: "Failed to submit report", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsSubmittingConditionReport(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-4xl">

          <div className="mb-8">
            <h1 className="text-3xl font-bold text-[#4A90A4]">Orders</h1>
            <p className="text-gray-700 mt-1">Manage and fulfill orders for your items</p>
          </div>

          <div className="flex gap-2 flex-wrap mb-6">
            {(["all", "pending", "ready", "shipped", "completed", "returns", "cancelled"] as const).map((status) => {
              const FilterIcon = FILTER_ICONS[status];
              return (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium transition-colors border ${FILTER_COLORS[status].base} ${
                    statusFilter === status ? FILTER_COLORS[status].active : ""
                  }`}
                >
                  <FilterIcon size={14} />
                  {status === "all" ? "All"
                    : status === "returns" ? "Returns"
                    : status === "ready" ? "Ready to Ship"
                    : STATUS_CONFIG[status]?.label}
                  {counts[status] > 0 && (
                    <span className="text-xs opacity-75">
                      ({counts[status]})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {isLoading ? (
            <div className="flex justify-center items-center py-24"><LoadingSpinner /></div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm p-12 text-center">
              <Package size={48} className="mx-auto text-gray-300 mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                {orders.length === 0 ? "No orders yet" : "No orders in this category"}
              </h3>
              <p className="text-gray-500 max-w-md mx-auto">
                {orders.length === 0
                  ? "When customers purchase your items, orders will appear here."
                  : "Try selecting a different status filter above."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const statusConfig = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                const StatusIcon = statusConfig.icon;
                const isExpanded = expandedId === order.id;
                const isShipping = shipping.shippingOrderId === order.id;
                const activeItems = order.order_items.filter((i) => !i.cancelled_at);
                const allItemsCancelled = activeItems.length === 0;
                const artistTotal = activeItems.reduce((sum, item) => sum + item.item_price * item.quantity, 0);
                const showConditionForm = conditionReportOrderId === order.id;

                return (
                  <div key={order.id} className="bg-white rounded-lg shadow-sm overflow-hidden">
                    {/* Order header */}
                    <div
                      className="p-5 flex items-start justify-between cursor-pointer hover:bg-gray-50 transition-colors"
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap mb-4">
                          <span className={`inline-flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-full border ${statusConfig.badge}`}>
                            <StatusIcon size={16} />
                            {statusConfig.label}
                          </span>
                          {order.return_request?.dispute_flagged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-transparent text-red-700 border border-red-500">
                              <AlertCircle size={11} /> Disputed
                            </span>
                          )}
                          {order.return_request?.carrier_claim_needed && !order.return_request.dispute_flagged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-transparent text-amber-700 border border-amber-400">
                              <AlertCircle size={11} /> Carrier claim
                            </span>
                          )}
                          {order.payout_eligible_at && order.status !== "cancelled" && (() => {
                            if (order.payout_status === "paid") {
                              return (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-transparent text-teal-700 border border-teal-500">
                                  <CheckCircle size={11} /> Paid out
                                </span>
                              );
                            }
                            const isReady = new Date(order.payout_eligible_at) <= new Date();
                            if (isReady) {
                              return (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-transparent text-green-700 border border-green-500">
                                  <CheckCircle size={11} /> Payout ready
                                </span>
                              );
                            }
                            return (
                              <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full bg-transparent text-amber-700 border border-amber-400">
                                <Clock size={11} /> Payout eligible {formatDate(order.payout_eligible_at)} — held for buyer protection
                              </span>
                            );
                          })()}
                          <span className="text-sm text-gray-600 font-mono">#{order.id.slice(0, 8).toUpperCase()}</span>
                          <span className="text-sm text-gray-600">{formatDate(order.created_at)}</span>
                        </div>

                        <div className="mb-4 space-y-2">
                          {order.order_items.map((item) => {
                            const title = item.item_title || item.items?.title || "Item";
                            const image = item.item_image_url || item.items?.image_url;
                            const isCancelled = !!item.cancelled_at;
                            return (
                              <div key={item.id} className={`flex items-center gap-3 ${isCancelled ? "opacity-50" : ""}`}>
                                <div className="w-16 h-16 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                                  {image ? (
                                    <img src={image} alt={title} loading="lazy" className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <Package size={24} className="text-gray-300" />
                                    </div>
                                  )}
                                </div>
                                <p className={`text-sm flex-1 truncate ${isCancelled ? "line-through text-gray-400" : "text-gray-600"}`}>{title}</p>
                                {isCancelled
                                  ? <span className="text-xs text-red-500 flex-shrink-0">Cancelled by customer</span>
                                  : <Link
                                      to={`/product/${item.product_id}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="text-xs text-[#4A90A4] hover:underline flex-shrink-0"
                                    >
                                      View listing →
                                    </Link>
                                }
                              </div>
                            );
                          })}
                        </div>

                        <p className="text-base text-gray-600 mb-2">{formatAddress(order.shipping_address)}</p>
                        {order.notes && !allItemsCancelled && (
                          <div className="flex items-start gap-1.5 mb-2">
                            <MessageSquare size={13} className="text-amber-500 flex-shrink-0 mt-0.5" />
                            <p className="text-sm text-amber-700 line-clamp-2"><span className="font-medium">Note from buyer:</span> {order.notes}</p>
                          </div>
                        )}
                        <div className="flex items-center gap-4">
                          <p className="text-base font-medium text-gray-800">
                            {activeItems.length} item{activeItems.length !== 1 ? "s" : ""}
                            {allItemsCancelled && <span className="ml-2 text-sm font-normal text-red-500">— all cancelled by customer</span>}
                          </p>
                          <p className="text-base font-semibold text-[#4A90A4]">{formatCents(artistTotal)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                        {PENDING_STATUSES.includes(order.status) && !order.tracking_number && !isExpanded && !allItemsCancelled && (
                          <Button
                            size="sm"
                            className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId(order.id);
                              shipping.openShipping(
                                order.id,
                                computeParcelFromItems(order.order_items),
                                { carrier: order.quoted_carrier, service: order.quoted_service, cents: order.quoted_cents, tier: order.quoted_tier }
                              );
                            }}
                          >
                            <Truck size={14} className="mr-1.5" /> Ship
                          </Button>
                        )}
                        {isExpanded
                          ? <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                          : <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                        }
                      </div>
                    </div>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div className="px-5 pb-5 border-t border-gray-100">

                        <div className="bg-gray-50 rounded-lg p-4 mb-5 mt-4">
                          <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-2">Ship to</p>
                          {(() => {
                            try {
                              const a = typeof order.shipping_address === "string" ? JSON.parse(order.shipping_address) : order.shipping_address;
                              return (
                                <div className="text-sm text-gray-700 space-y-0.5">
                                  <p className="font-medium">{a.name}</p>
                                  <p>{a.address}</p>
                                  <p>{a.city}, {a.state} {a.zipCode}</p>
                                  {a.email && <p className="text-gray-500">{a.email}</p>}
                                </div>
                              );
                            } catch { return <p className="text-sm text-gray-500">Address unavailable</p>; }
                          })()}
                        </div>

                        {order.tracking_number && (
                          <div className="flex items-start gap-2 mb-5 p-3 bg-blue-50 rounded-lg border border-blue-100">
                            <Truck size={16} className="text-blue-600 flex-shrink-0 mt-0.5" />
                            <div className="flex-1">
                              <p className="text-xs font-medium text-blue-700">{order.carrier || "Tracking number"}</p>
                              <p className="text-sm font-mono text-blue-800">{order.tracking_number}</p>
                              {order.label_url && (
                                <a
                                  href={order.label_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 mt-2 text-xs font-medium text-blue-700 hover:text-blue-900 underline underline-offset-2"
                                >
                                  <Download size={12} /> Download Label
                                </a>
                              )}
                            </div>
                            {order.insurance_amount_cents ? (
                              <div className="flex items-center gap-1 text-xs text-emerald-700 font-medium bg-transparent border border-emerald-500 rounded px-2 py-1 shrink-0">
                                <ShieldCheck size={11} /> Insured {formatCents(order.insurance_amount_cents)}
                              </div>
                            ) : null}
                          </div>
                        )}

                        {isShipping && !order.tracking_number && (
                          <ShippingWorkflow
                            orderId={order.id}
                            shippingStep={shipping.shippingStep}
                            setShippingStep={shipping.setShippingStep}
                            parcel={shipping.parcel}
                            setParcel={shipping.setParcel}
                            rates={shipping.rates}
                            selectedRateId={shipping.selectedRateId}
                            setSelectedRateId={shipping.setSelectedRateId}
                            isLoadingRates={shipping.isLoadingRates}
                            labelResult={shipping.labelResult}
                            isUpdating={shipping.isUpdating}
                            quotedInfo={shipping.quotedInfo}
                            onClose={shipping.resetShipping}
                            onGetRates={shipping.handleGetRates}
                            onBuyLabel={shipping.handleBuyLabel}
                          />
                        )}

                        {!allItemsCancelled && (() => {
                          const itemsTotal = activeItems.reduce((sum, item) => sum + item.item_price * item.quantity, 0);
                          const platformFee = Math.round((itemsTotal * 15) / 100);
                          const selectedRate = isShipping
                            ? shipping.rates.find((r) => r.rate_id === shipping.selectedRateId)
                            : null;
                          const labelCost = selectedRate
                            ? Math.round(Number(selectedRate.amount) * 100)
                            : (order.label_cost_cents || 0);
                          const netEarnings = itemsTotal - platformFee - labelCost;
                          return (
                            <div className="bg-gray-50 rounded-lg p-4 mb-5 text-sm space-y-1.5">
                              <p className="text-xs font-medium text-gray-600 uppercase tracking-wider mb-2">Your Earnings</p>
                              <div className="flex justify-between text-gray-600"><span>Items total</span><span>{formatCents(itemsTotal)}</span></div>
                              <div className="flex justify-between text-gray-500"><span>Platform fee (15%)</span><span>−{formatCents(platformFee)}</span></div>
                              {labelCost > 0 && (
                                <div className="flex justify-between text-gray-500">
                                  <span>Shipping label{selectedRate ? " (selected)" : ""}</span>
                                  <span>−{formatCents(labelCost)}</span>
                                </div>
                              )}
                              {labelCost === 0 && !PENDING_STATUSES.includes(order.status) && (
                                <div className="flex justify-between text-gray-600 italic"><span>Shipping label</span><span>deducted when purchased</span></div>
                              )}
                              <div className="flex justify-between font-semibold text-gray-800 border-t border-gray-200 pt-2 mt-1">
                                <span>Net payout</span>
                                <span className="text-[#4A90A4]">{formatCents(netEarnings)}</span>
                              </div>
                            </div>
                          );
                        })()}

                        {PENDING_STATUSES.includes(order.status) && !allItemsCancelled && (
                          <div className="flex items-start gap-2 mb-3 text-xs text-[#1A4A5C]">
                            <Truck size={12} className="text-[#4A90A4] flex-shrink-0 mt-0.5" />
                            <span>
                              Ship through Artyssn to confirm delivery and release your payout automatically.
                            </span>
                          </div>
                        )}
                        <div className="flex gap-2 flex-wrap">
                          {PENDING_STATUSES.includes(order.status) && !order.tracking_number && !isShipping && !allItemsCancelled && (
                            <Button
                              className="bg-[#4A90A4] hover:bg-[#62A8BC]"
                              size="sm"
                              onClick={(e) => {
                              e.stopPropagation();
                              shipping.openShipping(
                                order.id,
                                computeParcelFromItems(order.order_items),
                                { carrier: order.quoted_carrier, service: order.quoted_service, cents: order.quoted_cents, tier: order.quoted_tier }
                              );
                            }}
                            >
                              <Truck size={14} className="mr-2" /> Ship This Order
                            </Button>
                          )}
                        {allItemsCancelled && PENDING_STATUSES.includes(order.status) && (
                          <p className="text-sm text-red-500">All items were cancelled by the customer — nothing to ship.</p>
                        )}
                          {order.status === "shipped" && !order.tracking_number && (
                            <div className="flex flex-col gap-1">
                              <Button
                                variant="outline" size="sm"
                                className="border-amber-300 text-amber-700 hover:bg-amber-50 self-start"
                                onClick={(e) => { e.stopPropagation(); setSelfAttestOrderId(order.id); }}
                                disabled={isUpdating}
                              >
                                <CheckCircle size={14} className="mr-2" /> Confirm Delivery Manually
                              </Button>
                              <p className="text-xs text-gray-500">Only if shipped outside Artyssn. Platform labels confirm delivery automatically.</p>
                            </div>
                          )}
                          {order.status === "completed" && (
                            <div className="flex items-center gap-2 text-green-600">
                              <CheckCircle size={16} />
                              <span className="text-sm font-medium">
                                Completed {order.shipped_at ? `· Shipped ${formatDate(order.shipped_at)}` : ""}
                              </span>
                            </div>
                          )}
                          {order.status === "delivered" && (
                            <div className="flex items-center gap-2 text-emerald-600">
                              <CheckCircle size={16} />
                              <span className="text-sm font-medium">
                                Delivered {order.delivered_at ? `· ${formatDate(order.delivered_at)}` : ""}
                              </span>
                            </div>
                          )}
                        </div>

                        {order.status === "return_requested" && order.return_request && (
                          <div className="mt-5 border-t border-gray-100 pt-5 space-y-4">
                            <div className="flex items-center gap-2">
                              <RotateCcw size={14} className="text-[#4A90A4]" />
                              <p className="text-xs font-semibold text-[#1A4A5C] uppercase tracking-wider">Return Requested</p>
                            </div>

                            <div className="bg-[#EEF5F8] border border-[#C2E0EA] rounded-lg p-3 text-sm space-y-2">
                              <p className="text-gray-700"><span className="font-medium">Reason: </span>{order.return_request.reason}</p>
                              {order.return_request.is_full_refund && (
                                <p className="text-xs text-emerald-700 font-medium">Full refund — no deduction from your payout</p>
                              )}
                              {order.return_request.carrier_claim_needed && (
                                <div className="flex items-start gap-1.5 bg-amber-50 border border-amber-200 rounded px-2.5 py-2 text-xs text-amber-800">
                                  <AlertCircle size={12} className="mt-0.5 shrink-0" />
                                  <span>Carrier damage claim flagged. Email <a href="mailto:support@artyssn.com" className="underline">support@artyssn.com</a> with this order ID — we'll file the claim with EasyPost using the original shipment record. Pre-ship photos of the item and packaging help significantly.</span>
                                </div>
                              )}
                            </div>

                            {order.return_request.customer_photo_url && (
                              <div>
                                <p className="text-xs text-gray-600 mb-1.5">Customer's photo</p>
                                <img src={order.return_request.customer_photo_url} alt="Customer damage photo" className="w-36 h-36 object-cover rounded-lg border border-gray-200" />
                              </div>
                            )}

                            {order.return_request.artist_condition ? (
                              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                                <div className="flex items-center gap-1.5">
                                  <ShieldCheck size={14} className="text-gray-500" />
                                  <p className="text-xs font-medium text-gray-600">Your condition report</p>
                                </div>
                                <p className="text-sm text-gray-700">
                                  {CONDITION_OPTIONS.find((c) => c.value === order.return_request!.artist_condition)?.label ?? order.return_request.artist_condition}
                                </p>
                                {order.return_request.dispute_flagged && (
                                  <p className="text-xs text-red-600 font-medium">Dispute filed — under admin review</p>
                                )}
                                {order.return_request.artist_condition_photo_url && (
                                  <img src={order.return_request.artist_condition_photo_url} alt="Your condition photo" className="w-28 h-28 object-cover rounded-lg border border-gray-200 mt-1" />
                                )}
                              </div>
                            ) : showConditionForm ? (
                              <ConditionReportForm
                                returnRequest={order.return_request}
                                conditionChoice={conditionChoice}
                                setConditionChoice={setConditionChoice}
                                conditionPhotoFile={conditionPhotoFile}
                                setConditionPhotoFile={setConditionPhotoFile}
                                isSubmitting={isSubmittingConditionReport}
                                onClose={() => { setConditionReportOrderId(null); setConditionPhotoFile(null); }}
                                onSubmit={() => handleSubmitConditionReport(order)}
                              />
                            ) : (
                              <div className="flex items-center justify-between bg-[#EEF5F8] border border-[#C8DFE8] rounded-lg px-4 py-3">
                                <div>
                                  <p className="text-sm font-medium text-[#1A4A5C]">Item returned — record its condition</p>
                                  <p className="text-xs text-[#4A90A4] mt-0.5">Recommended to protect yourself if a dispute arises</p>
                                </div>
                                <button
                                  onClick={() => { setConditionReportOrderId(order.id); setConditionChoice("good"); setConditionPhotoFile(null); }}
                                  className="text-xs bg-[#4A90A4] hover:bg-[#62A8BC] text-white px-3 py-1.5 rounded-lg transition-colors ml-4 shrink-0"
                                >
                                  Record
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <Footer />
      {selfAttestOrderId && (
        <SelfAttestationModal
          orderId={selfAttestOrderId}
          onConfirm={async (id, tracking) => {
            await handleSelfAttest(id, tracking);
            setSelfAttestOrderId(null);
          }}
          onClose={() => setSelfAttestOrderId(null)}
          isUpdating={isUpdating}
        />
      )}
    </>
  );
};

export default ArtistOrders;

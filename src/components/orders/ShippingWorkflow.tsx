import { X, Loader2, CheckCircle, Download, ShieldCheck, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ParcelState, LabelResult, ShippingRate, QuotedInfo } from "@/hooks/useShippingWorkflow";

const formatCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;

type Props = {
  orderId: string;
  shippingStep: "parcel" | "rates" | "label";
  setShippingStep: (s: "parcel" | "rates" | "label") => void;
  parcel: ParcelState;
  setParcel: (fn: (p: ParcelState) => ParcelState) => void;
  rates: ShippingRate[];
  selectedRateId: string;
  setSelectedRateId: (id: string) => void;
  isLoadingRates: boolean;
  labelResult: LabelResult | null;
  isUpdating: boolean;
  quotedInfo: QuotedInfo;
  onClose: () => void;
  onGetRates: (orderId: string) => void;
  onBuyLabel: (orderId: string) => void;
};

const ShippingWorkflow = ({
  orderId, shippingStep, setShippingStep,
  parcel, setParcel, rates, selectedRateId, setSelectedRateId,
  isLoadingRates, labelResult, isUpdating,
  quotedInfo, onClose, onGetRates, onBuyLabel,
}: Props) => (
  <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
    <div className="flex items-center justify-between mb-4">
      <p className="text-sm font-semibold text-gray-700">
        {shippingStep === "parcel" && "Package Details"}
        {shippingStep === "rates" && "Select a Rate"}
        {shippingStep === "label" && "Label Ready"}
      </p>
      <button onClick={onClose} className="text-gray-600 hover:text-gray-800">
        <X size={16} />
      </button>
    </div>

    {shippingStep === "parcel" && (
      <>
        <div className="flex items-start gap-2 mb-3 p-2.5 bg-[#EEF5F8] rounded-lg border border-[#C2E0EA]">
          <CheckCircle size={13} className="text-[#4A90A4] flex-shrink-0 mt-0.5" />
          <p className="text-xs text-[#1A4A5C]">
            Buying your label here automatically notifies the customer, records tracking, and starts your 7-day payout countdown once delivered.
          </p>
        </div>

        {quotedInfo.carrier ? (
          <>
            <div className="flex items-start gap-2 mb-2 p-2.5 bg-amber-50 rounded-lg border border-amber-200">
              <Info size={13} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800">
                Customer paid for{" "}
                <span className="font-semibold">{quotedInfo.carrier} {quotedInfo.service}</span>
                {quotedInfo.cents != null && <span> ({formatCents(quotedInfo.cents)})</span>}
                {quotedInfo.tier && <span className="ml-1 text-amber-700">· {quotedInfo.tier} delivery</span>}
                . This rate will be pre-selected below.
              </p>
            </div>
            <p className="text-xs text-gray-400 mb-3 px-0.5">
              If this rate is no longer available, we'll automatically match an equivalent from the same carrier and service. If no equivalent exists, you'll see an error and need to contact support.
            </p>
          </>
        ) : (
          <div className="flex items-start gap-2 mb-3 p-2.5 bg-gray-100 rounded-lg border border-gray-200">
            <Info size={13} className="text-gray-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-gray-500">No delivery preference on record for this order.</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div>
            <Label className="text-xs text-gray-500">Weight (oz)</Label>
            <Input value={parcel.weight} onChange={(e) => setParcel(p => ({ ...p, weight: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 12" className="mt-1" />
          </div>
          <div>
            <Label className="text-xs text-gray-500">Length (in)</Label>
            <Input value={parcel.length} onChange={(e) => setParcel(p => ({ ...p, length: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 10" className="mt-1" />
          </div>
          <div>
            <Label className="text-xs text-gray-500">Width (in)</Label>
            <Input value={parcel.width} onChange={(e) => setParcel(p => ({ ...p, width: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 8" className="mt-1" />
          </div>
          <div>
            <Label className="text-xs text-gray-500">Height (in)</Label>
            <Input value={parcel.height} onChange={(e) => setParcel(p => ({ ...p, height: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 4" className="mt-1" />
          </div>
        </div>
        <div className="mb-4">
          <Label className="text-xs text-gray-500">Declared value ($) <span className="text-gray-600 font-normal">(optional)</span></Label>
          <Input value={parcel.declaredValue} onChange={(e) => setParcel(p => ({ ...p, declaredValue: e.target.value }))} onFocus={(e) => e.target.select()} placeholder="e.g. 45.00" className="mt-1" />
          <p className="text-xs text-gray-600 mt-1">EasyPost insures the shipment for this amount (~1% premium). Recommended for fragile or high-value items.</p>
        </div>
        <Button
          onClick={() => onGetRates(orderId)}
          disabled={isLoadingRates || !parcel.weight || !parcel.length || !parcel.width || !parcel.height}
          className="w-full bg-[#4A90A4] hover:bg-[#62A8BC]"
        >
          {isLoadingRates && <Loader2 size={16} className="animate-spin mr-2" />}
          {isLoadingRates ? "Fetching Rates..." : "Get Shipping Rates"}
        </Button>
      </>
    )}

    {shippingStep === "rates" && (
      <>
        <div className="space-y-2 mb-4 max-h-48 overflow-y-auto">
          {rates.map((rate) => {
            const isQuotedRate =
              !!quotedInfo.carrier &&
              !!quotedInfo.service &&
              rate.provider.toUpperCase() === quotedInfo.carrier.toUpperCase() &&
              rate.servicelevel_name.toUpperCase() === quotedInfo.service.toUpperCase();
            return (
              <button
                key={rate.rate_id}
                onClick={() => setSelectedRateId(rate.rate_id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedRateId === rate.rate_id ? "border-[#4A90A4] bg-[#EEF5F8]" : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-gray-800">{rate.provider} — {rate.servicelevel_name}</p>
                      {isQuotedRate && (
                        <span className="text-xs bg-amber-100 text-amber-800 font-medium px-1.5 py-0.5 rounded border border-amber-200">
                          Customer's choice
                        </span>
                      )}
                    </div>
                    {rate.estimated_days != null && (
                      <p className="text-xs text-gray-500">{rate.estimated_days} business day{rate.estimated_days !== 1 ? "s" : ""}</p>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#1A4A5C]">${Number(rate.amount).toFixed(2)}</p>
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShippingStep("parcel")}>Back</Button>
          <Button
            className="flex-1 bg-[#4A90A4] hover:bg-[#62A8BC] font-semibold"
            style={{ color: "#1A4A5C" }}
            disabled={!selectedRateId || isUpdating}
            onClick={() => onBuyLabel(orderId)}
          >
            {isUpdating && <Loader2 size={16} className="animate-spin mr-2" />}
            {isUpdating ? "Purchasing..." : "Buy Label & Ship"}
          </Button>
        </div>
      </>
    )}

    {shippingStep === "label" && labelResult && (
      <div className="text-center py-2 space-y-3">
        <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle size={20} className="text-green-600" />
        </div>
        <div>
          <p className="text-sm font-medium text-gray-800">Label purchased!</p>
          <p className="text-xs text-gray-600 font-mono mt-0.5">{labelResult.tracking_number}</p>
          {labelResult.insurance_amount_cents ? (
            <p className="text-xs text-emerald-700 font-medium mt-1.5 flex items-center gap-1">
              <ShieldCheck size={12} /> Insured for {formatCents(labelResult.insurance_amount_cents)}
            </p>
          ) : null}
        </div>
        <a
          href={labelResult.label_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 bg-[#4A90A4] hover:bg-[#62A8BC] text-white text-sm font-medium px-4 py-2 rounded-md transition-colors"
        >
          <Download size={14} /> Download Label
        </a>
      </div>
    )}
  </div>
);

export default ShippingWorkflow;

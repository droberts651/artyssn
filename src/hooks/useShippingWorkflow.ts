import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

export type ParcelState = {
  weight: string;
  length: string;
  width: string;
  height: string;
  declaredValue: string;
};

export type LabelResult = {
  label_url: string;
  tracking_number: string;
  label_cost_cents: number;
  insurance_amount_cents?: number;
};

export type ShippingRate = {
  rate_id: string;
  shipment_id: string;
  provider: string;
  servicelevel_name: string;
  amount: number;
  currency: string;
  estimated_days: number | null;
};

export type QuotedInfo = {
  carrier: string | null;
  service: string | null;
  cents: number | null;
  tier: string | null;
};

const DEFAULT_PARCEL: ParcelState = { weight: "", length: "", width: "", height: "", declaredValue: "" };
const DEFAULT_QUOTED: QuotedInfo = { carrier: null, service: null, cents: null, tier: null };

export const useShippingWorkflow = (userId: string | undefined, onSuccess: () => void) => {
  const [shippingOrderId, setShippingOrderId] = useState<string | null>(null);
  const [shippingStep, setShippingStep] = useState<"parcel" | "rates" | "label">("parcel");
  const [parcel, setParcel] = useState<ParcelState>(DEFAULT_PARCEL);
  const [quotedInfo, setQuotedInfo] = useState<QuotedInfo>(DEFAULT_QUOTED);
  const [rates, setRates] = useState<ShippingRate[]>([]);
  const [selectedRateId, setSelectedRateId] = useState("");
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [labelResult, setLabelResult] = useState<LabelResult | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const openShipping = (orderId: string, prefilledParcel?: Partial<ParcelState>, quoted?: QuotedInfo) => {
    setShippingOrderId(orderId);
    setShippingStep("parcel");
    setParcel({ ...DEFAULT_PARCEL, ...prefilledParcel });
    setQuotedInfo(quoted ?? DEFAULT_QUOTED);
    setRates([]);
    setSelectedRateId("");
    setLabelResult(null);
  };

  const resetShipping = () => {
    setShippingOrderId(null);
    setShippingStep("parcel");
    setParcel(DEFAULT_PARCEL);
    setQuotedInfo(DEFAULT_QUOTED);
    setRates([]);
    setSelectedRateId("");
    setLabelResult(null);
  };

  const handleGetRates = async (orderId: string) => {
    if (!userId) return;
    setIsLoadingRates(true);
    try {
      const { data, error } = await supabase.functions.invoke("get-shipping-rates", {
        body: {
          order_id: orderId,
          artist_id: userId,
          weight: parseFloat(parcel.weight),
          length: parseFloat(parcel.length),
          width: parseFloat(parcel.width),
          height: parseFloat(parcel.height),
        },
      });
      if (error) {
        let extracted: string | null = null;
        try {
          const body = await (error as unknown as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
          if (typeof body?.error === "string") extracted = body.error;
        } catch { /* ignore parse errors */ }
        throw new Error(extracted ?? error.message);
      }
      if (data.error) throw new Error(data.error);

      const fetchedRates: ShippingRate[] = data.rates;
      setRates(fetchedRates);
      setShippingStep("rates");

      // Auto-select the rate matching the customer's quoted carrier+service
      const q = quotedInfo;
      if (q.carrier && q.service) {
        const match = fetchedRates.find(
          (r) =>
            r.provider.toUpperCase() === q.carrier!.toUpperCase() &&
            r.servicelevel_name.toUpperCase() === q.service!.toUpperCase()
        );
        if (match) setSelectedRateId(match.rate_id);
      }
    } catch (err) {
      const msg = getErrorMessage(err, "Could not retrieve shipping rates. Please try again.");
      const isAddressMissing = msg.toLowerCase().includes("ship-from address");
      toast({
        title: isAddressMissing ? "Ship-from address not set" : "Failed to fetch rates",
        description: isAddressMissing
          ? "Add your ship-from address before getting rates: go to Profile → Shipping tab."
          : msg,
        variant: "destructive",
      });
    } finally {
      setIsLoadingRates(false);
    }
  };

  const handleBuyLabel = async (orderId: string) => {
    setIsUpdating(true);
    try {
      const selectedRate = rates.find((r) => r.rate_id === selectedRateId);
      const carrier = selectedRate ? `${selectedRate.provider} ${selectedRate.servicelevel_name}` : null;
      const { data, error } = await supabase.functions.invoke("buy-shipping-label", {
        body: { rate_id: selectedRateId, shipment_id: selectedRate?.shipment_id, order_id: orderId, carrier, declared_value: parseFloat(parcel.declaredValue) || 0 },
      });
      if (error) {
        let extracted: string | null = null;
        try {
          const body = await (error as unknown as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
          if (typeof body?.error === "string") extracted = body.error;
        } catch { /* ignore */ }
        throw new Error(extracted ?? error.message);
      }
      if (data.error) throw new Error(data.error);
      setLabelResult(data);
      setShippingStep("label");
      onSuccess();
    } catch (err) {
      toast({ title: "Failed to purchase label", description: getErrorMessage(err, "Could not purchase the shipping label. Please try again."), variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  return {
    shippingOrderId, shippingStep, setShippingStep,
    parcel, setParcel,
    quotedInfo,
    rates, selectedRateId, setSelectedRateId,
    isLoadingRates, labelResult, isUpdating,
    openShipping, resetShipping, handleGetRates, handleBuyLabel,
  };
};

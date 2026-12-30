import { useEffect, useState } from "react";
import { Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { getErrorMessage } from "@/lib/errorUtils";
import { dateInputValue, isSaleActive, saleEndsAtFromDate } from "@/lib/sale";

const DEALS = {
  sale: {
    percentColumn: "store_sale_percent",
    endsColumn: "store_sale_ends_at",
    max: 90,
    title: "Store-wide Sale",
    description: "Discounts every listing in your shop, not add-ons. It stacks with a listing's own sale.",
    badge: "off",
    name: "Store sale",
    action: "sale",
  },
  bogo: {
    percentColumn: "bogo_percent",
    endsColumn: "bogo_ends_at",
    max: 100,
    title: "Buy One, Get One",
    description: "A buyer who takes two items from your shop gets the cheaper one at this percent off (100 = free), once per pair. It doesn't combine with sales: the buyer gets whichever saves more. Add-ons are excluded.",
    badge: "off the second item",
    name: "Buy one, get one deal",
    action: "deal",
  },
} as const;

const StoreSaleCard = ({ userId, onChange, kind = "sale" }: {
  userId: string;
  onChange: () => void;
  kind?: keyof typeof DEALS;
}) => {
  const deal = DEALS[kind];
  const [percent, setPercent] = useState("");
  const [endDate, setEndDate] = useState("");
  const [live, setLive] = useState<{ percent: number; endsAt: string | null } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from("artist_accounts")
      .select("store_sale_percent, store_sale_ends_at, bogo_percent, bogo_ends_at")
      .eq("user_id", userId)
      .single()
      .then(({ data }) => {
        if (!data || !isSaleActive(data[deal.percentColumn], data[deal.endsColumn])) return;
        const endsAt = data[deal.endsColumn];
        setLive({ percent: data[deal.percentColumn]!, endsAt });
        setPercent(String(data[deal.percentColumn]));
        setEndDate(endsAt ? dateInputValue(endsAt) : "");
      });
  }, [userId, deal]);

  const save = async (nextPercent: number | null, endsAt: string | null) => {
    setSaving(true);
    const { error } = await supabase
      .from("artist_accounts")
      .update(kind === "sale"
        ? { store_sale_percent: nextPercent, store_sale_ends_at: endsAt }
        : { bogo_percent: nextPercent, bogo_ends_at: endsAt })
      .eq("user_id", userId);
    setSaving(false);
    if (error) {
      toast({ title: `Failed to update ${deal.name.toLowerCase()}`, description: getErrorMessage(error), variant: "destructive" });
      return;
    }
    setLive(nextPercent ? { percent: nextPercent, endsAt } : null);
    if (!nextPercent) {
      setPercent("");
      setEndDate("");
    }
    toast({ title: `${deal.name} ${nextPercent ? "is on" : "ended"}` });
    onChange();
  };

  const start = (event: React.FormEvent) => {
    event.preventDefault();
    const value = Number(percent);
    if (!Number.isInteger(value) || value < 1 || value > deal.max) {
      toast({ title: `Enter a whole number from 1 to ${deal.max}`, variant: "destructive" });
      return;
    }
    if (endDate && endDate < dateInputValue(new Date())) {
      toast({ title: "The end date can't be in the past", variant: "destructive" });
      return;
    }
    void save(value, saleEndsAtFromDate(endDate));
  };

  return (
    <form noValidate onSubmit={start} className="bg-white rounded-lg shadow-sm mb-8 px-6 py-4">
      <div className="flex items-center gap-2 mb-1">
        <Percent size={16} className="text-[#4A90A4]" />
        <h2 className="text-lg font-semibold text-[#4A90A4]">{deal.title}</h2>
        {live && (
          <span className="text-sm font-medium text-red-600">
            {live.percent}% {deal.badge}{live.endsAt ? ` through ${new Date(live.endsAt).toLocaleDateString()}` : ", no end date"}
          </span>
        )}
      </div>
      <p className="text-sm text-gray-600 mb-3">{deal.description}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-gray-700">
          Percent off
          <Input type="number" min="1" max={deal.max} step="1" value={percent} onChange={(e) => setPercent(e.target.value)} className="mt-1 w-28" />
        </label>
        <label className="text-sm text-gray-700">
          Last day (optional)
          <Input type="date" min={dateInputValue(new Date())} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-44" />
        </label>
        <Button type="submit" disabled={saving} className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
          {live ? "Update" : "Start"} {deal.action}
        </Button>
        {live && (
          <Button type="button" variant="outline" disabled={saving} onClick={() => void save(null, null)}>
            End {deal.action}
          </Button>
        )}
      </div>
    </form>
  );
};

export default StoreSaleCard;

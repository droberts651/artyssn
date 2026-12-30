import { useEffect, useState } from "react";
import { Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { getErrorMessage } from "@/lib/errorUtils";
import { dateInputValue, isSaleActive, isValidSalePercent, saleEndsAtFromDate } from "@/lib/sale";

const StoreSaleCard = ({ userId, onChange }: { userId: string; onChange: () => void }) => {
  const [percent, setPercent] = useState("");
  const [endDate, setEndDate] = useState("");
  const [live, setLive] = useState<{ percent: number; endsAt: string | null } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from("artist_accounts")
      .select("store_sale_percent, store_sale_ends_at")
      .eq("user_id", userId)
      .single()
      .then(({ data }) => {
        if (!data || !isSaleActive(data.store_sale_percent, data.store_sale_ends_at)) return;
        setLive({ percent: data.store_sale_percent!, endsAt: data.store_sale_ends_at });
        setPercent(String(data.store_sale_percent));
        setEndDate(data.store_sale_ends_at ? dateInputValue(data.store_sale_ends_at) : "");
      });
  }, [userId]);

  const save = async (nextPercent: number | null, endsAt: string | null) => {
    setSaving(true);
    const { error } = await supabase
      .from("artist_accounts")
      .update({ store_sale_percent: nextPercent, store_sale_ends_at: endsAt })
      .eq("user_id", userId);
    setSaving(false);
    if (error) {
      toast({ title: "Failed to update store sale", description: getErrorMessage(error), variant: "destructive" });
      return;
    }
    setLive(nextPercent ? { percent: nextPercent, endsAt } : null);
    if (!nextPercent) {
      setPercent("");
      setEndDate("");
    }
    toast({ title: nextPercent ? "Store sale is on" : "Store sale ended" });
    onChange();
  };

  const start = (event: React.FormEvent) => {
    event.preventDefault();
    if (!percent.trim() || !isValidSalePercent(percent)) {
      toast({ title: "Enter a whole number from 1 to 90", variant: "destructive" });
      return;
    }
    if (endDate && endDate < dateInputValue(new Date())) {
      toast({ title: "The end date can't be in the past", variant: "destructive" });
      return;
    }
    void save(Number(percent), saleEndsAtFromDate(endDate));
  };

  return (
    <form noValidate onSubmit={start} className="bg-white rounded-lg shadow-sm mb-8 px-6 py-4">
      <div className="flex items-center gap-2 mb-1">
        <Percent size={16} className="text-[#4A90A4]" />
        <h2 className="text-lg font-semibold text-[#4A90A4]">Store-wide Sale</h2>
        {live && (
          <span className="text-sm font-medium text-red-600">
            {live.percent}% off{live.endsAt ? ` through ${new Date(live.endsAt).toLocaleDateString()}` : ", no end date"}
          </span>
        )}
      </div>
      <p className="text-sm text-gray-600 mb-3">
        Discounts every listing in your shop, not add-ons. It stacks with a listing's own sale.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-gray-700">
          Percent off
          <Input type="number" min="1" max="90" step="1" value={percent} onChange={(e) => setPercent(e.target.value)} className="mt-1 w-28" />
        </label>
        <label className="text-sm text-gray-700">
          Last day (optional)
          <Input type="date" min={dateInputValue(new Date())} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-44" />
        </label>
        <Button type="submit" disabled={saving} className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white">
          {live ? "Update sale" : "Start sale"}
        </Button>
        {live && (
          <Button type="button" variant="outline" disabled={saving} onClick={() => void save(null, null)}>
            End sale
          </Button>
        )}
      </div>
    </form>
  );
};

export default StoreSaleCard;

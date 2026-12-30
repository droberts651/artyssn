import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Calculator,
  Camera,
  FileText,
  Truck,
  Search,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Tag,
  Sparkles,
  Leaf,
  RotateCcw,
  ScrollText,
  Layers,
  ImageIcon,
  Film,
  Wallet,
  Percent,
  Eye,
  AlertTriangle,
} from "lucide-react";
import { resolveArtistFeePercent, PLATFORM_FEE_PERCENT } from "@/lib/currency";

// Pricing Calculator
const PricingCalculator = () => {
  const { user } = useAuthStore();
  const [materialCost, setMaterialCost] = useState("");
  const [timeHours, setTimeHours] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [overhead, setOverhead] = useState("");
  const [margin, setMargin] = useState("30");
  const [includeRefundReserve, setIncludeRefundReserve] = useState(false);
  const [effectiveFeePercent, setEffectiveFeePercent] = useState(PLATFORM_FEE_PERCENT);
  const [customFeeExpiresAt, setCustomFeeExpiresAt] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("artist_accounts")
      .select("custom_fee_percent, custom_fee_expires_at")
      .eq("user_id", user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setEffectiveFeePercent(resolveArtistFeePercent(data.custom_fee_percent, data.custom_fee_expires_at));
          setCustomFeeExpiresAt(data.custom_fee_expires_at);
        }
      });
  }, [user]);

  const materials = parseFloat(materialCost) || 0;
  const labor = (parseFloat(timeHours) || 0) * (parseFloat(hourlyRate) || 0);
  const overheadCost = parseFloat(overhead) || 0;
  const marginPct = parseFloat(margin) || 0;

  const baseCost = materials + labor + overheadCost;
  const platformFee = baseCost * (effectiveFeePercent / 100);
  const suggestedPrice = baseCost / (1 - marginPct / 100);
  const yourProfit = suggestedPrice - baseCost - platformFee;

  // Breakdown of what happens to the sale price
  const stripeFee      = suggestedPrice > 0 ? suggestedPrice * 0.029 + 0.30 : 0;
  const platformFee15  = suggestedPrice * (effectiveFeePercent / 100);
  const refundReserve  = suggestedPrice * 0.03;
  const payoutAfterFees = suggestedPrice - stripeFee - platformFee15 - (includeRefundReserve ? refundReserve : 0);
  const effectiveRate  = suggestedPrice > 0 ? (payoutAfterFees / suggestedPrice) * 100 : 0;

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-500">
        Enter your costs below to find a price that covers expenses and earns you a fair profit.
        Artyssn takes a {effectiveFeePercent}% platform fee on each sale.
      </p>

      {effectiveFeePercent !== PLATFORM_FEE_PERCENT && (
        <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
          <Percent size={13} className="text-emerald-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-medium text-emerald-800">
              You're on an introductory {effectiveFeePercent}% rate
            </p>
            {customFeeExpiresAt ? (
              <p className="text-xs text-emerald-600 mt-0.5">
                This rate applies until{" "}
                {new Date(customFeeExpiresAt).toLocaleDateString("en-US", {
                  month: "long", day: "numeric", year: "numeric"
                })}, after which the standard {PLATFORM_FEE_PERCENT}% applies.
              </p>
            ) : (
              <p className="text-xs text-emerald-600 mt-0.5">
                This rate has no expiry date.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="materials">Material Cost ($)</Label>
            <Input
              id="materials"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={materialCost}
              onChange={(e) => setMaterialCost(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
            <p className="text-xs text-gray-600">
              Wood, clay, fabric, hardware, packaging, etc.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="hours">Time (hours)</Label>
              <Input
                id="hours"
                type="number"
                min="0"
                step="0.5"
                placeholder="0"
                value={timeHours}
                onChange={(e) => setTimeHours(e.target.value)}
                onFocus={(e) => e.target.select()}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rate">Your Rate ($/hr)</Label>
              <Input
                id="rate"
                type="number"
                min="0"
                step="1"
                placeholder="25"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                onFocus={(e) => e.target.select()}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="overhead">Overhead ($)</Label>
            <Input
              id="overhead"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={overhead}
              onChange={(e) => setOverhead(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
            <p className="text-xs text-gray-600">
              Tools, studio rent, utilities — spread across items.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="margin">Profit Margin (%)</Label>
            <Input
              id="margin"
              type="number"
              min="0"
              max="90"
              step="5"
              value={margin}
              onChange={(e) => setMargin(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
            <p className="text-xs text-gray-600">
              30% is a common starting point for handmade goods.
            </p>
          </div>
        </div>

        {/* Results */}
        <div className="bg-gray-50 rounded-xl p-5 space-y-4 h-fit">
          <p className="text-sm font-medium text-gray-700">Price breakdown</p>

          <div className="space-y-2">
            {[
              { label: "Materials", value: materials },
              { label: "Labor", value: labor },
              { label: "Overhead", value: overheadCost },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between text-sm">
                <span className="text-gray-500">{label}</span>
                <span className="text-gray-700">${value.toFixed(2)}</span>
              </div>
            ))}
            <div className="flex justify-between text-sm border-t border-gray-200 pt-2">
              <span className="text-gray-500">Base cost</span>
              <span className="font-medium text-gray-700">${baseCost.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Platform fee ({effectiveFeePercent}%)</span>
              <span className="text-gray-500">-${platformFee.toFixed(2)}</span>
            </div>
          </div>

          <div className="bg-[#4A90A4] rounded-lg p-4 text-white">
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm text-white/80">Suggested price</span>
              <span className="text-2xl font-bold">
                ${suggestedPrice > 0 ? suggestedPrice.toFixed(2) : "0.00"}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-white">Your profit per sale</span>
              <span className={yourProfit >= 0 ? "text-white" : "text-red-300"}>
                ${yourProfit > 0 ? yourProfit.toFixed(2) : "0.00"}
              </span>
            </div>
          </div>

          <p className="text-xs text-gray-600">
            This is a guide — factor in your market, comparable items, and perceived value.
            Handmade goods often command a premium over mass-produced alternatives.
          </p>
        </div>
      </div>

      {suggestedPrice > 0 && (
        <div className="bg-gray-50 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-sm font-medium text-gray-700">Platform Fee Breakdown</p>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeRefundReserve}
                onChange={(e) => setIncludeRefundReserve(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#4A90A4]"
              />
              <span className="text-xs text-gray-500">Include refund reserve (3%)</span>
            </label>
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Sale price</span>
              <span className="text-gray-700">${suggestedPrice.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Stripe fee (2.9%+30¢)</span>
              <span className="text-red-500">−${stripeFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Platform fee ({effectiveFeePercent}%)</span>
              <span className="text-red-500">−${platformFee15.toFixed(2)}</span>
            </div>
            {includeRefundReserve && (
              <div className="flex justify-between">
                <span className="text-gray-500">Refund reserve (3%)</span>
                <span className="text-orange-500">−${refundReserve.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-semibold border-t border-gray-200 pt-2">
              <span className="text-gray-700">Your payout</span>
              <span className="text-[#4A90A4]">${payoutAfterFees.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-500">
              <span>Your effective rate</span>
              <span>{effectiveRate.toFixed(1)}%</span>
            </div>
          </div>

          <p className="text-xs text-gray-600 pt-1 border-t border-gray-100">
            Payouts are held for 7 days after delivery confirmation for buyer protection.
          </p>
        </div>
      )}
    </div>
  );
};

// Accordion section
type AccordionSection = {
  id: string;
  icon: React.ElementType;
  title: string;
  description: string;
  content: JSX.Element;
};

const AccordionItem = ({
  section,
  isOpen,
  onToggle,
}: {
  section: AccordionSection;
  isOpen: boolean;
  onToggle: () => void;
}) => {
  const Icon = section.icon;
  return (
    <div id={section.id} className="bg-white rounded-lg shadow-sm overflow-hidden">
      <button
        className="relative w-full flex items-center justify-between p-5 text-left hover:bg-gray-50 transition-colors overflow-hidden"
        onClick={onToggle}
      >
        {/* Watermark icon — decorative, right-aligned, faded */}
        <Icon
          size={96}
          strokeWidth={0.75}
          className="absolute right-10 top-1/2 -translate-y-1/2 text-[#4A90A4] opacity-[0.07] pointer-events-none select-none"
          aria-hidden={true}
        />

        <div className="flex items-center gap-4 relative z-10">
          <div className="w-10 h-10 rounded-lg bg-[#D1E8E2] flex items-center justify-center flex-shrink-0">
            <Icon size={20} className="text-[#4A90A4]" />
          </div>
          <div>
            <p className="font-semibold text-gray-800">{section.title}</p>
            <p className="text-sm text-gray-700">{section.description}</p>
          </div>
        </div>

        <div className="relative z-10 flex-shrink-0 ml-4">
          {isOpen ? (
            <ChevronUp size={18} className="text-gray-600" />
          ) : (
            <ChevronDown size={18} className="text-gray-600" />
          )}
        </div>
      </button>
      {isOpen && (
        <div className="px-5 pb-5 border-t border-gray-100">
          <div className="pt-5">{section.content}</div>
        </div>
      )}
    </div>
  );
};

// Guide content
const TipItem = ({ title, body }: { title: string; body: string }) => (
  <div className="flex gap-3 mb-4">
    <div className="w-1.5 h-1.5 rounded-full bg-[#4A90A4] mt-2 flex-shrink-0" />
    <div>
      <p className="text-base font-medium text-gray-800">{title}</p>
      <p className="text-base text-gray-700 leading-relaxed">{body}</p>
    </div>
  </div>
);

const PhotographyGuide = () => (
  <div className="space-y-2">
    <p className="text-base text-gray-500 mb-4">
      Great photos are your single most powerful sales tool. Here's how to get
      professional results with just your phone — plus the built-in tools Artyssn
      gives you to polish images without leaving the listing form.
    </p>
    <TipItem
      title="Use natural light"
      body="Shoot near a window on an overcast day. Direct sunlight creates harsh shadows. Avoid flash — it flattens texture and color."
    />
    <TipItem
      title="Clean, neutral backgrounds"
      body="A white foam board, linen fabric, or wooden surface works beautifully. Don't have a clean background? Use the built-in background removal tool in the listing image editor — it strips the background with one click so your work is the focus."
    />
    <TipItem
      title="Use the image editor before you publish"
      body="Every listing image has an editor built in. You can crop and reframe, adjust brightness and contrast, correct the color temperature, add a vignette to draw focus to your work, remove the background with AI, and reorder your photos. No external software needed — it's all in the Add Listing form when you upload a photo."
    />
    <TipItem
      title="Show scale"
      body="Include a hand, a common object, or a measurement in at least one photo. Customers can't touch your item — help them understand its size."
    />
    <TipItem
      title="Capture texture and detail"
      body="Get close. The grain of the wood, the weave of the fabric, the glaze on the ceramic — these details sell handmade work."
    />
    <TipItem
      title="Shoot multiple angles"
      body="Front, back, side, detail, and lifestyle shot. You have up to 10 images — use them. Items with more photos get significantly more views."
    />
    <TipItem
      title="Edit consistently"
      body="Brightness and white balance adjustments are fine. Avoid heavy filters that misrepresent color — disappointed customers leave reviews."
    />
    <TipItem
      title="Editing multiple photos? Copy your settings"
      body="If you photograph a product on a consistent background with consistent lighting, you'll apply nearly the same brightness and contrast adjustments to every shot. After editing your first photo, open any subsequent one and you'll see a 'Copy settings from last photo' button at the top of the editor — it applies your previous brightness, contrast, saturation, vignette, and rotation in one click. Crop and background removal are always set per-image since each shot may be framed differently."
    />
  </div>
);

const TaxGuide = () => (
  <div className="space-y-4">
    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
      <p className="text-sm text-amber-800 font-medium mb-1">Disclaimer</p>
      <p className="text-xs text-amber-700">
        This is general information only, not tax advice. Tax rules vary by location
        and situation. Consult a qualified tax professional for advice specific to you.
      </p>
    </div>
    <TipItem
      title="Self-employed or hobby? The IRS decides"
      body="The IRS distinguishes between a business and a hobby based on your intent to make a profit. A safe-harbor rule: show a profit in 3 of any 5 consecutive years and the IRS presumes it's a business. Below that, they look at whether you keep business records, put in meaningful time, depend on the income, and consistently work to improve profitability. The more it looks like a real business, the better."
    />
    <TipItem
      title="Running a business (self-employed)"
      body="Your income goes on Schedule C. You can deduct all ordinary and necessary business expenses — and if expenses exceed income, the loss can offset other income you earned that year. You'll owe self-employment tax (15.3%) on net profit, which covers Social Security and Medicare. The deductions typically make this the better outcome overall, even with the SE tax."
    />
    <TipItem
      title="Classified as a hobby"
      body="Hobby income is still fully taxable and must be reported. However, a 2018 tax law change eliminated the ability to deduct hobby expenses entirely — you pay tax on gross income, not net. That means no deduction for materials, supplies, or platform fees. If you're selling with any regularity, set yourself up as a business from the start: keep records, open a separate account, and document your intent to profit."
    />
    <TipItem
      title="Keep records from day one"
      body="Save receipts for all materials, tools, packaging, and shipping. These are deductible business expenses that reduce your taxable income."
    />
    <TipItem
      title="What you can typically deduct"
      body="Materials and supplies, tools and equipment, home studio space (proportional), shipping costs, photography equipment, packaging, and platform fees."
    />
    <TipItem
      title="Sales tax — Artyssn handles it"
      body="Under marketplace facilitator laws adopted by most US states, Artyssn is responsible for collecting and remitting sales tax on your sales — you don't collect or file it yourself for orders through the platform. This is the same model Etsy and Amazon use. Where it still falls on you: if you sell through other channels (craft fairs, your own website, direct sales), those transactions are outside the platform and may have their own sales tax obligations depending on your state."
    />
    <TipItem
      title="Track everything in a spreadsheet"
      body="Income, expenses, and mileage if you travel for craft fairs. A simple spreadsheet with date, description, amount, and category is enough to hand to an accountant at tax time."
    />
    
    <a
      href="https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-sm text-[#4A90A4] hover:underline mt-2"
    >
      IRS Self-Employment Tax Center <ExternalLink size={13} />
    </a>
  </div>
);

type AvgDestination = {
  zip: string;
  label: string;
  rates: { carrier: string; service: string; rate: number }[] | null;
  error?: string;
};

type AvgData = {
  destinations: AvgDestination[];
  average_cheapest_rate_cents: number;
};

const ShippingEstimator = () => {
  const { user } = useAuthStore();
  const [weight, setWeight] = useState("");
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [toZip, setToZip] = useState("");

  // Single-zip state
  const [isLoading, setIsLoading] = useState(false);
  const [rates, setRates] = useState<{ carrier: string; service: string; rate: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // National average state
  const [isAvgLoading, setIsAvgLoading] = useState(false);
  const [avgData, setAvgData] = useState<AvgData | null>(null);
  const [avgError, setAvgError] = useState<string | null>(null);

  // Shared
  const [noAddress, setNoAddress] = useState(false);

  const dimsReady = !!(weight && length && width && height);
  const canEstimate = dimsReady && toZip.length === 5 && /^\d{5}$/.test(toZip);
  const canEstimateAvg = dimsReady;

  const handleEstimate = async () => {
    if (!user || !canEstimate) return;
    setIsLoading(true);
    setRates(null);
    setError(null);
    setAvgData(null);
    setAvgError(null);
    setNoAddress(false);

    try {
      const { data, error: fnError } = await supabase.functions.invoke("artist-estimate-shipping", {
        body: {
          weight_oz: parseFloat(weight),
          length_in: parseFloat(length),
          width_in: parseFloat(width),
          height_in: parseFloat(height),
          to_zip: toZip,
        },
      });

      if (fnError) throw fnError;
      if (data?.error === "no_ship_from_address") {
        setNoAddress(true);
        return;
      }
      if (data?.rates) {
        setRates(data.rates);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to get rates. Check your dimensions and try again.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNationalAverage = async () => {
    if (!user || !canEstimateAvg) return;
    setIsAvgLoading(true);
    setAvgData(null);
    setAvgError(null);
    setRates(null);
    setError(null);
    setNoAddress(false);

    try {
      const { data, error: fnError } = await supabase.functions.invoke("artist-estimate-shipping-average", {
        body: {
          weight_oz: parseFloat(weight),
          length_in: parseFloat(length),
          width_in: parseFloat(width),
          height_in: parseFloat(height),
        },
      });

      if (fnError) throw fnError;
      if (data?.error === "no_ship_from_address") {
        setNoAddress(true);
        return;
      }
      if (data?.destinations) {
        setAvgData(data as AvgData);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to get rates. Check your dimensions and try again.";
      setAvgError(msg);
    } finally {
      setIsAvgLoading(false);
    }
  };

  return (
    <div className="bg-[#EEF5F8] border border-[#C2E0EA] rounded-lg p-4 mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Calculator size={15} className="text-[#4A90A4]" />
        <p className="text-sm font-semibold text-[#1A4A5C]">Estimate Shipping Cost</p>
      </div>
      <p className="text-xs text-gray-600 mb-4">
        Enter your packed dimensions, then look up rates to a specific zip code or get a
        national average across five U.S. regions — useful when deciding whether to offer
        free shipping.
      </p>

      <div className="grid grid-cols-2 gap-3 mb-2">
        <div>
          <label className="text-xs text-gray-500 block mb-1">Weight (oz)</label>
          <input type="number" min="0.1" step="0.1" placeholder="e.g. 12"
            value={weight} onChange={(e) => setWeight(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-[#4A90A4]" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Length (in)</label>
          <input type="number" min="0.1" step="0.1" placeholder="e.g. 12"
            value={length} onChange={(e) => setLength(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-[#4A90A4]" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Width (in)</label>
          <input type="number" min="0.1" step="0.1" placeholder="e.g. 9"
            value={width} onChange={(e) => setWidth(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-[#4A90A4]" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Height (in)</label>
          <input type="number" min="0.1" step="0.1" placeholder="e.g. 4"
            value={height} onChange={(e) => setHeight(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-[#4A90A4]" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Destination Zip</label>
          <input type="text" maxLength={5} placeholder="e.g. 10001"
            value={toZip} onChange={(e) => setToZip(e.target.value.replace(/\D/g, ""))}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-[#4A90A4]" />
        </div>
        <div className="flex items-end">
          <button
            onClick={handleEstimate}
            disabled={!canEstimate || isLoading}
            className="w-full px-3 py-1.5 text-sm font-medium bg-[#4A90A4] hover:bg-[#62A8BC] text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? "Getting rates..." : "Get Rates"}
          </button>
        </div>
      </div>

      <button
        onClick={handleNationalAverage}
        disabled={!canEstimateAvg || isAvgLoading}
        className="w-full px-3 py-1.5 text-sm font-medium border border-[#4A90A4] text-[#4A90A4] hover:bg-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed transition-colors mb-3"
      >
        {isAvgLoading ? "Calculating..." : "National average (5 regions) →"}
      </button>

      {noAddress && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-xs text-amber-800">
            You need to set your ship-from address before using this tool.{" "}
            <Link to="/artist/profile" className="underline font-medium">
              Update your profile →
            </Link>
          </p>
        </div>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
      {avgError && <p className="text-xs text-red-600">{avgError}</p>}

      {rates && rates.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">Cheapest rate per carrier</p>
          {rates.map((r) => (
            <div key={r.carrier} className="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-gray-100">
              <div>
                <span className="text-sm font-medium text-gray-800">{r.carrier}</span>
                <span className="text-xs text-gray-500 ml-2">{r.service}</span>
              </div>
              <span className="text-sm font-semibold text-[#4A90A4]">
                ${(r.rate / 100).toFixed(2)}
              </span>
            </div>
          ))}
          <p className="text-xs text-gray-600 mt-1">
            Rates are estimates based on your packed dimensions. Final rate at order time may vary slightly.
          </p>
        </div>
      )}

      {avgData && (
        <div className="mt-3">
          <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2.5 border border-[#C2E0EA] mb-2">
            <div>
              <p className="text-sm font-semibold text-gray-800">National average</p>
              <p className="text-xs text-gray-500">Cheapest carrier, averaged across 5 regions</p>
            </div>
            <span className="text-lg font-bold text-[#4A90A4]">
              ${(avgData.average_cheapest_rate_cents / 100).toFixed(2)}
            </span>
          </div>
          <div className="space-y-1">
            {avgData.destinations.map((d) => (
              <div key={d.zip} className="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-gray-100">
                <span className="text-xs text-gray-700">{d.label}</span>
                {d.rates && d.rates.length > 0 ? (
                  <div className="text-right">
                    <span className="text-sm font-semibold text-[#4A90A4]">
                      ${(d.rates[0].rate / 100).toFixed(2)}
                    </span>
                    <span className="text-xs text-gray-400 ml-1">{d.rates[0].carrier}</span>
                  </div>
                ) : (
                  <span className="text-xs text-gray-400">unavailable</span>
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-600 mt-2">
            Rates are estimates based on your packed dimensions. Final rate at order time may vary slightly.
          </p>
        </div>
      )}
    </div>
  );
};

const ShippingGuide = () => (
  <div className="space-y-4">
    <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
      <AlertTriangle size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-semibold text-amber-800 mb-1">
          Your listing dimensions are what customers pay for shipping
        </p>
        <p className="text-xs text-amber-700 leading-relaxed">
          The weight and box dimensions you enter on each listing are used to calculate real carrier rates at checkout — that's the shipping cost shown to your customer. If the numbers are too low, you'll be undercharged and absorb the difference. If they're too high, customers see inflated rates and may not complete the purchase. Always enter your <strong>packed</strong> dimensions — the box with padding and packaging included — not the bare item. Use the estimator below to check real rates before you publish.
        </p>
        <Link to="/artist/listings" className="inline-flex items-center gap-1 mt-2 text-xs font-medium text-amber-800 underline hover:text-amber-900">
          Review your listings →
        </Link>
      </div>
    </div>
    <ShippingEstimator />
    <TipItem
      title="All orders must ship through Artyssn — this is required, not optional"
      body="Artyssn's payout system releases your earnings based on confirmed carrier delivery. That confirmation comes exclusively through our integrated shipping partner (EasyPost) — when the carrier scans your package as delivered, the webhook fires, your order is marked delivered, and the 7-day payout window starts. If you ship an order outside the platform using your own carrier account or a label purchased elsewhere, the order will never be marked delivered automatically, the payout window never starts, and your earnings will not be released without manual admin intervention. Practically speaking: always use the 'Ship This Order' flow in your Orders tab for every Artyssn order."
    />
    <TipItem
      title="Pricing for free shipping"
      body="Free-shipping listings tend to perform better because customers see one final price with no surprise added at checkout. If you enable free shipping, build your typical shipping cost into the item price — for example, if you usually spend $7 shipping a piece, price the item $7 higher than you otherwise would. Keep in mind that Artyssn's 10% platform fee is calculated on the full item price. There's no way to carve out a shipping component from the fee — whatever you've built into the price to cover shipping is part of the total the fee applies to, the same as any other portion of the listed price. That's not a reason to avoid free shipping, but it is worth factoring into how you calculate the price you set."
    />
    <TipItem
      title="Ship directly from your Orders page"
      body="Artyssn's integrated shipping lets you get live rates from USPS, UPS, and FedEx without leaving the platform. Open any pending order, click 'Ship This Order', enter the parcel dimensions and weight, and select a rate. The label is purchased instantly and the tracking number is recorded on the order automatically."
    />
    <TipItem
      title="Why you can't pick a different shipping rate at label purchase"
      body="When a customer checks out, they pay for a specific shipping tier (for example, USPS Ground Advantage). That cost is already collected as part of their payment. When you open the Ship This Order flow, the rate the customer paid for is automatically pre-selected — that's the one you're expected to use. If the original quoted rate has expired by the time you buy the label, Artyssn will automatically locate an equivalent rate from the same carrier and service class and use it instead. If no equivalent is available, you'll see an error message explaining the mismatch; in that case, contact support rather than selecting a different carrier or service."
    />
    <TipItem
      title="Pack for the worst case"
      body="Your item will be thrown, stacked, and dropped. Double-box fragile items. Use at least 2 inches of padding on all sides. Ceramic and glass should be wrapped individually and nested in packing peanuts or crumpled paper."
    />
    <TipItem
      title="Weigh your packed boxes"
      body="Shipping rates are calculated on packed weight, not item weight. Weigh a representative packed order so the rate you enter accurately reflects actual costs."
    />
    <TipItem
      title="Photograph every item before you pack it"
      body="If a customer later claims an item arrived damaged, your pre-ship photos are your strongest evidence — both for disputing a false damage claim and for supporting a legitimate carrier damage claim. A quick photo of the item alongside the packed box is enough. See the Returns & Disputes section for how this evidence is used."
    />
    <TipItem
      title="Tracking is automatic — but only for platform labels"
      body="When you buy a label through Artyssn, the tracking number is shared with the customer and attached to the order automatically. The order status updates to 'Delivered' when the carrier confirms delivery — this is what triggers your payout countdown. Labels purchased outside the platform are not tracked by Artyssn and will not trigger delivery confirmation or payout release."
    />
    <TipItem
      title="Branded packaging"
      body="A handwritten note, tissue paper, or a sticker with your logo turns a box into an experience. Customers share unboxing moments — this is free marketing."
    />
  </div>
);

const SEOGuide = () => (
  <div className="space-y-4">
    <p className="text-base text-gray-500 mb-2">
      SEO (Search Engine Optimization) helps customers find your items when they search Google or browse Artyssn. The listing assistant is built with these principles in mind — but understanding them helps you edit and improve what it generates.
    </p>
    <TipItem
      title="Think like a buyer, not a maker"
      body='What would someone type to find your item? "Handmade ceramic mug" or "hand-thrown stoneware tumbler" are more searchable than creative names like "Morning Vessel No. 3". The assistant leads titles with the most searchable phrase — keep that when you edit.'
    />
    <TipItem
      title="Your title is your most valuable real estate"
      body="Front-load the primary keyword — material and item type first, then distinguishing details. Example: 'Hand-thrown stoneware coffee mug — teal ombre glaze, 12 oz'. Google weighs the first words most heavily."
    />
    <TipItem
      title="Descriptions should be specific, not poetic"
      body="Vague praise like 'beautiful' or 'stunning' doesn't help search rankings — specific details do. Material, technique, dimensions, color, and use case are exactly what buyers search for and what search engines reward. The assistant puts the primary keyword in the first sentence by design."
    />
    <TipItem
      title="Tags: use phrases, not just words"
      body="'Handmade ceramic mug' outperforms 'ceramic' alone. The assistant generates a mix of item phrases, material and technique terms, style descriptors, and gift occasion phrases — e.g. 'housewarming gift', 'pottery lover gift'. These gift searches drive a significant share of handmade marketplace traffic."
    />
    <TipItem
      title="Category matters"
      body="Choose the most specific category available. It helps customers browsing by category find you even if they're not searching by keyword."
    />
    <TipItem
      title="Fresh listings perform better"
      body="New listings get a visibility boost. If an item isn't selling, try refreshing the photos and rewriting the description before marking it inactive."
    />
  </div>
);

const ReturnsGuide = () => (
  <div className="space-y-4">
    <p className="text-base text-gray-500">
      Artyssn handles return logistics automatically — customers request a prepaid label from their order page without involving you. Here's what the process looks like from your side and how to protect yourself.
    </p>
    <TipItem
      title="What happens when a customer requests a return"
      body="A prepaid return shipping label is generated and sent to the customer automatically. Your order status changes to 'Return Requested' in the Orders tab. For standard returns, the label cost is deducted from the customer's refund — not your payout."
    />
    <TipItem
      title="Carrier damage claims"
      body="If a customer selects 'Damaged in transit,' they receive a full refund and a carrier claim flag is added to the order. The claim is filed against the original outbound shipment — since Artyssn purchased that label on your behalf through EasyPost, we file the claim with the carrier. Contact support@artyssn.com and reference your order ID; we'll initiate it using the shipment record. Photos of the packed item before shipping are the most useful thing you can provide."
    />
    <TipItem
      title="Record the condition when the item arrives back"
      body="Once the returned item lands, you'll see a 'Record Return Condition' prompt in your Orders tab. It's recommended, not required. Select whether the item arrived as expected, returned damaged, or not as described, and optionally attach a photo. This is your primary protection if the customer's stated reason doesn't match what you receive."
    />
    <TipItem
      title="How to file a dispute"
      body="If the returned item is in a condition inconsistent with the customer's reason — for example, it arrived damaged when the customer said 'changed my mind' — select a disputed condition in your report. The customer's refund is paused and our admin team reviews both sides, including any photos, before issuing a decision."
    />
    <TipItem
      title="Your strongest evidence is always a pre-ship photo"
      body="A photo taken right before packing — showing the item undamaged — is the clearest way to demonstrate the item left your hands in good condition. Pair it with a photo of the return as received and you have a documented before-and-after. See the Shipping Guide for more on this habit."
    />
    <div className="bg-[#EEF5F8] border border-[#C8DFE8] rounded-lg p-4 text-sm text-[#1A4A5C] mt-2">
      For questions about a specific return, open the order in your Orders tab or contact{" "}
      <a href="mailto:support@artyssn.com" className="text-[#4A90A4] underline">support@artyssn.com</a>.
    </div>
  </div>
);

const PayoutsGuide = () => (
  <div className="space-y-2">
    <p className="text-sm text-gray-500 mb-4">
      Understanding each step from a customer's purchase to money in your bank account.
    </p>

    <TipItem
      title="The 7-day hold — what it's for"
      body="Once an order is marked delivered, there's a 7-day waiting period before your payout is released. This protects buyers — it gives them time to notice a problem and request a return before you're paid, which keeps the marketplace trustworthy for everyone. After 7 days with no return, your payout is automatically released to your Stripe account."
    />

    <TipItem
      title="Your money lands in your Stripe Connect account first"
      body="When your payout is released, it transfers directly to your own Stripe Connect account — not your bank account yet. This transfer itself has no additional fee; the only processing fee in the whole chain was the one taken from the customer's original payment. From your Stripe Connect account, you choose how and when to move the money to your bank."
    />

    <TipItem
      title="Standard payout — free, 2 business days"
      body="By default, Stripe automatically deposits your Connect balance to your linked bank account on a rolling schedule (typically every 2 business days). This is free — no fee, no action needed from you. For most artists, this is the right default."
    />

    <TipItem
      title="Instant Payout — fast, small fee"
      body="If you need funds sooner — covering a materials purchase, an unexpected expense — Stripe offers Instant Payout, which moves money to a linked debit card within minutes instead of days. This typically costs around 1% of the payout amount. It's entirely your choice whether to use it; Artyssn doesn't require or encourage either option, and the fee (if you choose Instant) goes to Stripe, not to Artyssn."
    />

    <TipItem
      title="Where to manage your payout settings"
      body="Your Stripe Connect dashboard (accessible from a link in your Artist Dashboard once connected) is where you set your payout schedule, link or change your bank account, and choose standard vs. instant payouts on a case-by-case basis. Artyssn doesn't control these settings — they belong entirely to your own Stripe account."
    />

    <TipItem
      title="What's deducted before your payout"
      body="Your payout amount is the order total minus Artyssn's 10% platform fee minus your actual shipping label cost for your items. When you generate a label through Artyssn, we pay the carrier for it immediately so your customer's order can ship right away — the amount deducted from your payout is exactly that cost, with no markup added. Each artist ships independently, so only your own label costs are ever deducted from your payout — you're never charged for another artist's shipping. The Stripe processing fee on the customer's original payment is taken before the money reaches Artyssn's balance and is not passed on to you as a separate deduction."
    />

    <TipItem
      title="Why all shipping goes through EasyPost"
      body="Artyssn does not profit from shipping. The amount deducted from your payout for a label is exactly what we pay the carrier — no markup. On top of that, shipping through Artyssn's EasyPost integration gets you real savings over buying postage yourself: commercial/API shipping rates are meaningfully cheaper than retail post office prices, commonly 15–60% off depending on carrier and service, with no volume minimums or contracts required. This is part of why all shipping goes through EasyPost rather than self-fulfillment."
    />
  </div>
);

const AIGuide = () => {
  return (
    <div className="space-y-5">
      <p className="text-base text-gray-500">
        Artyssn uses AI in two specific places to help artists save time. Here's exactly what it does — and what it doesn't.
      </p>

      <div className="space-y-4">
        <TipItem
          title="Listing assistant — built for search"
          body="When you upload a photo, the assistant generates a title, description, category, and tags. It's specifically trained to write for search — titles lead with the most searchable phrase (material + item type), descriptions open with the primary keyword and include specific details like dimensions and use case, and tags mix item phrases, techniques, style terms, and gift occasions. Everything is a starting point — review and edit before anything goes live."
        />
        <TipItem
          title="Why it produces better tags than most sellers write"
          body="Gift and occasion searches — 'housewarming gift', 'pottery lover gift', 'unique birthday gift' — drive a significant share of handmade marketplace traffic. Most sellers don't think to include them. The assistant does. Keep these tags even if they feel obvious."
        />
      </div>

      <div className="bg-[#F1F8E9] border border-green-200 rounded-lg p-4 flex gap-3">
        <Leaf size={18} className="text-green-700 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-green-800">Carbon offsets for AI use</p>
          <p className="text-xs text-green-700 mt-1 leading-relaxed">
            AI use has a real energy footprint. So every time the listing assistant generates a title, description, or tags, Artyssn tracks it and purchases carbon offsets to account for the emissions used on the platform. It's not a perfect solution, but it's one we take seriously while working toward lower-impact alternatives.
          </p>
        </div>
      </div>
    </div>
  );
};

const SectionHeader = ({ icon: Icon, label }: { icon: React.ElementType; label: string }) => (
  <div className="flex items-center gap-2 mb-3 mt-5 first:mt-0">
    <Icon size={16} className="text-[#4A90A4] flex-shrink-0" />
    <p className="text-base font-semibold text-gray-800">{label}</p>
    <div className="flex-1 h-px bg-gray-100" />
  </div>
);

const EditingToolsGuide = () => (
  <div className="space-y-1">
    <p className="text-base text-gray-500 mb-4">
      These tools are built directly into your listing workflow — no third-party apps or software needed. They're designed to save time and raise the quality of how your work is presented.
    </p>

    {/* Image Editor */}
    <SectionHeader icon={ImageIcon} label="Image Editor" />
    <TipItem
      title="How to open it"
      body="When adding or editing a listing, upload a photo and click the pencil icon that appears on the image thumbnail. The editor opens as a full overlay directly in the form."
    />
    <TipItem
      title="Crop & reframe"
      body="Drag the crop handles to reframe your shot without leaving the listing form. Useful if you photographed with extra background space or want to highlight a specific area."
    />
    <TipItem
      title="Brightness, contrast & saturation"
      body="Adjust lighting and color with three sliders. These are the most impactful quick edits — a slightly brighter, higher-contrast photo looks more professional in search results and on your shop page."
    />
    <TipItem
      title="Temperature"
      body="Shift the color cast warmer (orange) or cooler (blue) with a single slider. Useful for correcting photos shot under yellow indoor lighting (push cooler) or flat overcast light (push warmer) so your item's true color reads accurately."
    />
    <TipItem
      title="Vignette"
      body="Adds a subtle darkening around the edges of the photo, which draws the eye toward the center — particularly effective for close-up detail shots."
    />
    <TipItem
      title="AI background removal"
      body="Click 'Remove Background' to strip the background from your photo using AI. Works best on items photographed against a plain surface. The result is a transparent-background PNG — clean and professional, especially for jewelry, small crafts, and flat lay items."
    />
    <TipItem
      title="Photo order"
      body="Drag photos to reorder them after upload. The first image is your primary listing photo — it's what customers see in search results, on your shop page, and when sharing. Put your best shot first."
    />
    <TipItem
      title="Automatic compression"
      body="Every image is automatically compressed before upload — large phone camera files are resized and re-encoded to reduce storage and load time. This happens invisibly and has no visible effect on quality at normal display sizes."
    />
    <TipItem
      title="Copy settings across photos"
      body="After editing your first photo in a listing, the editor remembers the adjustments you applied. When you open any subsequent image, a 'Copy settings from last photo' button appears at the top of the sliders — it copies brightness, contrast, saturation, temperature, vignette, and rotation from the previous edit. Crop and background removal are not copied since those are usually image-specific."
    />

    {/* Video Trimmer */}
    <SectionHeader icon={Film} label="Video Trimmer" />
    <TipItem
      title="How to add a video"
      body="In the listing form, scroll to the Video section and click the video upload area. A trim tool opens automatically once the video loads."
    />
    <TipItem
      title="Shoot in 1080p, not 4K"
      body="Source videos over 50MB are rejected before the trim tool opens. Most phones default to 4K recording, which produces far larger files for the same clip length without looking any better at the sizes buyers view video on the site. Switch your camera to 1080p (sometimes labeled 'Full HD') before recording — it keeps files well under the limit and looks just as sharp in the listing."
    />
    <TipItem
      title="Selecting your clip"
      body="Drag the two handles on the timeline to set your start and end points. The selection is locked to a maximum of 20 seconds. Click the play button in the preview area to watch the selected clip loop so you can audition it before confirming."
    />
    <TipItem
      title="Audio is always removed"
      body="Product videos on Artyssn are stored without audio. This is handled automatically when you confirm your clip — no action needed on your part. Background music, ambient noise, and incidental conversation are all stripped before upload."
    />
    <TipItem
      title="What makes a good 20-second product video"
      body="Show the item being held or used, rotate it slowly to reveal all sides, and end on a clean static shot. Good lighting matters as much as it does for photos. Avoid shaky handheld movement — prop your phone or use a mini tripod for a steady result."
    />

  </div>
);

const StoryCreatorGuide = () => (
  <div className="space-y-1">
    <p className="text-base text-gray-500 mb-4">
      Stories give buyers context photos alone can't — your process, materials, or the piece's backstory. Build one in the Story Library, then attach it to any listing.
    </p>

    <SectionHeader icon={ScrollText} label="Building a story" />
    <TipItem
      title="How to create one"
      body="Go to Story Library and click 'New Story'. Give it a title, pick a story type, then build the body out of blocks — add, reorder by dragging, and remove them as you go."
    />
    <TipItem
      title="Block types"
      body="Text for narrative paragraphs, Image for photos (with full-width, contained, or side-by-side-with-text layouts), Step for numbered how-it's-made sequences, Pull quote for a highlighted line, Divider for a visual section break, and Video for short clips. Mix and match — most stories use two or three block types."
    />
    <TipItem
      title="Drafts vs. published"
      body="New stories start as drafts, visible only to you. Toggle Published when it's ready — only published stories appear on your bio page and on any listing they're attached to. You can attach a draft story to a listing ahead of time; it just won't show to buyers until you publish it."
    />
    <TipItem
      title="Apply a story to multiple listings at once"
      body="Click the tag icon on any story card to open 'Apply to items' — a checklist of all your listings, pre-checked wherever the story's already attached. Search to narrow it down (e.g. everything made from the same batch of maple), check off the ones this story applies to, and save. Uncheck an already-attached listing to remove the story from it instead — nothing else you don't touch is affected. If the story's still a draft, you'll get a reminder with a one-click Publish option once you save."
    />

    <SectionHeader icon={Film} label="Adding video to a story" />
    <TipItem
      title="How it works"
      body="Add a Video block and click it to choose a file. A trim tool opens automatically — drag the handles to select up to 30 seconds of footage before it uploads."
    />
    <TipItem
      title="Audio stays — you control it"
      body="Unlike product listing videos, story videos keep their audio. Use the volume slider in the trim tool to lower the level or mute it completely before confirming, and preview the result by playing the clip right there in the dialog."
    />
    <TipItem
      title="Up to 3 videos per story"
      body="Once a story has three video blocks, the '+ Video' option disables until you remove one. Photos and other block types aren't affected by this limit."
    />
    <TipItem
      title="Source file limit"
      body="The video you select must be under 50MB before trimming. If your phone shoots in 4K, switch to 1080p first — it produces a much smaller file for the same clip length and looks identical at the sizes buyers view it."
    />
  </div>
);

const ListingGuide = () => (
  <div className="space-y-2">
    <p className="text-base text-gray-500 mb-4">
      A well-filled listing sells. Here's what each field is for, plus shortcuts to save time as your shop grows.
    </p>
    <TipItem
      title="Listing assistant — choosing your best photos"
      body="You can select up to 5 photos for the assistant to analyze when generating your title, description, tags, and category. More isn't always better — pick photos that actually add information: a clear, well-lit main shot; a close-up showing texture, glaze, or craftsmanship detail; a different angle (back, interior, or side); and a scale reference next to a common object if size isn't obvious from the main shot. Skip duplicate angles, blurry photos, or heavily filtered images that shift the true color — the assistant describes what it sees, so inaccurate photos lead to inaccurate copy you'll have to fix by hand."
    />
    <TipItem
      title="Title — lead with what it is"
      body="Put the most searchable phrase first: material and item type before anything else. 'Hand-thrown stoneware coffee mug — teal ombre glaze, 12 oz' outperforms 'Morning Vessel No. 3' in search. Aim for 60–80 characters. The listing assistant writes titles this way by default — if you use it, keep the structure when you edit."
    />
    <TipItem
      title="Description — specific details over poetic language"
      body="Buyers need to know: what it's made of, how it was made, its dimensions, what it's used for, and anything notable about this specific piece. Vague phrases like 'beautiful' and 'stunning' don't help search rankings — 'food-safe glaze, dishwasher safe, holds 12 oz' does. Open with the primary keyword since search engines weight the first sentence heavily."
    />
    <TipItem
      title="Category — choose the most specific one available"
      body="Category affects both how Artyssn surfaces your listing to browsing customers and how it ranks in filtered searches. If multiple categories apply, pick the one that most specifically describes what the item is, not what it's made of. A ceramic vase is 'Home Décor → Vessels', not just 'Ceramics & Pottery'. The assistant picks a category from your selected photos — accept it or override with the dropdown."
    />
    <TipItem
      title="Tags — think like a gift buyer"
      body="Include the obvious phrases (item type, material, color) but don't skip gift and occasion searches — 'housewarming gift', 'pottery lover gift', 'unique birthday gift' drive significant traffic on handmade platforms. Most sellers forget these. Aim for 8–12 tags. The assistant generates a balanced mix automatically."
    />
    <TipItem
      title="Tax category — what it means and why it matters"
      body="Under US marketplace facilitator laws, Artyssn collects and remits sales tax on your behalf — you don't file or pay it yourself for orders through the platform. The tax category tells Artyssn what kind of product it is so the correct rate is applied. Some categories are tax-exempt in certain states: clothing is exempt in New York, Pennsylvania, Minnesota, and several others, which means a lower checkout total for buyers there. Getting the category right doesn't affect your payout — it only determines what your buyer pays. If you're unsure, 'General / Other' is always a safe default. The assistant will suggest a category based on your selected photos."
    />
    <TipItem
      title="Price — don't forget the platform fee"
      body="Artyssn takes a 10% platform fee on each sale, calculated on your full listed price. Use the Pricing Calculator in this guide to find a price that covers your materials, time, and overhead while earning a fair profit after the fee."
    />
    <TipItem
      title="Sales — one item or your whole shop"
      body="To discount one item, select Edit on it in your Listings page, enter a whole-number percent off (1–90), and optionally choose the last day of the sale. To discount everything, use Store-wide Sale at the top of your Listings page; add-ons are not included. The two discounts stack, one after the other: 20% off an item during a 10% store sale is 28% off in total. Shoppers see the original price crossed out beside the sale price, and if an item or store-wide sale has an end date, the item’s page shows it. A store-wide sale or buy one, get one deal also appears on your shop’s banner, with its end date if it has one. You can write your own banner message (up to 80 characters) on the same card; if you change the percent, check that your message still matches. The 10% platform fee is calculated on the discounted price they pay. Without an end date, a sale runs until you turn it off."
    />
    <TipItem
      title="Buy one, get one deals"
      body="To offer a second item at a discount, use Buy One, Get One at the top of your Listings page. Choose a percent off (100 makes the second item free) and optionally the last day. The shopper’s two items must both be from your shop (two of the same item counts), and the lower-priced one is discounted. It applies once per pair, so four items earn two discounts: the two most expensive are paired, then the next two. It does not combine with item or store-wide sales; the shopper gets whichever saves more. Add-ons are excluded. The 10% platform fee is calculated on what the shopper pays. If a shopper cancels one item of a pair before it ships, the other returns to its normal price and their refund is reduced to match."
    />
    <TipItem
      title="Free shipping — use the estimator before deciding"
      body="Offering free shipping can increase views and conversions since customers see one final price with no checkout surprises. If you turn it on, build your typical shipping cost into your item price — the Artyssn platform fee (10%) applies to your full listed price, so the shipping cost you absorb is also subject to the fee. Use the Shipping Estimator in the Shipping Guide to get real carrier rates for your item's packed dimensions before you decide. The one-click national average gives you a ballpark across five U.S. regions; for more precision, try a few destination zip codes that bracket your typical buyers — shipping from New Hampshire to California costs more than shipping within New England."
    />
    <TipItem
      title="Quantity — set it accurately"
      body="Quantity reflects how many of this exact item you have available. When an order is placed, the quantity decrements automatically. If you make items to order rather than keeping stock, set quantity to 1 and relist after each sale, or use a higher number only if you can genuinely fulfill that many identical orders."
    />
    <TipItem
      title="Listing status — published, unpublished, or sold"
      body="On your Listings page, select Edit on an item, scroll to Listing Status, and choose Published to offer it for sale, Unpublished to remove it from your shop, or Sold for a piece sold elsewhere. Save your changes. Sold work remains in your published shop's Sold Work section and may appear in Recently Sold, but customers cannot purchase it. Marking a listing Sold sets its entire available quantity to zero, so use it only when none remain. It does not create an Artyssn order. To sell the item again, edit it, choose Published, enter the available quantity, and save."
    />
    <TipItem
      title="Weight and dimensions — this is what customers pay for shipping"
      body="These fields drive the real carrier rates Artyssn calculates at checkout. Always enter packed dimensions — the box the item ships in, not the bare item — and packed weight including all packaging. Numbers that are too low mean you get undercharged and absorb the gap; too high and customers see inflated rates that hurt conversions. Weigh a representative packed order once and use those numbers as your default. See the Shipping Guide for an estimator to verify rates before you publish."
    />
    <TipItem
      title="Images — first photo is the most important"
      body="The first image is your cover — it appears in search results, on your shop page, when a link is shared, and in social previews. Put your best, cleanest photo first. You have up to 10 slots — use them. Items with more photos get significantly more views. If you're photographing multiple shots of the same item with consistent lighting, edit the first photo and then use 'Copy settings from last photo' in the editor to apply the same brightness, contrast, and saturation to each subsequent shot in one click. See the Image & Video Editing section for the full editor guide."
    />

    <SectionHeader icon={Tag} label="Shortcuts & Time-Savers" />

    <TipItem
      title="Duplicate a listing for variations"
      body="If you make the same item in different colors, sizes, or glazes, you don't need to start each listing from scratch. In your Listings page, click the copy icon on any listing to open a pre-filled Create Listing form with that listing's title, description, price, dimensions, category, and photos already loaded. Change what's different — title, photos, price — and save as a new listing. Stories are not copied automatically since different variations may warrant different stories."
    />
    <TipItem
      title="Attach stories to your listings"
      body="In the listing form, scroll to 'Attach Stories' to connect published stories from your Story Library. You can filter by story type and search by title — useful once your library grows. Stories appear as an accordion section on your product page, giving buyers the context that photos alone can't provide. Only published stories are shown to customers; drafts are visible to you in the selector but won't appear on the product page."
    />
    <TipItem
      title="Applying one story to several listings at once"
      body="Attaching stories one listing at a time works fine for a single item, but if the same story applies to several — say, a source story for a whole batch of maple bowls — it's faster from the other direction: go to Story Library, click the tag icon on that story, and check off every listing it applies to in one pass. See the Story Creator guide for details."
    />
    <TipItem
      title="Draft auto-save"
      body="The listing form auto-saves your draft as you type. If you close the browser or navigate away mid-form, your progress is saved locally and restores automatically the next time you open Create Listing. One draft is saved at a time per account."
    />
  </div>
);

// Main page
const ArtistToolsPage = () => {
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [contentUsageOpen, setContentUsageOpen] = useState(false);

  // Auto-expand and scroll to a section when arriving via a hash link (e.g. /artist/tools#shipping)
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash) {
      setOpenSection(hash);
      // Let the DOM expand before scrolling so the element has its full height
      setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }, []);

  const sections: AccordionSection[] = [
    {
      id: "listing-guide",
      icon: Tag,
      title: "Creating & Managing Listings",
      description: "Field guide, shortcuts, and time-savers for your listing workflow",
      content: <ListingGuide />,
    },
    {
      id: "editing-tools",
      icon: Layers,
      title: "Image & Video Editing",
      description: "Built-in tools for editing photos and video in your listing workflow",
      content: <EditingToolsGuide />,
    },
    {
      id: "story-creator",
      icon: ScrollText,
      title: "Story Creator",
      description: "Build stories from blocks, including trimmed video with adjustable audio",
      content: <StoryCreatorGuide />,
    },
    {
      id: "photography",
      icon: Camera,
      title: "Photography Tips",
      description: "Shoot professional photos with your phone",
      content: <PhotographyGuide />,
    },
    {
      id: "seo",
      icon: Search,
      title: "Getting Found (SEO)",
      description: "Write listings that show up in search",
      content: <SEOGuide />,
    },
    {
      id: "shipping",
      icon: Truck,
      title: "Shipping Guide",
      description: "Pack, price, and ship your work safely",
      content: <ShippingGuide />,
    },
    {
      id: "payouts",
      icon: Wallet,
      title: "How You Get Paid",
      description: "From sale to your bank account — the full payout journey",
      content: <PayoutsGuide />,
    },
    {
      id: "returns",
      icon: RotateCcw,
      title: "Returns & Disputes",
      description: "What to do when a customer returns an item",
      content: <ReturnsGuide />,
    },
    {
      id: "pricing",
      icon: Calculator,
      title: "Pricing Calculator",
      description: "Find the right price for your work",
      content: <PricingCalculator />,
    },
    {
      id: "ai",
      icon: Sparkles,
      title: "AI on Artyssn",
      description: "How we use AI and our carbon offset commitment",
      content: <AIGuide />,
    },
    {
      id: "tax",
      icon: FileText,
      title: "Tax Guidance",
      description: "What to know about self-employment and deductions",
      content: <TaxGuide />,
    },
  ];

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-3xl">

          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-[#4A90A4]">Artist Tools</h1>
            <p className="text-gray-700 mt-1">
              Resources to help you price, photograph, ship, and grow your shop.
            </p>
          </div>

          {/* Accordion sections */}
          <div className="space-y-3">
            {sections.map((section) => (
              <AccordionItem
                key={section.id}
                section={section}
                isOpen={openSection === section.id}
                onToggle={() =>
                  setOpenSection(openSection === section.id ? null : section.id)
                }
              />
            ))}

            {/* Seller Agreement card */}
            <Link
              to="/artist/agreement"
              className="flex items-center justify-between bg-white rounded-lg shadow-sm p-5 hover:bg-gray-50 transition-colors group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-[#D1E8E2] flex items-center justify-center flex-shrink-0">
                  <ScrollText size={20} className="text-[#4A90A4]" />
                </div>
                <div>
                  <p className="font-semibold text-gray-800">Artist Agreement & Seller Standards</p>
                  <p className="text-sm text-gray-500">Platform rules, prohibited items, fees, and account policies</p>
                </div>
              </div>
              <ExternalLink size={16} className="text-gray-300 group-hover:text-[#4A90A4] transition-colors flex-shrink-0 ml-4" />
            </Link>

            {/* Content use transparency */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              <button
                className="w-full flex items-start justify-between gap-4 p-6 text-left hover:bg-gray-50 transition-colors"
                onClick={() => setContentUsageOpen((v) => !v)}
              >
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 rounded-lg bg-[#EEF5F8] flex items-center justify-center flex-shrink-0">
                    <Eye size={15} className="text-[#4A90A4]" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-gray-800 mb-1">
                      How your content is used on Artyssn
                    </h3>
                    <p className="text-sm text-gray-500 leading-relaxed">
                      We believe you should know exactly how your work appears across the platform.
                    </p>
                  </div>
                </div>
                <div className="flex-shrink-0 mt-1">
                  {contentUsageOpen ? (
                    <ChevronUp size={18} className="text-gray-600" />
                  ) : (
                    <ChevronDown size={18} className="text-gray-600" />
                  )}
                </div>
              </button>

              {contentUsageOpen && (
                <div className="px-6 pb-6 space-y-4 pl-12">
                  {[
                    {
                      label: "Listing images",
                      body: "Your listing photos appear in browse pages, search results, category pages, and the homepage. When your shop is published, a listing image may also appear on the login page as a clickable link that takes visitors directly to that product — helping new customers discover your work.",
                    },
                    {
                      label: "Hero images",
                      body: "Images from your listings, bio, or stories may be manually selected by Artyssn to feature as full-width hero images on the landing page. These images are chosen because they represent the quality and character of handmade work on Artyssn. A subtle photo credit linking to your shop appears on the hero when your image is featured.",
                      action: { label: "Manage this preference →", path: "/artist/dashboard" },
                    },
                    {
                      label: "Profile photo & bio",
                      body: "Your profile photo and bio appear on your public artist page and may appear in featured artist sections on the homepage and browse pages.",
                    },
                    {
                      label: "Stories",
                      body: "Published stories appear on your bio page and story detail pages. Story cover images may appear in story browse surfaces and may be selected for platform hero use as described above.",
                    },
                    {
                      label: "What we don't do",
                      body: "Artyssn does not sell your content, share it with third-party advertisers, or use it for any purpose outside the Artyssn marketplace. You retain full ownership of everything you create.",
                    },
                  ].map(({ label, body, action }: { label: string; body: string; action?: { label: string; path: string } }) => (
                    <div key={label}>
                      <p className="text-sm font-semibold text-gray-700 mb-0.5">{label}</p>
                      <p className="text-sm text-gray-500 leading-relaxed">{body}</p>
                      {action && (
                        <Link to={action.path} className="text-xs text-[#4A90A4] hover:underline mt-1 inline-block">
                          {action.label}
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistToolsPage;


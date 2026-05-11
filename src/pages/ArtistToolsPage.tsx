import React, { useState, useEffect } from "react";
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
} from "lucide-react";

// Pricing Calculator
const PricingCalculator = () => {
  const [materialCost, setMaterialCost] = useState("");
  const [timeHours, setTimeHours] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [overhead, setOverhead] = useState("");
  const [margin, setMargin] = useState("30");

  const materials = parseFloat(materialCost) || 0;
  const labor = (parseFloat(timeHours) || 0) * (parseFloat(hourlyRate) || 0);
  const overheadCost = parseFloat(overhead) || 0;
  const marginPct = parseFloat(margin) || 0;

  const baseCost = materials + labor + overheadCost;
  const platformFee = baseCost * 0.15;
  const suggestedPrice = baseCost / (1 - marginPct / 100);
  const yourProfit = suggestedPrice - baseCost - platformFee;

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-500">
        Enter your costs below to find a price that covers expenses and earns you a fair profit.
        Artyssn takes a 15% platform fee on each sale.
      </p>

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
            />
            <p className="text-xs text-gray-400">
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
            />
            <p className="text-xs text-gray-400">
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
            />
            <p className="text-xs text-gray-400">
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
              <span className="text-gray-500">Platform fee (15%)</span>
              <span className="text-gray-500">-${platformFee.toFixed(2)}</span>
            </div>
          </div>

          <div className="bg-[#19747E] rounded-lg p-4 text-white">
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm text-white/80">Suggested price</span>
              <span className="text-2xl font-bold">
                ${suggestedPrice > 0 ? suggestedPrice.toFixed(2) : "0.00"}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-white/70">Your profit per sale</span>
              <span className={yourProfit >= 0 ? "text-white" : "text-red-300"}>
                ${yourProfit > 0 ? yourProfit.toFixed(2) : "0.00"}
              </span>
            </div>
          </div>

          <p className="text-xs text-gray-400">
            This is a guide — factor in your market, comparable items, and perceived value.
            Handmade goods often command a premium over mass-produced alternatives.
          </p>
        </div>
      </div>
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
    <div className="bg-white rounded-lg shadow-sm overflow-hidden">
      <button
        className="w-full flex items-center justify-between p-5 text-left hover:bg-gray-50 transition-colors"
        onClick={onToggle}
      >
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-[#D1E8E2] flex items-center justify-center flex-shrink-0">
            <Icon size={20} className="text-[#19747E]" />
          </div>
          <div>
            <p className="font-semibold text-gray-800">{section.title}</p>
            <p className="text-sm text-gray-700">{section.description}</p>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp size={18} className="text-gray-400 flex-shrink-0 ml-4" />
        ) : (
          <ChevronDown size={18} className="text-gray-400 flex-shrink-0 ml-4" />
        )}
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
    <div className="w-1.5 h-1.5 rounded-full bg-[#19747E] mt-2 flex-shrink-0" />
    <div>
      <p className="text-sm font-medium text-gray-800">{title}</p>
      <p className="text-sm text-gray-700 leading-relaxed">{body}</p>
    </div>
  </div>
);

const PhotographyGuide = () => (
  <div className="space-y-2">
    <p className="text-sm text-gray-500 mb-4">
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
      body="Every listing image has an editor built in. You can crop and reframe, adjust brightness and contrast, add a vignette to draw focus to your work, remove the background with AI, and reorder your photos. No external software needed — it's all in the Add Listing form when you upload a photo."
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
      title="You're self-employed"
      body="Income from selling on Artyssn is self-employment income in most jurisdictions. You're responsible for reporting it and paying applicable taxes."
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
      title="Sales tax"
      body="Depending on where you and your customers are located, you may need to collect and remit sales tax. Rules vary significantly by region."
    />
    <TipItem
      title="Track everything in a spreadsheet"
      body="Income, expenses, and mileage if you travel for craft fairs. The Artist Tools cost tracker (coming soon) will help with this."
    />
    
    <a
      href="https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-sm text-[#19747E] hover:underline mt-2"
    >
      IRS Self-Employment Tax Center <ExternalLink size={13} />
    </a>
  </div>
);

const ShippingGuide = () => (
  <div className="space-y-4">
    <TipItem
      title="Choose the right carrier"
      body="USPS is often best for small, lightweight items. UPS and FedEx are competitive for heavier packages. Compare rates before committing — they vary significantly by weight and destination."
    />
    <TipItem
      title="Pack for the worst case"
      body="Your item will be thrown, stacked, and dropped. Double-box fragile items. Use at least 2 inches of padding on all sides. Ceramic and glass should be wrapped individually and nested in packing peanuts or crumpled paper."
    />
    <TipItem
      title="Weigh your packed boxes"
      body="Shipping costs are calculated on packed weight, not item weight. Weigh a representative packed order so your shipping price covers actual costs."
    />
    <TipItem
      title="Buy postage online"
      body="USPS, UPS, and FedEx all offer discounts for postage purchased online vs at the counter. Pirateship.com offers particularly competitive USPS and UPS rates for small sellers."
    />
    <TipItem
      title="Always use tracking"
      body="Include tracking on every shipment. It protects you if a customer claims non-delivery and gives customers peace of mind."
    />
    <TipItem
      title="Branded packaging"
      body="A handwritten note, tissue paper, or a sticker with your logo turns a box into an experience. Customers share unboxing moments — this is free marketing."
    />
  </div>
);

const SEOGuide = () => (
  <div className="space-y-4">
    <p className="text-sm text-gray-500 mb-2">
      SEO (Search Engine Optimization) helps customers find your items when they search Google or browse Artyssn. The AI listing assistant is built with these principles in mind — but understanding them helps you edit and improve what it generates.
    </p>
    <TipItem
      title="Think like a buyer, not a maker"
      body='What would someone type to find your item? "Handmade ceramic mug" or "hand-thrown stoneware tumbler" are more searchable than creative names like "Morning Vessel No. 3". The AI leads titles with the most searchable phrase — keep that when you edit.'
    />
    <TipItem
      title="Your title is your most valuable real estate"
      body="Front-load the primary keyword — material and item type first, then distinguishing details. Example: 'Hand-thrown stoneware coffee mug — teal ombre glaze, 12 oz'. Google weighs the first words most heavily."
    />
    <TipItem
      title="Descriptions should be specific, not poetic"
      body="Vague praise like 'beautiful' or 'stunning' doesn't help search rankings — specific details do. Material, technique, dimensions, color, and use case are exactly what buyers search for and what search engines reward. The AI puts the primary keyword in the first sentence by design."
    />
    <TipItem
      title="Tags: use phrases, not just words"
      body="'Handmade ceramic mug' outperforms 'ceramic' alone. The AI generates a mix of item phrases, material and technique terms, style descriptors, and gift occasion phrases — e.g. 'housewarming gift', 'pottery lover gift'. These gift searches drive a significant share of handmade marketplace traffic."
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

const AIGuide = () => {
  const { user } = useAuthStore();
  const [usageCount, setUsageCount] = useState<number | null>(null);
  const [totalGrams, setTotalGrams] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("ai_usage")
      .select("estimated_grams_co2")
      .eq("artist_id", user.id)
      .then(({ data }) => {
        if (data) {
          setUsageCount(data.length);
          setTotalGrams(data.reduce((sum, r) => sum + Number(r.estimated_grams_co2), 0));
        }
      });
  }, [user]);

  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-500">
        Artyssn uses AI in two specific places to help artists save time. Here's exactly what it does — and what it doesn't.
      </p>

      <div className="space-y-4">
        <TipItem
          title="Listing assistant — built for search"
          body="When you upload a photo, the AI generates a title, description, category, and tags. It's specifically trained to write for search — titles lead with the most searchable phrase (material + item type), descriptions open with the primary keyword and include specific details like dimensions and use case, and tags mix item phrases, techniques, style terms, and gift occasions. Everything is a starting point — review and edit before anything goes live."
        />
        <TipItem
          title="Why it produces better tags than most sellers write"
          body="Gift and occasion searches — 'housewarming gift', 'pottery lover gift', 'unique birthday gift' — drive a significant share of handmade marketplace traffic. Most sellers don't think to include them. The AI does. Keep these tags even if they feel obvious."
        />
        <TipItem
          title="Background removal"
          body="The image editor includes AI-powered background removal so you can present your work on a clean background without needing photo editing software. It changes how the photo looks, not what the product is."
        />
        <TipItem
          title="What AI doesn't do"
          body="AI doesn't decide what gets listed, how items are priced, or who sees what. It has no role in the making of any product sold here. Every item on Artyssn was made by a real person."
        />
      </div>

      {usageCount !== null && (
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <p className="text-sm font-medium text-gray-700 mb-3">Your AI usage</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-[#2E7D7A]">{usageCount}</p>
              <p className="text-xs text-gray-500 mt-0.5">AI assists used</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-[#2E7D7A]">{totalGrams?.toFixed(1)}g</p>
              <p className="text-xs text-gray-500 mt-0.5">estimated CO₂</p>
            </div>
          </div>
        </div>
      )}

      <div className="bg-[#F1F8E9] border border-green-200 rounded-lg p-4 flex gap-3">
        <Leaf size={18} className="text-green-700 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-green-800">Carbon offsets for AI use</p>
          <p className="text-xs text-green-700 mt-1 leading-relaxed">
            AI inference has a real energy footprint. Artyssn purchases verified carbon offsets to account for the emissions connected to AI features on the platform. It's not a perfect solution, but it's a commitment we take seriously while working toward lower-impact alternatives.
          </p>
        </div>
      </div>
    </div>
  );
};

// Main page
const ArtistToolsPage = () => {
  const [openSection, setOpenSection] = useState<string | null>(null);

  const sections: AccordionSection[] = [
    {
      id: "pricing",
      icon: Calculator,
      title: "Pricing Calculator",
      description: "Find the right price for your work",
      content: <PricingCalculator />,
    },
    {
      id: "photography",
      icon: Camera,
      title: "Photography Tips",
      description: "Shoot professional photos with your phone",
      content: <PhotographyGuide />,
    },
    {
      id: "tax",
      icon: FileText,
      title: "Tax Guidance",
      description: "What to know about self-employment and deductions",
      content: <TaxGuide />,
    },
    {
      id: "shipping",
      icon: Truck,
      title: "Shipping Guide",
      description: "Pack, price, and ship your work safely",
      content: <ShippingGuide />,
    },
    {
      id: "seo",
      icon: Search,
      title: "Getting Found (SEO)",
      description: "Write listings that show up in search",
      content: <SEOGuide />,
    },
    {
      id: "ai",
      icon: Sparkles,
      title: "AI on Artyssn",
      description: "How we use AI and our carbon offset commitment",
      content: <AIGuide />,
    },
  ];

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-3xl">

          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-[#19747E]">Artist Tools</h1>
            <p className="text-gray-500 mt-1">
              Resources to help you price, photograph, ship, and grow your shop.
            </p>
          </div>

          {/* Coming soon banner */}
          <div className="bg-[#D1E8E2] border border-[#A9D6E5] rounded-lg p-4 mb-8 flex items-start gap-3">
            <Tag size={18} className="text-[#19747E] flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-[#19747E]">More tools coming soon</p>
              <p className="text-xs text-[#19747E]/80 mt-0.5">
                We're building a cost tracker, business profit calculator, and
                AI-assisted listing tool. Stay tuned!
              </p>
            </div>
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
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistToolsPage;

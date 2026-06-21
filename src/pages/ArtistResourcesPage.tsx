import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import {
  LayoutDashboard, ShoppingBag, Sparkles, BookOpen, Truck,
  BarChart2, MessageSquare, DollarSign, ArrowRight, Info,
} from "lucide-react";

const TOOLS = [
  {
    icon: LayoutDashboard,
    label: "Artist Dashboard",
    description: "Your home base — recent orders, quick stats, and shortcuts to every tool.",
    guide: "dashboard",
  },
  {
    icon: ShoppingBag,
    label: "Managing Listings",
    description: "Create, edit, and organise your items. Photos, dimensions, free shipping, and more.",
    guide: "listings",
  },
  {
    icon: Sparkles,
    label: "AI Listing Assistant",
    description: "Auto-fill your title, description, category, and tags from a single product photo.",
    guide: "ai-assistant",
  },
  {
    icon: BookOpen,
    label: "Artist Stories",
    description: "Write stories about your materials and process, then attach them to listings.",
    guide: "stories",
  },
  {
    icon: Truck,
    label: "Orders & Shipping",
    description: "Manage orders, buy labels through EasyPost, and send tracking notifications.",
    guide: "orders",
  },
  {
    icon: BarChart2,
    label: "Analytics",
    description: "Track views, sales, revenue, and your top-performing listings over time.",
    guide: "analytics",
  },
  {
    icon: MessageSquare,
    label: "Artist Forum",
    description: "Ask questions and share advice with other artists on the platform.",
    guide: "forum",
  },
  {
    icon: MessageSquare,
    label: "Messages",
    description: "Communicate directly with customers about orders and custom requests.",
    guide: "messages",
  },
  {
    icon: DollarSign,
    label: "Payouts & Earnings",
    description: "How your earnings are calculated, what fees apply, and how payouts work.",
    guide: "payouts",
  },
];

const ArtistResourcesPage = () => {
  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-5xl">

          <h1 className="text-3xl font-bold text-[#4A90A4] mb-2">Artist Resources</h1>
          <p className="text-gray-700 mb-10">
            Guides for every tool built into Artyssn — click any card to learn how it works.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TOOLS.map(({ icon: Icon, label, description, guide }) => (
              <Link
                key={guide}
                to={`/artist/resources/${guide}`}
                className="group bg-white rounded-xl border border-gray-100 p-5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col gap-3"
              >
                <div className="h-9 w-9 rounded-lg bg-[#EEF5F8] flex items-center justify-center">
                  <Icon className="h-4 w-4 text-[#4A90A4]" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm text-gray-800 mb-1">{label}</p>
                  <p className="text-xs text-gray-500 leading-relaxed">{description}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4A90A4] group-hover:underline">
                  Read guide <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            ))}
          </div>

          {/* Help callout */}
          <div className="mt-8 bg-[#EEF5F8] border border-[#C5DDE6] rounded-xl p-5 flex items-start gap-3">
            <Info className="h-5 w-5 text-[#4A90A4] flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#4A90A4] mb-1">Still have questions?</p>
              <p className="text-sm text-gray-600">
                Ask in the{" "}
                <Link to="/artist/forum" className="text-[#4A90A4] underline hover:text-[#62A8BC]">
                  Artist Forum
                </Link>{" "}
                — other artists and the Artyssn team are there to help.
              </p>
            </div>
          </div>

        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistResourcesPage;

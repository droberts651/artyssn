import { useParams, Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft, ArrowRight, LayoutDashboard, ShoppingBag, Sparkles,
  BookOpen, Truck, BarChart2, MessageSquare, DollarSign,
} from "lucide-react";

// ── Guide content map ──────────────────────────────────────────────────────

type GuideSection = {
  heading: string;
  bullets: string[];
};

type Guide = {
  title: string;
  intro: string;
  icon: React.ElementType;
  toolHref: string;
  toolLabel: string;
  sections: GuideSection[];
};

const GUIDES: Record<string, Guide> = {
  dashboard: {
    title: "Artist Dashboard",
    intro: "Your dashboard is the central hub for your Artyssn shop. From here you can see what's happening at a glance and navigate to every tool you need.",
    icon: LayoutDashboard,
    toolHref: "/artist/dashboard",
    toolLabel: "Open Dashboard",
    sections: [
      {
        heading: "What you'll find",
        bullets: [
          "A summary of your recent orders and their current status.",
          "Quick stats on your total sales and active listings.",
          "Shortcuts to your most-used tools — listings, orders, stories, and analytics.",
        ],
      },
      {
        heading: "Getting there",
        bullets: [
          "Click your name or avatar in the top navigation bar to open the artist dropdown menu.",
          "Select 'Dashboard' from the menu.",
          "You can also bookmark /artist/dashboard for direct access.",
        ],
      },
      {
        heading: "Tips",
        bullets: [
          "Check your dashboard daily — orders require action and quick fulfilment leads to better reviews.",
          "Use the quick-links to jump straight to pending orders or draft listings without navigating through menus.",
        ],
      },
    ],
  },

  listings: {
    title: "Managing Listings",
    intro: "Listings are your products on Artyssn. This guide covers how to create a new listing, upload photos, edit an existing item, and get the most out of the listing tools.",
    icon: ShoppingBag,
    toolHref: "/artist/listings",
    toolLabel: "Go to My Listings",
    sections: [
      {
        heading: "Creating a new listing",
        bullets: [
          "Go to My Listings from the artist dropdown menu and click 'New Listing'.",
          "Upload at least one photo — up to 10 are supported. Drag thumbnails to reorder them; the first image is always the cover shown in search results and category pages.",
          "Use the built-in image editor (pencil icon on each thumbnail) to crop and adjust before submitting.",
          "Fill in your title, description, price, quantity, category, and tags. The listing assistant can generate these for you from your cover photo — see the listing assistant guide for details.",
          "Set your package weight and dimensions. These are used to calculate real-time shipping rates at checkout, so accurate values mean accurate prices for your customers.",
          "Toggle 'Offer free shipping' if you want to absorb the shipping cost yourself. Free-shipping items are excluded from the checkout shipping calculation.",
          "Attach any Artist Stories you've written. Stories appear as an expandable accordion on your product page.",
          "Click 'Create Listing' to publish. Your draft is auto-saved locally as you type, so you won't lose progress if you navigate away.",
        ],
      },
      {
        heading: "Editing a listing",
        bullets: [
          "From My Listings, find the item and click the pencil (edit) icon.",
          "All fields are editable including photos, price, and shipping settings.",
          "Changes are saved immediately on submit.",
        ],
      },
      {
        heading: "Featuring items on your shop page",
        bullets: [
          "Your public shop page shows items marked as 'Featured' first, in the order you choose.",
          "If no items are featured, the page defaults to showing all active items sorted by newest first.",
          "Use featured items to highlight your best work or seasonal pieces at the top of your shop.",
        ],
      },
    ],
  },

  "ai-assistant": {
    title: "Listing Assistant",
    intro: "The listing assistant analyzes your product photo and automatically writes your listing title, description, category, and tags — optimized for search engines and crafted to convert browsers into buyers.",
    icon: Sparkles,
    toolHref: "/artist/listings",
    toolLabel: "Create a Listing",
    sections: [
      {
        heading: "How to use it",
        bullets: [
          "Start creating a new listing and upload at least one photo.",
          "Once a photo is uploaded, a teal 'Listing Assistant' banner appears below the image grid.",
          "Click 'Auto-fill' — the assistant analyzes your cover photo and populates the title, description, category, and tags fields.",
          "Review everything it produces and edit freely. The assistant is a starting point, not the final word.",
          "Submit your listing as normal when you're happy with the content.",
        ],
      },
      {
        heading: "Tips for better results",
        bullets: [
          "Shoot against a clean, neutral background so the assistant can focus on the item itself.",
          "Good lighting makes colors and textures more readable — natural light near a window works well.",
          "Fill the frame with your item. Avoid wide shots where the item is small in the frame.",
          "The assistant reads visible materials, colors, and form — the more detail it can see, the more specific the copy it produces.",
        ],
      },
      {
        heading: "What the assistant writes",
        bullets: [
          "Title: up to 80 characters, front-loaded with the most searchable phrase (material + item type + distinguishing detail).",
          "Description: 3–4 sentences covering material, technique, size, and who the item suits. Written to rank in search and convert buyers.",
          "Category: matched to Artyssn's category list.",
          "Tags: 8–12 phrases mixing item type, material, style, color, occasion, and use-case.",
        ],
      },
    ],
  },

  stories: {
    title: "Artist Stories",
    intro: "Stories let you share the context behind your craft — where your materials come from, how a piece is made, how to care for it. They appear as an expandable accordion on your product pages and help buyers connect with the work before they buy.",
    icon: BookOpen,
    toolHref: "/artist/stories",
    toolLabel: "Go to My Stories",
    sections: [
      {
        heading: "Story types",
        bullets: [
          "Source — where your materials come from, your suppliers, or the origin of the raw components.",
          "Material — the specific materials used in a piece and why you chose them.",
          "Process — how the item is made, the technique, the time involved.",
          "Care — how to look after the item so it lasts.",
          "Display — suggestions for how to display or use the piece at home.",
          "Collection — notes about a series or collection the item belongs to.",
          "Other — anything that doesn't fit the above.",
        ],
      },
      {
        heading: "Creating a story",
        bullets: [
          "Go to Artist Stories from the dropdown menu and click 'New Story'.",
          "Give it a title, choose a type, and write your content using the rich text editor.",
          "Add a short summary — this is shown in the accordion preview before the buyer expands it.",
          "Save as a draft if it's not ready, or publish immediately.",
          "Published stories can be linked to from search engines and have their own public URL.",
        ],
      },
      {
        heading: "Attaching stories to listings",
        bullets: [
          "When creating or editing a listing, scroll to the 'Attach Stories' section at the bottom of the form.",
          "Click any story to toggle it on or off for that listing.",
          "If a story is still a draft, you'll be prompted to publish it — draft stories won't show to customers.",
          "Multiple stories can be attached. They appear in the order you attach them.",
        ],
      },
      {
        heading: "Why stories matter",
        bullets: [
          "Buyers of handmade goods want to know the story behind what they're purchasing. Stories satisfy that curiosity.",
          "Listings with stories keep buyers on the page longer, which improves conversion.",
          "Care and display stories reduce buyer uncertainty — a common reason people hesitate before purchasing.",
        ],
      },
    ],
  },

  orders: {
    title: "Orders & Shipping",
    intro: "When a customer completes checkout, an order appears in your Orders page. This guide explains the full flow from payment to delivery, including buying a shipping label and the automatic tracking notification.",
    icon: Truck,
    toolHref: "/artist/orders",
    toolLabel: "Go to My Orders",
    sections: [
      {
        heading: "The order flow",
        bullets: [
          "Customer checks out and payment is captured by Stripe.",
          "The order appears in your Orders page with status 'Paid'.",
          "You prepare the item, then buy a shipping label directly from the Orders page.",
          "Once the label is purchased, the order status updates and the customer receives an automatic email with their tracking number.",
          "When the carrier scans the package as delivered, the order status updates to 'Delivered' automatically.",
        ],
      },
      {
        heading: "Buying a shipping label",
        bullets: [
          "Go to My Orders and find the order you're ready to ship.",
          "Click the order to expand its details.",
          "Click 'Buy Shipping Label' — Artyssn fetches live rates from EasyPost based on the package dimensions and destination.",
          "Select the rate you want (fastest, cheapest, etc.) and confirm.",
          "The label is generated and the customer is notified by email immediately.",
          "The label cost is recorded against the order and deducted from your payout when it's processed.",
        ],
      },
      {
        heading: "Shipping rates at checkout",
        bullets: [
          "Artyssn calculates real-time shipping rates when the customer reaches checkout, using the package dimensions you entered on each listing.",
          "If all items in the cart from your shop have free shipping enabled, the customer pays nothing for shipping from you.",
          "If your ship-from address isn't set in your profile, a fallback rate of $7.00 is used. Set your address in Artist Profile → Shipping settings for accurate rates.",
        ],
      },
      {
        heading: "Your earnings breakdown",
        bullets: [
          "Expand any order in My Orders to see the earnings breakdown: items total, platform fee (15%), label cost, and your net payout.",
          "If a label hasn't been bought yet, the label cost field shows 'deducted when purchased'.",
        ],
      },
    ],
  },

  analytics: {
    title: "Analytics",
    intro: "Your Analytics page tracks how your shop is performing over time — what's selling, what's getting attention, and where your revenue is coming from.",
    icon: BarChart2,
    toolHref: "/artist/analytics",
    toolLabel: "View My Analytics",
    sections: [
      {
        heading: "What's tracked",
        bullets: [
          "Total revenue from completed and delivered orders.",
          "Order count over time.",
          "Your top-selling items by revenue and quantity.",
          "Recent order history with status at a glance.",
        ],
      },
      {
        heading: "How to read it",
        bullets: [
          "Use the time-period selector to compare different windows — this week vs last month, for example.",
          "Top items show which listings are driving the most value. Consider featuring these on your shop page.",
          "A high view count with low sales on a specific item can signal a pricing or photography issue worth investigating.",
        ],
      },
      {
        heading: "Tips",
        bullets: [
          "Check analytics after updating a listing — it helps you see whether a title or photo change improved conversion.",
          "Cross-reference your top items with your attached stories — items with stories often outperform those without.",
        ],
      },
    ],
  },

  forum: {
    title: "Artist Forum",
    intro: "The Artist Forum is a space for artists on Artyssn to ask questions, share advice, and support each other. It's only visible to artists — customers don't see it.",
    icon: MessageSquare,
    toolHref: "/artist/forum",
    toolLabel: "Open Forum",
    sections: [
      {
        heading: "Asking a question",
        bullets: [
          "Go to the Artist Forum from the dropdown menu.",
          "Click 'Ask a Question' in the top right.",
          "Give your question a clear, specific title — 'How do I price a one-of-a-kind ceramic?' gets better answers than 'Pricing help'.",
          "Add detail in the description field, then click 'Post Question'.",
        ],
      },
      {
        heading: "Replying to posts",
        bullets: [
          "Find a post you can help with and click 'Reply' at the bottom.",
          "Write your answer and click 'Post Answer'.",
          "Replies are shown in chronological order below the original question.",
        ],
      },
      {
        heading: "Editing and deleting",
        bullets: [
          "You can edit or delete your own posts and replies at any time using the three-dot (⋯) menu on the right of your post.",
          "Deleted posts cannot be recovered.",
        ],
      },
    ],
  },

  messages: {
    title: "Messages",
    intro: "Messages lets customers contact you directly from your shop page, and lets you reply from your artist account. Quick, helpful responses are one of the strongest drivers of first-time purchases.",
    icon: MessageSquare,
    toolHref: "/messages",
    toolLabel: "Open Messages",
    sections: [
      {
        heading: "How customers reach you",
        bullets: [
          "On your public artist shop page, there is a 'Message [your name]' button in the sidebar.",
          "Customers must be logged in to send a message.",
          "You'll see new messages in your Messages inbox — accessible from the artist dropdown menu.",
        ],
      },
      {
        heading: "Replying to a message",
        bullets: [
          "Open the conversation from your inbox and type your reply at the bottom of the thread.",
          "Conversations are threaded, so the full history is visible in one place.",
          "You can also initiate a message to a customer from an order if you need to follow up.",
        ],
      },
      {
        heading: "Tips",
        bullets: [
          "Respond within a few hours when possible. Buyers who get a fast reply are significantly more likely to complete a purchase.",
          "If a customer asks about a custom order, use messages to agree on details before they check out.",
          "Be friendly and specific — vague replies ('Yes, I can do that') are less reassuring than detailed ones ('Yes, I can make that in green, it would take about 2 weeks and the price would be $X').",
        ],
      },
    ],
  },

  payouts: {
    title: "Payouts & Earnings",
    intro: "This guide explains how your earnings are calculated, what fees apply, and how payouts are processed to your bank account.",
    icon: DollarSign,
    toolHref: "/artist/orders",
    toolLabel: "View My Orders",
    sections: [
      {
        heading: "How earnings are calculated",
        bullets: [
          "Artyssn takes a 15% platform fee on the item price. Shipping charges are passed through at cost and are not subject to the platform fee.",
          "If you buy a shipping label through Artyssn, the label cost is deducted from your earnings at payout time.",
          "If an order contains items from multiple artists, label costs are split proportionally based on each artist's share of the total item value.",
          "You can see the breakdown for each order — items total, platform fee, label cost, and net payout — by expanding the order in My Orders.",
        ],
      },
      {
        heading: "Payout process",
        bullets: [
          "Payouts are sent to your connected Stripe account via Stripe Connect.",
          "To receive payouts, you need to complete Stripe Connect onboarding in your Artist Profile. This requires a business or personal bank account.",
          "Stripe Connect setup will be available in your profile settings once fully activated on the platform.",
        ],
      },
      {
        heading: "Tracking your earnings",
        bullets: [
          "Your Analytics page shows total revenue from completed orders.",
          "Individual order earnings are visible in My Orders — expand any order to see the full breakdown.",
          "Revenue reflects item prices paid by customers, before platform fees and label costs are deducted.",
        ],
      },
    ],
  },
};

// ── Component ─────────────────────────────────────────────────────────────────

const ArtistResourceGuidePage = () => {
  const { topic } = useParams<{ topic: string }>();
  const navigate = useNavigate();

  const guide = topic ? GUIDES[topic] : null;

  if (!guide) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-neutral-200 flex flex-col items-center justify-center gap-4">
          <p className="text-xl font-semibold text-gray-600">Guide not found</p>
          <Button onClick={() => navigate("/artist/resources")} variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Resources
          </Button>
        </div>
        <Footer />
      </>
    );
  }

  const { title, intro, icon: Icon, toolHref, toolLabel, sections } = guide;

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-3xl">

          {/* Back link */}
          <Link
            to="/artist/resources"
            className="inline-flex items-center gap-1.5 text-sm text-gray-700 hover:text-[#4A90A4] mb-6 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Resources
          </Link>

          {/* Header */}
          <div className="flex items-start justify-between gap-4 mb-8">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-[#EEF5F8] flex items-center justify-center flex-shrink-0">
                <Icon className="h-6 w-6 text-[#4A90A4]" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-[#4A90A4]">{title}</h1>
                <p className="text-gray-700 text-sm mt-0.5">{intro}</p>
              </div>
            </div>
            <Button asChild className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white flex-shrink-0">
              <Link to={toolHref}>
                {toolLabel} <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </div>

          {/* Sections */}
          <div className="space-y-5">
            {sections.map((section, i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-100 p-6">
                <h2 className="font-semibold text-gray-800 mb-4">{section.heading}</h2>
                <ul className="space-y-3">
                  {section.bullets.map((bullet, j) => (
                    <li key={j} className="flex items-start gap-2.5 text-sm text-gray-600 leading-relaxed">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#4A90A4] flex-shrink-0" />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Footer nav */}
          <div className="mt-8 flex items-center justify-between">
            <Link
              to="/artist/resources"
              className="inline-flex items-center gap-1.5 text-sm text-[#4A90A4] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Resources
            </Link>
            <Button asChild variant="outline" className="border-[#4A90A4] text-[#4A90A4] hover:bg-[#EEF5F8]">
              <Link to={toolHref}>
                {toolLabel} <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </div>

        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistResourceGuidePage;

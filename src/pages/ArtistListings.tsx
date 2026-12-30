import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Package, PackagePlus, Search, Star, ChevronUp, ChevronDown, Copy, FileEdit, Eye, EyeOff, ExternalLink, ArrowUpDown } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Input } from "@/components/ui/input";
import CreateItemForm from "@/components/CreateItemForm";
import EditItemForm from "@/components/EditItemForm";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { republishedListingStatus } from "@/lib/listingStatus";
import PriceTag from "@/components/PriceTag";
import StoreSaleCard from "@/components/artist-dashboard/StoreSaleCard";

type DuplicateData = {
  title: string;
  description: string;
  price: number;
  freeShipping: boolean;
  weightOz: number;
  lengthIn: number;
  widthIn: number;
  heightIn: number;
  quantity: number;
  category: string;
  taxCategory: string;
  tags: string;
  existingImageUrls: string[];
  existingVideoUrl: string | null;
};

type Item = {
  id: string;
  title: string;
  price: number;
  sale_price: number | null;
  sale_percent: number | null;
  sale_ends_at: string | null;
  image_url: string | null;
  category: string | null;
  quantity: number;
  status: string | null;
  sold_off_platform_at: string | null;
  keep_full_quality: boolean;
  is_featured: boolean | null;
  featured_order: number | null;
  view_count: number | null;
  created_at: string;
  description?: string | null;
  free_shipping?: boolean | null;
  weight_oz?: number | null;
  length_in?: number | null;
  width_in?: number | null;
  height_in?: number | null;
  tags?: string | null;
  video_url?: string | null;
};

type SortOption = "newest" | "price_high" | "price_low" | "views" | "best_sellers";

const SORT_LABELS: Record<SortOption, string> = {
  newest: "Listing Date (Newest)",
  price_high: "Price: High to Low",
  price_low: "Price: Low to High",
  views: "Most Viewed",
  best_sellers: "Best Sellers",
};

const ArtistListings = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [listings, setListings] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [duplicatingItem, setDuplicatingItem] = useState<DuplicateData | null>(null);
  const [createHasChanges, setCreateHasChanges] = useState(false);
  const [editHasChanges, setEditHasChanges] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [pendingSheetType, setPendingSheetType] = useState<"create" | "edit" | null>(null);
  const [editSaveTrigger, setEditSaveTrigger] = useState(0);
  const [hasDraft, setHasDraft] = useState(false);
  const [defaultTaxCategory, setDefaultTaxCategory] = useState("general");
  const [unitsSoldMap, setUnitsSoldMap] = useState<Record<string, number>>({});
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const { user } = useAuthStore();

  useEffect(() => {
    if (!user) return;
    try {
      const saved = localStorage.getItem(`artyssn_draft_${user.id}`);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.title || draft.description || draft.imageUrls?.length) {
          setHasDraft(true);
        }
      }
    } catch { /* ignore */ }
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("artist_accounts")
      .select("default_tax_category")
      .eq("user_id", user.id)
      .single()
      .then(({ data }) => {
        if (data?.default_tax_category) setDefaultTaxCategory(data.default_tax_category);
      });
  }, [user?.id]);

  const discardDraft = () => {
    if (user) localStorage.removeItem(`artyssn_draft_${user.id}`);
    setHasDraft(false);
  };

  const fetchListings = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("items")
        .select("id, title, price, sale_price, sale_percent, sale_ends_at, image_url, category, quantity, status, sold_off_platform_at, keep_full_quality, is_featured, featured_order, view_count, created_at, description, free_shipping, weight_oz, length_in, width_in, height_in, tags, video_url")
        .eq("artist_id", user.id)
        .eq("is_addon", false)
        .order("created_at", { ascending: false });

      if (error) throw new Error(error.message);
      setListings(data || []);

      const { data: salesData } = await supabase
        .from("sales")
        .select("item_id, quantity")
        .eq("artist_id", user.id);
      const soldMap: Record<string, number> = {};
      for (const sale of salesData || []) {
        if (!sale.item_id) continue; // sale survives even if its item was later deleted
        soldMap[sale.item_id] = (soldMap[sale.item_id] || 0) + sale.quantity;
      }
      setUnitsSoldMap(soldMap);
    } catch (err) {
      toast({
        title: "Failed to load listings",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchListings();
  }, [user?.id]);

  const handleEdit = (item: Item) => {
    setEditingItem(item);
    setEditSheetOpen(true);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("items").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: getErrorMessage(error), variant: "destructive" });
    } else {
      toast({ title: "Listing deleted" });
      setListings((prev) => prev.filter((item) => item.id !== id));
    }
    setPendingDeleteId(null);
  };

  const handleToggleStatus = async (item: Item) => {
    const newStatus = item.status === "inactive"
      ? republishedListingStatus(item.quantity, item.sold_off_platform_at)
      : "inactive";

    const { error } = await supabase.from("items").update({ status: newStatus }).eq("id", item.id);
    if (error) {
      toast({ title: "Failed to update listing", description: getErrorMessage(error), variant: "destructive" });
      return;
    }
    setListings((prev) => prev.map((l) => (l.id === item.id ? { ...l, status: newStatus } : l)));
    toast({ title: newStatus === "inactive" ? "Listing unpublished" : "Listing published" });
  };

  const handleDuplicate = async (item: Item) => {
    try {
      const { data: fullItem, error } = await supabase
        .from("items")
        .select("*, item_images(url, display_order)")
        .eq("id", item.id)
        .single();

      if (error || !fullItem) throw error ?? new Error("Item not found");

      setDuplicatingItem({
        title: `${fullItem.title} (copy)`,
        description: fullItem.description || "",
        price: fullItem.price,
        freeShipping: fullItem.free_shipping || false,
        weightOz: fullItem.weight_oz || 8,
        lengthIn: fullItem.length_in || 12,
        widthIn: fullItem.width_in || 9,
        heightIn: fullItem.height_in || 4,
        quantity: fullItem.quantity || 1,
        category: fullItem.category || "",
        taxCategory: fullItem.tax_category || "general",
        tags: fullItem.tags || "",
        existingImageUrls: ((fullItem.item_images || []) as { url: string; display_order: number }[])
          .sort((a, b) => a.display_order - b.display_order)
          .map((img) => img.url),
        existingVideoUrl: fullItem.video_url || null,
      });
      setCreateSheetOpen(true);
      toast({ title: "Listing duplicated — edit and save as a new listing" });
    } catch (err) {
      toast({ title: "Failed to duplicate listing", description: getErrorMessage(err), variant: "destructive" });
    }
  };

  const handleToggleFeatured = async (item: Item) => {
    const currentFeatured = listings.filter((l) => l.is_featured);
    if (!item.is_featured && currentFeatured.length >= 8) {
      toast({
        title: "Featured limit reached",
        description: "You can feature up to 8 items. Unfeature one to add another.",
        variant: "destructive",
      });
      return;
    }

    if (!item.is_featured) {
      // Assign next position
      const maxOrder = currentFeatured.reduce(
        (max, l) => Math.max(max, l.featured_order ?? 0),
        0
      );
      const newOrder = maxOrder + 1;
      const { error } = await supabase
        .from("items")
        .update({ is_featured: true, featured_order: newOrder })
        .eq("id", item.id);
      if (error) {
        toast({ title: "Update failed", description: getErrorMessage(error), variant: "destructive" });
        return;
      }
      setListings((prev) =>
        prev.map((l) => (l.id === item.id ? { ...l, is_featured: true, featured_order: newOrder } : l))
      );
      toast({ title: "Added to featured", description: `"${item.title}" will appear on your shop page.` });
    } else {
      // Unfeature: clear order and renumber remaining
      const { error } = await supabase
        .from("items")
        .update({ is_featured: false, featured_order: null })
        .eq("id", item.id);
      if (error) {
        toast({ title: "Update failed", description: getErrorMessage(error), variant: "destructive" });
        return;
      }
      // Renumber remaining featured items to close the gap
      const remaining = currentFeatured
        .filter((l) => l.id !== item.id)
        .sort((a, b) => (a.featured_order ?? 999) - (b.featured_order ?? 999));
      await Promise.all(
        remaining.map((l, i) =>
          supabase.from("items").update({ featured_order: i + 1 }).eq("id", l.id)
        )
      );
      setListings((prev) =>
        prev.map((l) => {
          if (l.id === item.id) return { ...l, is_featured: false, featured_order: null };
          const idx = remaining.findIndex((r) => r.id === l.id);
          if (idx !== -1) return { ...l, featured_order: idx + 1 };
          return l;
        })
      );
      toast({ title: "Removed from featured", description: `"${item.title}" removed from featured.` });
    }
  };

  const handleMoveOrder = async (itemId: string, direction: "up" | "down") => {
    const featured = listings
      .filter((l) => l.is_featured)
      .sort((a, b) => (a.featured_order ?? 999) - (b.featured_order ?? 999));

    const index = featured.findIndex((i) => i.id === itemId);
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === featured.length - 1) return;

    const swapIndex = direction === "up" ? index - 1 : index + 1;
    const a = featured[index];
    const b = featured[swapIndex];
    const orderA = a.featured_order;
    const orderB = b.featured_order;

    await Promise.all([
      supabase.from("items").update({ featured_order: orderB }).eq("id", a.id),
      supabase.from("items").update({ featured_order: orderA }).eq("id", b.id),
    ]);

    setListings((prev) =>
      prev.map((l) => {
        if (l.id === a.id) return { ...l, featured_order: orderB };
        if (l.id === b.id) return { ...l, featured_order: orderA };
        return l;
      })
    );
  };

  const [featuredOpen, setFeaturedOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");

  const featuredCount = listings.filter((l) => l.is_featured).length;
  const featuredItems = listings
    .filter((l) => l.is_featured)
    .sort((a, b) => (a.featured_order ?? 999) - (b.featured_order ?? 999));

  const categories = Array.from(
    new Set(listings.map((l) => l.category).filter((c): c is string => Boolean(c)))
  ).sort();

  const filteredListings = listings.filter((listing) => {
    const matchesSearch = listing.title.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = !selectedCategory || listing.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const sortedListings = [...filteredListings].sort((a, b) => {
    switch (sortBy) {
      case "price_high": return b.price - a.price;
      case "price_low": return a.price - b.price;
      case "views": return (b.view_count || 0) - (a.view_count || 0);
      case "best_sellers": return (unitsSoldMap[b.id] || 0) - (unitsSoldMap[a.id] || 0);
      default: return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
  });

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-[#4A90A4]">My Listings</h1>
              <p className="text-gray-600 mt-1">
                Manage your handcrafted items &middot;{" "}
                <span className={featuredCount >= 8 ? "text-craft-slateblue font-medium" : "text-gray-500"}>
                  {featuredCount}/8 featured
                </span>
              </p>
            </div>

            <div className="mt-4 md:mt-0 flex flex-col sm:flex-row gap-3 w-full md:w-auto">
              <div className="relative w-full sm:w-64">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                  <Search size={18} />
                </div>
                <Input
                  type="search"
                  placeholder="Search listings..."
                  className="pl-10"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Button variant="outline" asChild>
                <Link to="/artist/listings/addons">
                  <PackagePlus size={18} className="mr-2" />
                  Manage Add-ons
                </Link>
              </Button>
              <Button
                className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                onClick={() => setCreateSheetOpen(true)}
              >
                <Plus size={18} className="mr-2" />
                Add New Item
              </Button>
            </div>
          </div>

          {hasDraft && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <FileEdit size={16} className="text-amber-600 flex-shrink-0" />
                <p className="text-sm text-amber-800 font-medium">
                  You have an unsaved listing draft
                </p>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setHasDraft(false);
                    setCreateSheetOpen(true);
                  }}
                  className="text-sm text-amber-700 font-medium hover:text-amber-900 underline"
                >
                  Continue draft →
                </button>
                <button
                  type="button"
                  onClick={discardDraft}
                  className="text-xs text-amber-500 hover:text-amber-700"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {user && <StoreSaleCard userId={user.id} onChange={fetchListings} />}
          {user && <StoreSaleCard kind="bogo" userId={user.id} onChange={fetchListings} />}

          {/* Create Sheet */}
          <Sheet open={createSheetOpen} onOpenChange={(open) => {
            if (!open && createHasChanges) {
              setShowDiscardDialog(true);
              setPendingSheetType("create");
            } else {
              setCreateSheetOpen(open);
              if (!open) {
                setDuplicatingItem(null);
                setCreateHasChanges(false);
              }
            }
          }}>
            <SheetContent className="!w-[90vw] !max-w-[90vw] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Create New Listing</SheetTitle>
                <SheetDescription>Add details about your handcrafted item</SheetDescription>
              </SheetHeader>
              <div className="mt-6">
                <CreateItemForm
                  defaultTaxCategory={defaultTaxCategory}
                  onSuccess={(newItemId) => {
                    setCreateSheetOpen(false);
                    setHasDraft(false);
                    setDuplicatingItem(null);
                    setCreateHasChanges(false);
                    fetchListings();
                    if (newItemId) {
                      toast({
                        title: "Listing created!",
                        description: (
                          <a
                            href={`/product/${newItemId}?preview=1`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#4A90A4] hover:underline underline"
                          >
                            Preview your listing →
                          </a>
                        ),
                        duration: 6000,
                      });
                    }
                  }}
                  initialValues={duplicatingItem}
                  onHasChanges={setCreateHasChanges}
                />
              </div>
            </SheetContent>
          </Sheet>

          {/* Edit Sheet */}
          <Sheet open={editSheetOpen} onOpenChange={(open) => {
            if (!open && editHasChanges) {
              setShowDiscardDialog(true);
              setPendingSheetType("edit");
            } else {
              setEditSheetOpen(open);
              if (!open) {
                setEditingItem(null);
                setEditHasChanges(false);
              }
            }
          }}>
            <SheetContent className="!w-[90vw] !max-w-[90vw] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Edit Listing</SheetTitle>
                <SheetDescription>Update your listing details</SheetDescription>
              </SheetHeader>
              <div className="mt-6">
                {editingItem && (
                  <EditItemForm
                    // EditItemForm's own Item type requires a real image_url
                    // (every item created through the app has one — the create
                    // form requires at least one image upload); this list's own
                    // Item type is nullable to also cover items with no image
                    // (e.g. legacy/imported rows) for display purposes.
                    item={{
                      ...editingItem,
                      image_url: editingItem.image_url ?? "",
                      category: editingItem.category ?? "",
                      status: editingItem.status ?? "active",
                      description: editingItem.description ?? undefined,
                      free_shipping: editingItem.free_shipping ?? undefined,
                      weight_oz: editingItem.weight_oz ?? undefined,
                      length_in: editingItem.length_in ?? undefined,
                      width_in: editingItem.width_in ?? undefined,
                      height_in: editingItem.height_in ?? undefined,
                      tags: editingItem.tags ?? undefined,
                    }}
                    onSuccess={() => { setEditSheetOpen(false); setEditingItem(null); setEditHasChanges(false); fetchListings(); }}
                    onHasChanges={setEditHasChanges}
                    saveTrigger={editSaveTrigger}
                  />
                )}
              </div>
            </SheetContent>
          </Sheet>

          {/* Unsaved Changes Dialog */}
          <AlertDialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
            <AlertDialogContent>
              <AlertDialogTitle>Discard changes?</AlertDialogTitle>
              <AlertDialogDescription>
                You have unsaved changes. Are you sure you want to discard them?
              </AlertDialogDescription>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => {
                    setShowDiscardDialog(false);
                    if (pendingSheetType === "create") {
                      // CreateItemForm already autosaves to localStorage via useItemDraft —
                      // forcing a full listing submit here would fail validation on any
                      // still-incomplete draft (missing price/description/etc.) and silently
                      // leave the panel open with no visible feedback. Just close it instead;
                      // the draft stays intact and resumable via the "Continue draft" banner.
                      setCreateHasChanges(false);
                      setCreateSheetOpen(false);
                      setDuplicatingItem(null);
                      setHasDraft(true);
                    } else if (pendingSheetType === "edit") {
                      setEditSaveTrigger(t => t + 1);
                    }
                    setPendingSheetType(null);
                  }}
                  className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  {pendingSheetType === "create" ? "Save Draft" : "Save Changes"}
                </button>
                <AlertDialogAction
                  onClick={() => {
                    setShowDiscardDialog(false);
                    if (pendingSheetType === "create") {
                      setCreateHasChanges(false);
                      setCreateSheetOpen(false);
                      setDuplicatingItem(null);
                    } else if (pendingSheetType === "edit") {
                      setEditHasChanges(false);
                      setEditSheetOpen(false);
                      setEditingItem(null);
                    }
                    setPendingSheetType(null);
                  }}
                  className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                >
                  Discard Changes
                </AlertDialogAction>
              </div>
            </AlertDialogContent>
          </AlertDialog>

          {isLoading ? (
            <div className="flex justify-center items-center py-24">
              <LoadingSpinner />
            </div>
          ) : (
            <>
              {/* Featured order section */}
              {featuredItems.length > 0 && (
                <div className="bg-white rounded-lg shadow-sm mb-8 overflow-hidden">
                  <button
                    onClick={() => setFeaturedOpen((o) => !o)}
                    className="w-full flex items-center gap-4 px-6 py-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Star size={16} className="text-[#4A90A4] fill-[#4A90A4]" />
                      <h2 className="text-lg font-semibold text-[#4A90A4]">Featured Items Order</h2>
                      <span className="text-sm text-gray-600">({featuredCount}/8)</span>
                    </div>
                    <p className="flex-1 text-sm text-gray-600 text-left hidden sm:block">
                      Star a listing to add it here · use the arrows to set the order they appear on your shop page
                    </p>
                    {featuredOpen ? <ChevronUp size={16} className="text-gray-600 flex-shrink-0" /> : <ChevronDown size={16} className="text-gray-600 flex-shrink-0" />}
                  </button>

                  {featuredOpen && (
                    <div className="px-6 pb-6">
                      <div className="mb-4" />
                      <div className="space-y-2">
                    {featuredItems.map((item, index) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 bg-[#F8FAFA] rounded-lg px-4 py-3 border border-gray-100"
                      >
                        <span className="w-6 text-center text-sm font-semibold text-[#4A90A4] flex-shrink-0">
                          {index + 1}
                        </span>
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className="w-10 h-10 rounded object-cover flex-shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded flex-shrink-0 flex items-center justify-center bg-gray-100 text-gray-300">
                            <Package size={16} />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{item.title}</p>
                          <p className="text-xs text-gray-500">${item.price.toFixed(2)}</p>
                        </div>
                        <div className="flex flex-col gap-0.5 flex-shrink-0">
                          <button
                            onClick={() => handleMoveOrder(item.id, "up")}
                            disabled={index === 0}
                            className="p-1 rounded hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            <ChevronUp size={14} />
                          </button>
                          <button
                            onClick={() => handleMoveOrder(item.id, "down")}
                            disabled={index === featuredItems.length - 1}
                            className="p-1 rounded hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          >
                            <ChevronDown size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Category filters */}
              {categories.length > 1 && (
                <div className="flex flex-wrap gap-2 mb-6">
                  <button
                    onClick={() => setSelectedCategory("")}
                    className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                      !selectedCategory
                        ? "bg-[#4A90A4] text-white border-[#4A90A4]"
                        : "bg-white text-gray-600 border-gray-200 hover:border-[#4A90A4] hover:text-[#4A90A4]"
                    }`}
                  >
                    All
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(selectedCategory === cat ? "" : cat)}
                      className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                        selectedCategory === cat
                          ? "bg-[#4A90A4] text-white border-[#4A90A4]"
                          : "bg-white text-gray-600 border-gray-200 hover:border-[#4A90A4] hover:text-[#4A90A4]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {/* Sort control */}
              {listings.length > 1 && (
                <div className="flex items-center gap-2 mb-6">
                  <ArrowUpDown size={14} className="text-gray-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="text-sm border border-gray-200 rounded-md px-2 py-1.5 bg-white text-gray-600 cursor-pointer hover:border-[#4A90A4] transition-colors"
                  >
                    {(Object.keys(SORT_LABELS) as SortOption[]).map((option) => (
                      <option key={option} value={option}>{SORT_LABELS[option]}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* All listings grid */}
              {filteredListings.length === 0 ? (
                <div className="bg-white rounded-lg shadow-sm p-12 text-center">
                  <Package size={48} className="mx-auto text-gray-300 mb-4" />
                  <h3 className="text-xl font-semibold text-gray-700 mb-2">No listings found</h3>
                  <p className="text-gray-500 mb-6">
                    {searchTerm || selectedCategory ? "No items match your filters" : "You haven't created any listings yet"}
                  </p>
                  <Button
                    className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                    onClick={() => setCreateSheetOpen(true)}
                  >
                    <Plus size={18} className="mr-2" />
                    Create Your First Listing
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sortedListings.map((item) => (
                    <div key={item.id} className={`bg-white rounded-lg shadow-sm overflow-hidden transition-all hover:shadow-md ${item.status === "inactive" ? "opacity-60" : ""}`}>
                      <div className="relative h-48 overflow-hidden">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gray-100 text-gray-300">
                            <Package size={32} />
                          </div>
                        )}
                        <div className="absolute top-2 right-2 bg-[#2C3E4C] text-white text-xs font-semibold px-2 py-1 rounded shadow-sm">
                          {item.category}
                        </div>
                        {item.status === "inactive" && (
                          <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-gray-800/80 text-white text-xs font-medium px-2 py-1 rounded shadow-sm">
                            <EyeOff size={11} /> Unpublished
                          </div>
                        )}
                        {(item.status === "sold" || item.status === "sold_out") && (
                          <div className="absolute bottom-2 left-2 bg-gray-800/80 text-white text-xs font-medium px-2 py-1 rounded shadow-sm">
                            Sold
                          </div>
                        )}
                        {/* Featured star + position badge */}
                        <button
                          onClick={() => handleToggleFeatured(item)}
                          title={item.is_featured ? "Remove from featured" : "Add to featured shop"}
                          className="absolute top-2 left-2 p-1.5 rounded-full bg-white/80 hover:bg-white transition-colors shadow-sm flex items-center gap-1"
                        >
                          <Star
                            size={16}
                            className={item.is_featured ? "text-[#4A90A4] fill-[#4A90A4]" : "text-gray-500"}
                          />
                          {item.is_featured && item.featured_order != null && (
                            <span className="text-xs font-semibold text-craft-slateblue leading-none pr-0.5">
                              {item.featured_order}
                            </span>
                          )}
                        </button>
                      </div>
                      <div className="p-4">
                        <h3 className="text-lg font-semibold text-[#4A90A4] mb-1">{item.title}</h3>
                        <div className="flex justify-between items-center mb-1">
                          <span className="font-medium"><PriceTag item={item} /></span>
                          <span className="text-sm text-gray-500">{item.quantity} in stock</span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-gray-500 mb-3">
                          <span className="flex items-center gap-1">
                            <Eye size={11} /> {item.view_count || 0} views
                          </span>
                          {(unitsSoldMap[item.id] || 0) > 0 && (
                            <span>{unitsSoldMap[item.id]} sold</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                          <Button variant="outline" size="sm" onClick={() => handleEdit(item)}>
                            Edit
                          </Button>
                          <div className="flex items-center gap-2">
                            <a
                              href={`/product/${item.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded text-gray-600 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors"
                              title="Preview listing"
                            >
                              <ExternalLink size={13} />
                            </a>
                            <button
                              onClick={() => handleToggleStatus(item)}
                              className="p-1 rounded text-gray-600 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors"
                              title={item.status === "inactive" ? "Publish listing" : "Unpublish listing"}
                            >
                              {item.status === "inactive" ? <Eye size={13} /> : <EyeOff size={13} />}
                            </button>
                            <button
                              onClick={() => handleDuplicate(item)}
                              className="p-1 rounded text-gray-600 hover:text-[#4A90A4] hover:bg-[#EEF5F8] transition-colors"
                              title="Duplicate listing"
                            >
                              <Copy size={13} />
                            </button>
                            {pendingDeleteId === item.id ? (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-500">Are you sure?</span>
                                <Button
                                  size="sm"
                                  className="bg-red-500 hover:bg-red-600 text-white"
                                  onClick={() => handleDelete(item.id)}
                                >
                                  Delete
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setPendingDeleteId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600"
                                onClick={() => setPendingDeleteId(item.id)}
                              >
                                Delete
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistListings;


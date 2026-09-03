import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Plus, Package, PackagePlus, ArrowLeft } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import AddonItemForm, { AddonRecord } from "@/components/AddonItemForm";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

const ArtistAddonsPage = () => {
  const [addons, setAddons] = useState<AddonRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [editingAddon, setEditingAddon] = useState<AddonRecord | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const { user } = useAuthStore();

  const fetchAddons = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("items")
        .select("id, title, description, price, quantity, free_shipping, weight_oz, length_in, width_in, height_in, image_url")
        .eq("artist_id", user.id)
        .eq("is_addon", true)
        .order("created_at", { ascending: false });

      if (error) throw new Error(error.message);
      setAddons(data || []);
    } catch (err) {
      toast({ title: "Failed to load add-ons", description: getErrorMessage(err), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAddons();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("items").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: getErrorMessage(error), variant: "destructive" });
    } else {
      toast({ title: "Add-on deleted" });
      setAddons((prev) => prev.filter((a) => a.id !== id));
    }
    setPendingDeleteId(null);
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom">
          <Link to="/artist/listings" className="inline-flex items-center gap-1.5 text-sm text-[#4A90A4] hover:underline mb-4">
            <ArrowLeft size={14} /> Back to My Listings
          </Link>

          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-[#4A90A4]">Manage Add-ons</h1>
              <p className="text-gray-600 mt-1">
                Small products you can suggest alongside your listings — like a jar of finishing oil with a cutting board.
              </p>
            </div>
            <Button
              className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white mt-4 md:mt-0"
              onClick={() => setCreateSheetOpen(true)}
            >
              <Plus size={18} className="mr-2" />
              Add New Add-on
            </Button>
          </div>

          {/* Create Sheet */}
          <Sheet open={createSheetOpen} onOpenChange={setCreateSheetOpen}>
            <SheetContent className="!w-[90vw] !max-w-2xl overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Create New Add-on</SheetTitle>
                <SheetDescription>A small product to suggest alongside your listings</SheetDescription>
              </SheetHeader>
              <div className="mt-6">
                <AddonItemForm
                  onSuccess={() => { setCreateSheetOpen(false); fetchAddons(); }}
                  onCancel={() => setCreateSheetOpen(false)}
                />
              </div>
            </SheetContent>
          </Sheet>

          {/* Edit Sheet */}
          <Sheet open={!!editingAddon} onOpenChange={(open) => { if (!open) setEditingAddon(null); }}>
            <SheetContent className="!w-[90vw] !max-w-2xl overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Edit Add-on</SheetTitle>
                <SheetDescription>Update this add-on's details</SheetDescription>
              </SheetHeader>
              <div className="mt-6">
                {editingAddon && (
                  <AddonItemForm
                    addon={editingAddon}
                    onSuccess={() => { setEditingAddon(null); fetchAddons(); }}
                    onCancel={() => setEditingAddon(null)}
                  />
                )}
              </div>
            </SheetContent>
          </Sheet>

          {isLoading ? (
            <div className="flex justify-center items-center py-24">
              <LoadingSpinner />
            </div>
          ) : addons.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm p-12 text-center">
              <PackagePlus size={48} className="mx-auto text-gray-300 mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">No add-ons yet</h3>
              <p className="text-gray-500 mb-6">
                Create small products to suggest alongside your listings.
              </p>
              <Button
                className="bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                onClick={() => setCreateSheetOpen(true)}
              >
                <Plus size={18} className="mr-2" />
                Create Your First Add-on
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {addons.map((addon) => (
                <div key={addon.id} className="bg-white rounded-lg shadow-sm overflow-hidden transition-all hover:shadow-md">
                  <div className="relative h-40 overflow-hidden">
                    {addon.image_url ? (
                      <img src={addon.image_url} alt={addon.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gray-100 text-gray-300">
                        <Package size={28} />
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="text-lg font-semibold text-[#4A90A4] mb-1">{addon.title}</h3>
                    <div className="flex justify-between items-center mb-3">
                      <span className="font-medium">${addon.price.toFixed(2)}</span>
                      <span className="text-sm text-gray-500">{addon.quantity} in stock</span>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                      <Button variant="outline" size="sm" onClick={() => setEditingAddon(addon)}>
                        Edit
                      </Button>
                      {pendingDeleteId === addon.id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-500">Are you sure?</span>
                          <Button
                            size="sm"
                            className="bg-red-500 hover:bg-red-600 text-white"
                            onClick={() => handleDelete(addon.id)}
                          >
                            Delete
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setPendingDeleteId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-500 border-red-200 hover:bg-red-50 hover:text-red-600"
                          onClick={() => setPendingDeleteId(addon.id)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistAddonsPage;

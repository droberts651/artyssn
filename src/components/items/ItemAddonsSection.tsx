import { useState } from "react";
import { Package, PackagePlus, Loader2, Plus, Check, Search, X } from "lucide-react";
import { AddonItemSummary } from "@/lib/itemFormConstants";
import { FormLabel } from "@/components/ui/form";

type Props = {
  availableAddons: AddonItemSummary[];
  linkedAddonIds: Set<string>;
  isLoadingAddons: boolean;
  onToggle: (addon: AddonItemSummary) => void;
  linkedLabel?: string;
};

const ItemAddonsSection = ({
  availableAddons,
  linkedAddonIds,
  isLoadingAddons,
  onToggle,
  linkedLabel = "will be suggested",
}: Props) => {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredAddons = availableAddons.filter((addon) =>
    searchQuery === "" || addon.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-3 pt-2">
      <div>
        <FormLabel className="flex items-center gap-2">
          <PackagePlus size={16} className="text-[#4A90A4]" />
          Suggested Add-ons
        </FormLabel>
        <p className="text-xs text-gray-600 mt-0.5">
          Pick add-ons to suggest when a customer views or adds this listing to their cart.
        </p>
      </div>

      {isLoadingAddons ? (
        <div className="flex items-center gap-2 text-gray-600 py-3">
          <Loader2 size={14} className="animate-spin" />
          <span className="text-sm">Loading add-ons...</span>
        </div>
      ) : availableAddons.length === 0 ? (
        <div className="border-2 border-dashed border-gray-200 rounded-lg p-4 text-center">
          <PackagePlus size={24} className="mx-auto text-gray-300 mb-2" />
          <p className="text-sm text-gray-500 mb-2">You haven't created any add-on products yet.</p>
          <a
            href="/artist/listings/addons"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm text-[#4A90A4] hover:underline"
          >
            <Plus size={14} /> Manage Add-ons
          </a>
        </div>
      ) : (
        <div className="space-y-2">
          {availableAddons.length > 5 && (
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search add-ons..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#4A90A4] focus:border-[#4A90A4] bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-800"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          {filteredAddons.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-4">No add-ons match your search.</p>
          ) : (
            <div className="space-y-1.5">
              {filteredAddons.map((addon) => {
                const isLinked = linkedAddonIds.has(addon.id);
                return (
                  <button
                    key={addon.id}
                    type="button"
                    onClick={() => onToggle(addon)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border text-left transition-all ${
                      isLinked ? "border-[#4A90A4] bg-[#f0f9f9]" : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
                      isLinked ? "bg-[#4A90A4]" : "border-2 border-gray-300"
                    }`}>
                      {isLinked && <Check size={12} className="text-white" />}
                    </div>
                    {addon.image_url ? (
                      <img
                        src={addon.image_url}
                        alt={addon.title}
                        className="w-8 h-8 rounded object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded flex-shrink-0 flex items-center justify-center bg-gray-100 text-gray-300">
                        <Package size={14} />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <p className="text-sm font-medium text-gray-800 truncate">{addon.title}</p>
                      <span className="text-xs text-gray-500 flex-shrink-0">${addon.price.toFixed(2)}</span>
                      {addon.quantity <= 0 && (
                        <span className="text-xs font-medium px-1.5 py-0.5 rounded-full border border-red-300 text-red-500 flex-shrink-0">
                          Out of stock
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {linkedAddonIds.size > 0 && (
        <p className="text-xs text-[#4A90A4] font-medium">
          {linkedAddonIds.size} add-on{linkedAddonIds.size === 1 ? "" : "s"} {linkedLabel}
        </p>
      )}
    </div>
  );
};

export default ItemAddonsSection;

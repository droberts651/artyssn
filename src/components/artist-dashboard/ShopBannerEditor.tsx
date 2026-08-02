import type { Dispatch, SetStateAction } from "react";
import { Link } from "react-router-dom";
import { Loader2, LayoutTemplate, Upload, Check, X } from "lucide-react";
import BannerEditor from "@/components/BannerEditor";
import ImageEditor from "@/components/ImageEditor";
import type { ListingImage } from "@/pages/ArtistDashboard";

type ShopBannerEditorProps = {
  storeName: string | null;
  profileFullName: string | null | undefined;
  allListingImages: ListingImage[];
  bannerImageUrl: string | null;
  pendingBannerUrl: string | null;
  setPendingBannerUrl: Dispatch<SetStateAction<string | null>>;
  isSavingBanner: boolean;
  onSetBanner: (imageUrl: string | null) => void;
  bannerSort: "date" | "category";
  setBannerSort: Dispatch<SetStateAction<"date" | "category">>;
  bannerCategory: string | null;
  setBannerCategory: Dispatch<SetStateAction<string | null>>;
  isUploadingCustomBanner: boolean;
  convertingBannerHeic: boolean;
  onCustomBannerFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  customBannerUrls: string[];
  deletingBannerUrls: Set<string>;
  onDeleteCustomBanner: (url: string) => void;
  onUndoDeleteBanner: (url: string) => void;
  bannerEditorSrc: string | null;
  onCustomBannerConfirm: (croppedFile: File) => void;
  onCustomBannerCancel: () => void;
  shopBannerEditItem: { id: string; file: File; preview: string } | null;
  onCloseShopBannerEditItem: () => void;
  onShopBannerImageEditorApply: (updated: { id: string; file: File; preview: string }) => void | Promise<void>;
  listingBannerSrc: string | null;
  onSelectListingImage: (url: string) => void;
  onListingBannerConfirm: (croppedFile: File) => void;
  onListingBannerCancel: () => void;
};

const ShopBannerEditor = ({
  storeName,
  profileFullName,
  allListingImages,
  bannerImageUrl,
  pendingBannerUrl,
  setPendingBannerUrl,
  isSavingBanner,
  onSetBanner,
  bannerSort,
  setBannerSort,
  bannerCategory,
  setBannerCategory,
  isUploadingCustomBanner,
  convertingBannerHeic,
  onCustomBannerFile,
  customBannerUrls,
  deletingBannerUrls,
  onDeleteCustomBanner,
  onUndoDeleteBanner,
  bannerEditorSrc,
  onCustomBannerConfirm,
  onCustomBannerCancel,
  shopBannerEditItem,
  onCloseShopBannerEditItem,
  onShopBannerImageEditorApply,
  listingBannerSrc,
  onSelectListingImage,
  onListingBannerConfirm,
  onListingBannerCancel,
}: ShopBannerEditorProps) => {
  return (
    <>
      {/* Shop Banner */}
      <div id="shop-banner" className="bg-white rounded-lg shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[1.7rem] font-semibold text-[#4A90A4] flex items-center gap-2">
            <LayoutTemplate size={22} /> Shop Banner
          </h2>
          {bannerImageUrl && (
            <button
              onClick={() => onSetBanner(null)}
              disabled={isSavingBanner}
              className="text-xs text-gray-600 hover:text-gray-800 disabled:opacity-50"
            >
              Reset to auto
            </button>
          )}
        </div>
        <p className="text-xs text-gray-600 mb-3">
          {bannerImageUrl
            ? "Using your selected image below."
            : "Auto — defaults to your first featured item's image, or your most recent listing if none are featured."}
        </p>
        {/* Preview */}
        <div className="relative w-full h-32 rounded-lg overflow-hidden bg-gray-100 mb-4">
          {(pendingBannerUrl || bannerImageUrl || allListingImages[0]?.image_url) ? (
            <>
            <img
              src={pendingBannerUrl || bannerImageUrl || allListingImages[0]?.image_url}
              alt="Banner preview"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/40" />
            <div className="absolute bottom-0 left-0 right-0 px-4 py-3 bg-gradient-to-t from-black/70 via-black/30 to-transparent">
              <p className="text-sm font-bold text-white font-fraunces leading-tight drop-shadow-md">
                {storeName || profileFullName || "Shop"}
              </p>
              {storeName && profileFullName && (
                <p className="text-white/70 text-[10px] mt-0.5">{profileFullName}</p>
              )}
            </div>
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300">
              <LayoutTemplate size={32} />
            </div>
          )}
          {!bannerImageUrl && !pendingBannerUrl && allListingImages.length > 0 && (
            <div className="absolute bottom-2 left-2 bg-black/50 text-white text-xs px-2 py-0.5 rounded">
              Auto
            </div>
          )}
          {pendingBannerUrl && pendingBannerUrl !== bannerImageUrl && (
            <div className="absolute bottom-2 left-2 bg-amber-500/80 text-white text-xs px-2 py-0.5 rounded">
              Unsaved
            </div>
          )}
        </div>

        {/* Image picker */}
        <div className="mb-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500">
              Choose from your listing images or upload a custom one.{" "}
              <Link to="/artist/listings" className="text-[#4A90A4] hover:underline">Manage listings</Link>.
            </p>
            <div className="flex gap-1 ml-3 flex-shrink-0">
              <button
                onClick={() => { setBannerSort("date"); setBannerCategory(null); }}
                className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${bannerSort === "date" ? "bg-[#4A90A4] text-white border-[#4A90A4]" : "text-gray-500 border-gray-300 hover:border-[#4A90A4]"}`}
              >
                Date
              </button>
              <button
                onClick={() => setBannerSort("category")}
                className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${bannerSort === "category" ? "bg-[#4A90A4] text-white border-[#4A90A4]" : "text-gray-500 border-gray-300 hover:border-[#4A90A4]"}`}
              >
                Category
              </button>
            </div>
          </div>
          {bannerSort === "category" && (() => {
            const cats = [...new Set(allListingImages.map(i => i.category).filter(Boolean))] as string[];
            return cats.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {cats.map(cat => (
                  <button
                    key={cat}
                    onClick={() => setBannerCategory(prev => prev === cat ? null : cat)}
                    className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${bannerCategory === cat ? "bg-[#2E7D7A] text-white border-[#2E7D7A]" : "text-gray-500 border-gray-300 hover:border-[#4A90A4]"}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            ) : null;
          })()}
        </div>
        <div className="grid grid-cols-8 gap-1 max-h-48 overflow-y-auto pr-0.5">
          {/* Custom upload tile */}
          <label className={`relative aspect-square rounded-md overflow-hidden border-2 border-dashed cursor-pointer transition-all flex flex-col items-center justify-center gap-0.5 ${isUploadingCustomBanner || convertingBannerHeic ? "opacity-50 pointer-events-none" : "border-gray-300 hover:border-[#4A90A4] hover:bg-[#EEF5F8]"}`}>
            {isUploadingCustomBanner || convertingBannerHeic
              ? <Loader2 size={12} className="animate-spin text-[#4A90A4]" />
              : <Upload size={12} className="text-gray-400" />}
            <span className="text-[8px] text-gray-500 text-center leading-tight px-0.5">
              {convertingBannerHeic ? "Converting…" : isUploadingCustomBanner ? "…" : "Upload"}
            </span>
            <input type="file" accept="image/*,.heic,.heif" className="hidden" onChange={onCustomBannerFile} disabled={isUploadingCustomBanner || convertingBannerHeic} />
          </label>

          {/* Custom uploaded banner tiles */}
          {customBannerUrls.map((url) => {
            const isDeleting = deletingBannerUrls.has(url);
            return (
              <div
                key={url}
                className={`relative aspect-square rounded-md overflow-hidden border-2 transition-all group ${
                  isDeleting
                    ? "border-transparent opacity-50"
                    : (pendingBannerUrl ?? bannerImageUrl) === url
                      ? "border-[#4A90A4] scale-105"
                      : "border-transparent hover:border-gray-300"
                }`}
              >
                <img src={url} alt="Custom banner" className="w-full h-full object-cover" />
                {isDeleting ? (
                  <div className="absolute inset-0 bg-black/50" />
                ) : (
                  <>
                    <button
                      onClick={() => setPendingBannerUrl(url)}
                      disabled={isSavingBanner}
                      title="Custom upload"
                      className="absolute inset-0 w-full h-full"
                    />
                    <div className="absolute bottom-0 left-0 right-0 bg-[#2E7D7A]/70 text-[7px] text-white text-center py-0.5 leading-tight pointer-events-none">
                      Custom
                    </div>
                    {(pendingBannerUrl ?? bannerImageUrl) === url && (
                      <div className="absolute inset-0 bg-[#4A90A4]/20 flex items-center justify-center pointer-events-none">
                        <Check size={16} className="text-white drop-shadow" />
                      </div>
                    )}
                    <button
                      onClick={() => onDeleteCustomBanner(url)}
                      title="Delete"
                      className="absolute top-0.5 right-0.5 z-10 bg-black/60 hover:bg-red-600 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X size={8} />
                    </button>
                  </>
                )}
              </div>
            );
          })}

          {/* Listing image tiles */}
          {[...allListingImages]
            .filter(item => bannerSort !== "category" || !bannerCategory || item.category === bannerCategory)
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
            .map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectListingImage(item.image_url)}
              disabled={isSavingBanner || isUploadingCustomBanner}
              title={`Position "${item.title}" for the banner`}
              className={`relative aspect-square rounded-md overflow-hidden border-2 transition-all disabled:opacity-50 ${
                (pendingBannerUrl ?? bannerImageUrl) === item.image_url
                  ? "border-[#4A90A4] scale-105"
                  : "border-transparent hover:border-gray-300"
              }`}
            >
              <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
              {(pendingBannerUrl ?? bannerImageUrl) === item.image_url && (
                <div className="absolute inset-0 bg-[#4A90A4]/20 flex items-center justify-center">
                  <Check size={16} className="text-white drop-shadow" />
                </div>
              )}
            </button>
          ))}

          {allListingImages.length === 0 && (
            <p className="col-span-3 text-xs text-gray-500 self-center">No listing images yet.</p>
          )}
        </div>

        {deletingBannerUrls.size > 0 && (
          <div className="mt-2 flex items-center justify-between bg-gray-100 rounded-lg px-3 py-2 text-xs text-gray-600">
            <span>{deletingBannerUrls.size === 1 ? "Image removed" : `${deletingBannerUrls.size} images removed`}</span>
            <button
              onClick={() => [...deletingBannerUrls].forEach(url => onUndoDeleteBanner(url))}
              className="text-[#4A90A4] font-medium hover:underline ml-4"
            >
              Undo
            </button>
          </div>
        )}

        {pendingBannerUrl && pendingBannerUrl !== bannerImageUrl && (
          <button
            onClick={() => onSetBanner(pendingBannerUrl)}
            disabled={isSavingBanner}
            className="mt-3 w-full py-2 rounded-lg bg-[#4A90A4] hover:bg-[#4A90A4]/90 text-white text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSavingBanner ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Save banner
          </button>
        )}
      </div>

      {bannerEditorSrc && (
        <BannerEditor
          src={bannerEditorSrc}
          onConfirm={onCustomBannerConfirm}
          onCancel={onCustomBannerCancel}
          viewHeight={102}
          outputHeight={256}
        />
      )}
      {listingBannerSrc && (
        <BannerEditor
          src={listingBannerSrc}
          onConfirm={onListingBannerConfirm}
          onCancel={onListingBannerCancel}
          viewHeight={102}
          outputHeight={256}
        />
      )}
      <ImageEditor
        image={shopBannerEditItem as any}
        open={!!shopBannerEditItem}
        onClose={onCloseShopBannerEditItem}
        onApply={onShopBannerImageEditorApply as any}
      />
    </>
  );
};

export default ShopBannerEditor;

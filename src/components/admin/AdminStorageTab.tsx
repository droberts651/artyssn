import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import { getErrorMessage } from "@/lib/errorUtils";
import { Artist } from "@/hooks/useAdminData";
import { formatLongDate } from "@/lib/dateUtils";

type BucketUsage = { bucket: string; bytes: number; fileCount: number };
type FolderUsage = { folder: string | null; bytes: number; fileCount: number };
type OwnerUsage = { ownerId: string | null; bytes: number; fileCount: number };

type StorageUsage = {
  buckets: BucketUsage[];
  itemMediaFolders: FolderUsage[];
  topOwners: OwnerUsage[];
  computedAt: string;
};

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${i === 0 ? value : value.toFixed(2)} ${units[i]}`;
};

// Supabase Free plan's storage cap (per supabase.com/pricing) — this project
// is on Free as of writing. Egress/bandwidth isn't shown alongside this:
// Supabase's Management API has no endpoint that exposes usage/egress bytes
// (checked against their full API spec), so unlike storage — which is
// computed directly from this project's own storage.objects records — there's
// no source of truth we can pull that number from automatically.
const FREE_TIER_STORAGE_BYTES = 1 * 1024 * 1024 * 1024; // 1 GB

const usageColor = (percent: number): string =>
  percent >= 90 ? "text-red-600" : percent >= 70 ? "text-amber-600" : "text-gray-800";

const usageBarColor = (percent: number): string =>
  percent >= 90 ? "bg-red-500" : percent >= 70 ? "bg-amber-500" : "bg-[#4A90A4]";

const AdminStorageTab = ({ artists }: { artists: Artist[] }) => {
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchUsage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc("admin_storage_usage");
      if (rpcError) throw new Error(rpcError.message);
      setUsage(data as StorageUsage);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsage(); }, [fetchUsage]);

  const artistLabel = (ownerId: string | null): string => {
    if (!ownerId) return "(unknown)";
    const artist = artists.find((a) => a.id === ownerId);
    if (!artist) return `${ownerId.slice(0, 8)}…`;
    return artist.store_name || artist.full_name || `${ownerId.slice(0, 8)}…`;
  };

  const totalBytes = usage ? usage.buckets.reduce((sum, b) => sum + b.bytes, 0) : 0;
  const totalFiles = usage ? usage.buckets.reduce((sum, b) => sum + b.fileCount, 0) : 0;
  const storagePercent = Math.min((totalBytes / FREE_TIER_STORAGE_BYTES) * 100, 100);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-800 flex items-center gap-2">
            <HardDrive size={16} className="text-[#4A90A4]" /> Storage Usage
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Computed directly from Supabase Storage records — use this if the project dashboard's own usage figure looks off.
            {usage && <> Last computed {formatLongDate(usage.computedAt)}.</>}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchUsage} disabled={loading}>
          {loading ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <RefreshCw size={14} className="mr-1.5" />}
          Refresh
        </Button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 text-red-700 text-sm rounded-lg px-4 py-3">
          Failed to load storage usage: {error}
        </div>
      )}

      {loading && !usage ? (
        <p className="text-sm text-gray-600 text-center py-16">Loading storage usage…</p>
      ) : usage && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: "Total Files", value: totalFiles.toLocaleString(), note: "across all buckets" },
              { label: "Buckets", value: usage.buckets.length.toLocaleString(), note: "in use" },
            ].map(({ label, value, note }) => (
              <div key={label} className="bg-white rounded-xl border border-gray-100 px-5 py-4">
                <p className="text-xs text-gray-600 mb-1">{label}</p>
                <p className="text-2xl font-bold text-gray-800">{value}</p>
                <p className="text-xs text-gray-500 mt-0.5">{note}</p>
              </div>
            ))}
            <div className="bg-white rounded-xl border border-gray-100 px-5 py-4 sm:col-span-1">
              <p className="text-xs text-gray-600 mb-1">Total Storage</p>
              <p className={`text-2xl font-bold ${usageColor(storagePercent)}`}>
                {formatBytes(totalBytes)} <span className="text-sm font-normal text-gray-500">/ 1 GB</span>
              </p>
              <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden mt-2">
                <div
                  className={`h-full rounded-full transition-all ${usageBarColor(storagePercent)}`}
                  style={{ width: `${Math.max(storagePercent, storagePercent > 0 ? 2 : 0)}%` }}
                />
              </div>
              <p className={`text-xs mt-1 ${usageColor(storagePercent)}`}>
                {storagePercent.toFixed(1)}% of free tier limit
              </p>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-100 text-amber-800 text-xs rounded-lg px-4 py-3">
            Egress/bandwidth usage isn't shown here — Supabase's Management API doesn't expose a usage endpoint for it, so there's no way for this dashboard to compute it automatically (unlike storage, which is read directly from this project's own records). The free tier's egress cap is 5 GB egress + 5 GB cached egress/month; check the project's own Usage page in the Supabase dashboard for the current figure.
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-100 p-6">
              <h3 className="text-sm font-semibold text-gray-800 mb-4">By Bucket</h3>
              {usage.buckets.length === 0 ? (
                <p className="text-sm text-gray-600 text-center py-8">No files found.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-500 border-b border-gray-100">
                      <th className="text-left pb-2 font-medium">Bucket</th>
                      <th className="text-right pb-2 font-medium">Files</th>
                      <th className="text-right pb-2 font-medium">Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {usage.buckets.map((b) => (
                      <tr key={b.bucket} className="hover:bg-gray-50/50">
                        <td className="py-2 pr-4 text-gray-700">{b.bucket}</td>
                        <td className="py-2 text-right text-gray-600">{b.fileCount.toLocaleString()}</td>
                        <td className="py-2 text-right text-gray-800 font-medium">{formatBytes(b.bytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-100 p-6">
              <h3 className="text-sm font-semibold text-gray-800 mb-4">item-media by Type</h3>
              {usage.itemMediaFolders.length === 0 ? (
                <p className="text-sm text-gray-600 text-center py-8">No files found.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-500 border-b border-gray-100">
                      <th className="text-left pb-2 font-medium">Type</th>
                      <th className="text-right pb-2 font-medium">Files</th>
                      <th className="text-right pb-2 font-medium">Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {usage.itemMediaFolders.map((f) => (
                      <tr key={f.folder ?? "(none)"} className="hover:bg-gray-50/50">
                        <td className="py-2 pr-4 text-gray-700">{f.folder ?? "(none)"}</td>
                        <td className="py-2 text-right text-gray-600">{f.fileCount.toLocaleString()}</td>
                        <td className="py-2 text-right text-gray-800 font-medium">{formatBytes(f.bytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-100 p-6">
            <h3 className="text-sm font-semibold text-gray-800 mb-4">Top Artists by Storage Used</h3>
            <p className="text-xs text-gray-500 mb-4">
              Combined usage across item-media and artist-banners uploads. Useful for spotting outliers driving overall usage.
            </p>
            {usage.topOwners.length === 0 ? (
              <p className="text-sm text-gray-600 text-center py-8">No files found.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-gray-500 border-b border-gray-100">
                    <th className="text-left pb-2 font-medium">Artist</th>
                    <th className="text-right pb-2 font-medium">Files</th>
                    <th className="text-right pb-2 font-medium">Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {usage.topOwners.map((o) => (
                    <tr key={o.ownerId ?? "(unknown)"} className="hover:bg-gray-50/50">
                      <td className="py-2 pr-4 text-gray-700">{artistLabel(o.ownerId)}</td>
                      <td className="py-2 text-right text-gray-600">{o.fileCount.toLocaleString()}</td>
                      <td className="py-2 text-right text-gray-800 font-medium">{formatBytes(o.bytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AdminStorageTab;

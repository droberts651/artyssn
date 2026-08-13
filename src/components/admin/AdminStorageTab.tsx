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
              { label: "Total Storage", value: formatBytes(totalBytes), note: "across all buckets" },
              { label: "Total Files", value: totalFiles.toLocaleString(), note: "across all buckets" },
              { label: "Buckets", value: usage.buckets.length.toLocaleString(), note: "in use" },
            ].map(({ label, value, note }) => (
              <div key={label} className="bg-white rounded-xl border border-gray-100 px-5 py-4">
                <p className="text-xs text-gray-600 mb-1">{label}</p>
                <p className="text-2xl font-bold text-gray-800">{value}</p>
                <p className="text-xs text-gray-500 mt-0.5">{note}</p>
              </div>
            ))}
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

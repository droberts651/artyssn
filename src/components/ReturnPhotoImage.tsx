import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

interface ReturnPhotoImageProps {
  // Storage path within the return-photos bucket (e.g. "customer/{order_id}.jpg"),
  // not a URL — the bucket is private, so nothing renders anything usable
  // as a plain <img src> without being signed first.
  path: string;
  alt: string;
  className?: string;
}

// Resolves a return-photos storage path to a short-lived signed URL on
// mount and renders it, linked to the full-size image. Access is still
// gated by RLS (public.can_access_return_photo) — this component doesn't
// grant anything, it just fetches whatever the caller's own session is
// actually allowed to see (customer who owns the order, the order's
// artist, or an admin).
export default function ReturnPhotoImage({ path, alt, className }: ReturnPhotoImageProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setFailed(false);
    supabase.storage
      .from("return-photos")
      .createSignedUrl(path, 3600)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setFailed(true);
          return;
        }
        setUrl(data.signedUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  if (failed) {
    return (
      <div className={className} title="Couldn't load this photo">
        <span className="sr-only">{alt} — failed to load</span>
      </div>
    );
  }

  if (!url) {
    return <div className={`${className ?? ""} bg-gray-100 animate-pulse`} aria-label={`Loading ${alt}`} />;
  }

  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      <img src={url} alt={alt} loading="lazy" className={className} />
    </a>
  );
}

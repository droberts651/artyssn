import { useEffect, useState, useCallback } from "react";

// Computes a max-height (px) that makes an element fit exactly within the
// remaining viewport height below its own top offset, minus a bottom
// margin — so it can scroll independently within the visible screen rather
// than needing the whole page to scroll past it. Measures live via the
// element's own position (not a guessed magic number for navbar height,
// page header content, etc.), so it stays correct regardless of what's
// above it or how that changes.
//
// Only active at the lg breakpoint (1024px) and up — below that, callers
// are expected to fall back to normal page flow/scroll (matching every
// other lg:-prefixed responsive class already in use around this), so
// maxHeight comes back null and the caller should treat that as "no cap".
//
// Uses a callback ref (state), not a plain useRef — the target element can
// mount/unmount independently of this hook (e.g. a tab that isn't always
// rendered), and a plain ref's identity change doesn't trigger a re-render
// or re-run any effect on its own, so measurement would silently go stale
// the first time the element remounts after being hidden.
export const useViewportHeightCap = (bottomMargin = 32) => {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => setNode(el), []);

  useEffect(() => {
    if (!node) return;

    const recompute = () => {
      if (window.innerWidth < 1024) {
        setMaxHeight(null);
        return;
      }
      const top = node.getBoundingClientRect().top;
      setMaxHeight(Math.max(200, window.innerHeight - top - bottomMargin));
    };

    recompute();
    window.addEventListener("resize", recompute);
    return () => window.removeEventListener("resize", recompute);
  }, [node, bottomMargin]);

  return { ref, maxHeight };
};

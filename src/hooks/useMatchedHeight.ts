import { useEffect, useState, useCallback } from "react";

// Measures two elements' natural (unconstrained) content heights and
// returns the SHORTER of the two, to cap both to that same height — the
// shorter one then displays its full natural height with nothing hidden,
// while the taller one gets a real, working scrollbar. Built for two
// side-by-side panels whose content heights don't naturally match (e.g. a
// form with labels/help text next to a live preview with none) but that a
// user wants to manually scroll against each other to line specific
// content up, without an arbitrary fixed cap (like a flat vh value)
// needlessly truncating whichever one happens to be naturally shorter.
//
// Only active at the lg breakpoint (1024px) and up, matching every other
// lg:-prefixed responsive class this gets used alongside — below that,
// matchedHeight comes back null and callers should fall back to no cap.
//
// Uses callback refs (state), not plain useRef — either panel can
// mount/unmount independently (e.g. a tab that isn't always rendered), and
// a plain ref's identity change doesn't trigger a re-render or re-run any
// effect on its own, so measurement would go stale the first time a panel
// remounts after being hidden.
export const useMatchedHeight = () => {
  const [nodeA, setNodeA] = useState<HTMLElement | null>(null);
  const [nodeB, setNodeB] = useState<HTMLElement | null>(null);
  const [matchedHeight, setMatchedHeight] = useState<number | null>(null);

  const refA = useCallback((el: HTMLElement | null) => setNodeA(el), []);
  const refB = useCallback((el: HTMLElement | null) => setNodeB(el), []);

  useEffect(() => {
    if (!nodeA || !nodeB) return;

    const recompute = () => {
      if (window.innerWidth < 1024) {
        setMatchedHeight(null);
        return;
      }
      // scrollHeight reports the full natural content height regardless of
      // whether overflow is currently clipping it from a prior computation
      // — safe to re-measure directly off the same elements the cap gets
      // applied to, no separate "unclipped" copy needed.
      setMatchedHeight(Math.min(nodeA.scrollHeight, nodeB.scrollHeight));
    };

    recompute();

    // Re-measures on either panel's content changing (typing, adding
    // blocks, images loading) and on viewport resize.
    const observer = new ResizeObserver(recompute);
    observer.observe(nodeA);
    observer.observe(nodeB);
    window.addEventListener("resize", recompute);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", recompute);
    };
  }, [nodeA, nodeB]);

  return { refA, refB, matchedHeight };
};

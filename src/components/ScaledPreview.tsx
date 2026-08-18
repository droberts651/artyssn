import { useEffect, useRef, useState, type ReactNode } from "react";

// Renders `children` at a fixed reference width (matching some real page's
// actual content width) and visually scales the whole thing down to fit
// whatever width is actually available — so text wrapping, image/text
// ratios, and spacing all match the real page exactly, just shown smaller.
// A plain "shrink the container" approach can't do this: percentage-based
// layouts (e.g. bio/story block widthPct) look proportionally identical at
// any width, but text reflows differently at different absolute widths —
// that mismatch is what made a preview column narrower than the real page
// look unbalanced even though it renders the exact same component.
const ScaledPreview = ({ referenceWidth, children }: { referenceWidth: number; children: ReactNode }) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [naturalHeight, setNaturalHeight] = useState(0);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    // Never scale up past 1:1 — if the column happens to be wider than the
    // reference width, render at natural size rather than blow it up.
    const recompute = () => {
      setScale(Math.min(1, outer.clientWidth / referenceWidth));
      setNaturalHeight(inner.scrollHeight);
    };

    recompute();

    // Re-measures on column resize (viewport changes) AND on content resize
    // (images finishing loading, blocks added/removed) — no manual onLoad
    // wiring needed, ResizeObserver picks both up automatically.
    const observer = new ResizeObserver(recompute);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [referenceWidth]);

  return (
    // Fixed to the scaled-down height so the transform (which doesn't affect
    // normal layout flow) doesn't leave dead whitespace below equal to the
    // untransformed height. overflowY: auto (not hidden) is a safety net,
    // not the normal case — a +2px rounding buffer means the computed
    // height should match almost exactly and no scrollbar shows, but if a
    // measurement ever lags behind a content change, this scrolls instead
    // of silently clipping content with no way to reach it.
    <div ref={outerRef} style={{ height: naturalHeight * scale + 2, overflowY: "auto" }}>
      <div
        ref={innerRef}
        style={{ width: referenceWidth, transform: `scale(${scale})`, transformOrigin: "top left" }}
      >
        {children}
      </div>
    </div>
  );
};

export default ScaledPreview;

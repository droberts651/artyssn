import { useCallback, useRef, useState } from "react";

// Rapid-fire changes (e.g. dragging a range slider fires onChange on every
// pixel) are coalesced into a single history entry if they land within this
// window of each other, so one Ctrl+Z undoes "the drag", not one pixel of it.
const GROUP_WINDOW_MS = 500;
const MAX_HISTORY = 50;

type History<T> = { past: T[]; present: T; future: T[] };

export const useUndoableState = <T,>(initial: T) => {
  const [history, setHistory] = useState<History<T>>({ past: [], present: initial, future: [] });
  const groupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const endGroup = () => {
    if (groupTimerRef.current) {
      clearTimeout(groupTimerRef.current);
      groupTimerRef.current = null;
    }
  };

  const setState = useCallback((updater: T | ((prev: T) => T)) => {
    // Captured before scheduling the update below — setHistory's updater callback
    // runs during React's render phase, not synchronously here, so reading the ref
    // *inside* that callback would see whatever this call sets it to next, not the
    // value from before this call.
    const isSameGroup = groupTimerRef.current !== null;

    setHistory((h) => {
      const nextPresent = typeof updater === "function" ? (updater as (prev: T) => T)(h.present) : updater;
      const nextPast = isSameGroup ? h.past : [...h.past, h.present].slice(-MAX_HISTORY);
      return { past: nextPast, present: nextPresent, future: [] };
    });

    if (groupTimerRef.current) clearTimeout(groupTimerRef.current);
    groupTimerRef.current = setTimeout(() => { groupTimerRef.current = null; }, GROUP_WINDOW_MS);
  }, []);

  const undo = useCallback(() => {
    endGroup();
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return { past: h.past.slice(0, -1), present: previous, future: [h.present, ...h.future] };
    });
  }, []);

  const redo = useCallback(() => {
    endGroup();
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const [next, ...rest] = h.future;
      return { past: [...h.past, h.present], present: next, future: rest };
    });
  }, []);

  // Swaps in a fresh value with no history — for "switching context" moments
  // (opening a different story to edit, starting a new one) where the old
  // undo stack shouldn't carry over and apply to unrelated content.
  const reset = useCallback((value: T) => {
    endGroup();
    setHistory({ past: [], present: value, future: [] });
  }, []);

  return {
    state: history.present,
    setState,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    reset,
  };
};

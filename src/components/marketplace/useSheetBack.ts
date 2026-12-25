import { useCallback, useEffect, useRef } from "react";

const MARKER = "__rrobaExploreSheet";

type SheetHistoryState = Record<string, unknown> & { [MARKER]?: string };

/**
 * Gives an Explore sheet a real history entry. Android/browser back closes the
 * sheet first; closing it with X, Escape or the backdrop consumes that entry.
 * Nested sheets are safe: a parent stays open when its child is dismissed.
 */
export function useSheetBack(open: boolean, onOpenChange: (open: boolean) => void) {
  const callbackRef = useRef(onOpenChange);
  callbackRef.current = onOpenChange;
  const tokenRef = useRef<string | null>(null);
  const afterCloseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) return;
    const token = `sheet-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    tokenRef.current = token;
    const current = (window.history.state ?? {}) as SheetHistoryState;
    window.history.pushState({ ...current, [MARKER]: token }, "");

    const onPopState = () => {
      const state = (window.history.state ?? {}) as SheetHistoryState;
      // A child sheet can reveal its parent's entry. Only the sheet whose
      // entry was actually left should close.
      if (state[MARKER] === token) return;
      tokenRef.current = null;
      callbackRef.current(false);
      const afterClose = afterCloseRef.current;
      afterCloseRef.current = null;
      afterClose?.();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (tokenRef.current !== token) return;
      tokenRef.current = null;
      const state = (window.history.state ?? {}) as SheetHistoryState;
      if (state[MARKER] === token) window.history.back();
    };
  }, [open]);

  const close = useCallback((afterClose?: () => void) => {
    const token = tokenRef.current;
    const state = (window.history.state ?? {}) as SheetHistoryState;
    if (token && state[MARKER] === token) {
      afterCloseRef.current = afterClose ?? null;
      window.history.back();
    } else {
      callbackRef.current(false);
      afterClose?.();
    }
  }, []);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) callbackRef.current(true);
      else close();
    },
    [close],
  );

  return { close, handleOpenChange };
}

import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";

const MARKER = "__rrobaExploreSheet";

type SheetHistoryState = Record<string, unknown> & { [MARKER]?: string };

/**
 * Gives an Explore sheet a real history entry. Android/browser back closes the
 * sheet first; closing it with X, Escape or the backdrop consumes that entry.
 * Nested sheets are safe: a parent stays open when its child is dismissed.
 */
export function useSheetBack(open: boolean, onOpenChange: (open: boolean) => void, canClose: () => boolean = () => true) {
  const { history } = useRouter();
  const mounted = useRef(false);
  const closing = useRef(false);
  const canCloseRef = useRef(canClose);
  canCloseRef.current = canClose;
  const callbackRef = useRef(onOpenChange);
  callbackRef.current = onOpenChange;
  const tokenRef = useRef<string | null>(null);
  const afterCloseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) return;
    mounted.current = true;
    closing.current = false;
    const token = tokenRef.current ?? crypto.randomUUID();
    tokenRef.current = token;
    const current = (window.history.state ?? {}) as SheetHistoryState;
    if (current[MARKER] !== token) {
      history.push(history.location.href, { ...history.location.state, [MARKER]: token });
      history.flush();
    }

    const onPopState = () => {
      const state = (window.history.state ?? {}) as SheetHistoryState;
      // A child sheet can reveal its parent's entry. Only the sheet whose
      // entry was actually left should close.
      if (state[MARKER] === token) return;
      tokenRef.current = null;
      callbackRef.current(false);
      const afterClose = afterCloseRef.current;
      afterCloseRef.current = null;
      queueMicrotask(() => afterClose?.());
    };
    const unblock = history.block({ blockerFn: ({ action }) => action === "BACK" && history.location.state[MARKER] === token && !canCloseRef.current() });
    window.addEventListener("popstate", onPopState);
    return () => {
      unblock();
      window.removeEventListener("popstate", onPopState);
      mounted.current = false;
      queueMicrotask(() => {
        if (mounted.current || tokenRef.current !== token) return;
        tokenRef.current = null;
        if (history.location.state[MARKER] === token) history.back();
      });
    };
  }, [open, history]);

  const close = useCallback((afterClose?: () => void) => {
    if (closing.current || !canCloseRef.current()) return;
    const token = tokenRef.current;
    const state = (window.history.state ?? {}) as SheetHistoryState;
    if (token && state[MARKER] === token) {
      closing.current = true;
      afterCloseRef.current = afterClose ?? null;
      history.back();
    } else {
      callbackRef.current(false);
      afterClose?.();
    }
  }, [history]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) callbackRef.current(true);
      else close();
    },
    [close],
  );

  return { close, handleOpenChange };
}

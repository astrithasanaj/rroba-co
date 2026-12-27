import { swipeCompletes, swipeSettleDuration } from "@/lib/swipe-lifecycle";
import { usePageBack } from "@/hooks/usePageBack";
import { hasPageOrigin } from "@/lib/page-navigation";
import { usesNativeSwipe } from "@/lib/native-swipe-policy";
import { useRef, useEffect, useState } from "react";

const EDGE_THRESHOLD = 20;
const EASING = "cubic-bezier(0.25, 0.46, 0.45, 0.94)";

/**
 * iOS-style swipe-back gesture.
 * Attach the returned refs/handlers to a full-viewport wrapper.
 */
export function useSwipeBack(enabled: boolean = true, onBack?: () => void) {
  const [nativeSwipe, setNativeSwipe] = useState(false);
  useEffect(() => { setNativeSwipe(usesNativeSwipe(navigator.userAgent)); }, []);
  const webSwipeEnabled = enabled && !nativeSwipe;
  const goBack = usePageBack();
  const navigating = useRef(false);
  const reducedMotion = useRef(false);
  const completionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(completionTimer.current), []);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const active = useRef(false);
  const canGoBack = useRef(true);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    // If there's no history to go back to, disable.
    try {
      canGoBack.current = hasPageOrigin(window.history.state ?? {});
    } catch {
      canGoBack.current = false;
    }
  }, []);

  useEffect(() => {
    const element = pageRef.current;
    if (!webSwipeEnabled || !element) return;
    const preventNativeScroll = (event: globalThis.TouchEvent) => {
      if (active.current && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", preventNativeScroll, { passive: false });
    return () => element.removeEventListener("touchmove", preventNativeScroll);
  }, [webSwipeEnabled]);

  const reset = () => {
    touchStartX.current = null;
    touchStartY.current = null;
    active.current = false;
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (!webSwipeEnabled || usesNativeSwipe(navigator.userAgent) || navigating.current) return;
    canGoBack.current = hasPageOrigin(window.history.state ?? {});
    if (!canGoBack.current && !onBackRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (touch.clientX > EDGE_THRESHOLD) return;

    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        ".image-carousel, .category-scroll, .bottom-sheet, [data-no-swipe-back], [data-radix-scroll-area-viewport]"
      )
    ) {
      return;
    }

    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
    active.current = false;
    if (pageRef.current) pageRef.current.style.transition = "none";
    if (overlayRef.current) overlayRef.current.style.transition = "none";
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - (touchStartY.current ?? 0);

    if (!active.current) {
      if (Math.abs(dy) > Math.abs(dx)) {
        reset();
        return;
      }
      if (dx < 8) return;
      active.current = true;
    }

    if (dx < 0 || reducedMotion.current) return;

    if (pageRef.current) {
      pageRef.current.style.transform = `translateX(${dx}px)`;
    }
    if (overlayRef.current) {
      const progress = Math.min(1, dx / window.innerWidth);
      overlayRef.current.style.opacity = String(0.4 - progress * 0.4);
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const touch = e.changedTouches[0];
    if (!touch) { onTouchCancel(); return; }
    const dx = touch.clientX - touchStartX.current;
    const screenWidth = window.innerWidth;
    const wasActive = active.current;
    reset();

    if (!pageRef.current) return;
    const duration = swipeSettleDuration(reducedMotion.current);
    pageRef.current.style.transition = duration ? `transform ${duration}ms ${EASING}` : "none";
    if (overlayRef.current) {
      overlayRef.current.style.transition = duration ? `opacity ${duration}ms ${EASING}` : "none";
    }

    if (swipeCompletes(wasActive, dx, screenWidth)) {
      if (!reducedMotion.current) pageRef.current.style.transform = `translateX(${screenWidth}px)`;
      if (overlayRef.current) overlayRef.current.style.opacity = "0";
      navigating.current = true;
      const finish = () => {
        if (onBackRef.current) onBackRef.current();
        else goBack();
        navigating.current = false;
        if (pageRef.current) { pageRef.current.style.transition = "none"; pageRef.current.style.transform = "translateX(0)"; }
        if (overlayRef.current) { overlayRef.current.style.transition = "none"; overlayRef.current.style.opacity = "0.4"; }
      };
      if (duration === 0) finish();
      else completionTimer.current = setTimeout(finish, duration);
    } else {
      pageRef.current.style.transform = "translateX(0)";
      if (overlayRef.current) overlayRef.current.style.opacity = "0.4";
    }
  };

  const onTouchCancel = () => {
    clearTimeout(completionTimer.current);
    navigating.current = false;
    reset();
    if (pageRef.current) { pageRef.current.style.transition = "none"; pageRef.current.style.transform = "translateX(0)"; }
    if (overlayRef.current) { overlayRef.current.style.transition = "none"; overlayRef.current.style.opacity = "0.4"; }
  };

  return { nativeSwipe, pageRef, overlayRef, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel };
}

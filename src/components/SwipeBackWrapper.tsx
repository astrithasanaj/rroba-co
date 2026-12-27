import { ReactNode } from "react";
import { useSwipeBack } from "@/hooks/useSwipeBack";

interface SwipeBackWrapperProps {
  children: ReactNode;
  enabled?: boolean;
  className?: string;
  onBack?: () => void;
}

/**
 * Wraps a page with iOS-style swipe-back gesture support.
 * Web swipe slides the current page over a fading backdrop, not a rendered
 * previous page. The reversible Despia-iOS test leaves the gesture to native.
 */
export function SwipeBackWrapper({
  children,
  enabled = true,
  className,
  onBack,
}: SwipeBackWrapperProps) {
  const { nativeSwipe, pageRef, overlayRef, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel } =
    useSwipeBack(enabled, onBack);

  return (
    <>
      {!nativeSwipe && <div
        ref={overlayRef}
        className="rroba-swipe-overlay"
        aria-hidden
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,1)",
          opacity: 0.4,
          pointerEvents: "none",
          zIndex: 0,
        }}
      />}
      <div
        ref={pageRef}
        onTouchStart={nativeSwipe ? undefined : onTouchStart}
        onTouchMove={nativeSwipe ? undefined : onTouchMove}
        onTouchEnd={nativeSwipe ? undefined : onTouchEnd}
        onTouchCancel={nativeSwipe ? undefined : onTouchCancel}
        className={`rroba-swipe-page ${className ?? ""}`}
        style={{
          position: "relative",
          minHeight: "calc(100dvh - var(--rroba-frame-inset, 0px))",
          background: "var(--brand-surface)",
          // Preserve the existing containing block for fixed children/safe-area geometry.
          // Native mode never writes a transform or starts a transition.
          willChange: "transform",
          touchAction: nativeSwipe ? "auto" : "pan-y",
          zIndex: 1,
        }}
      >
        {children}
      </div>
    </>
  );
}

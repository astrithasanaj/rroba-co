import { useEffect, type RefObject } from "react";
import { chatViewportHeight } from "@/lib/chat-viewport";
import type { ChatDiagnosticRecorder } from "@/hooks/useChatDiagnostics";

/** One chat-local compensation, measured against its actual shell rather than
 * the window, so a natively resized WebView is never compensated twice. */
export function useChatViewport(
  pageRef: RefObject<HTMLDivElement | null>,
  scrollRef: RefObject<HTMLDivElement | null>,
  composerRef: RefObject<HTMLFormElement | null>,
  nearBottomRef: RefObject<boolean>,
  record: ChatDiagnosticRecorder,
) {
  useEffect(() => {
    const page = pageRef.current;
    const parent = page?.parentElement;
    if (!page || !parent) return;
    // Chat alone locks the document. Restore everything on navigation; no other
    // screen inherits the keyboard policy or this scroll lock.
    const body = document.body;
    const root = document.documentElement;
    const previousBody = body.style.cssText;
    const previousOverflow = root.style.overflow;
    const previousScroll = { x: window.scrollX, y: window.scrollY };
    body.style.position = "fixed";
    body.style.inset = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    root.style.overflow = "hidden";
    let disposed = false;
    let restoreNative: (() => void) | undefined;
    if (navigator.userAgent.toLowerCase().includes("despia")) {
      // Client-only import: the documented SDK queues native commands.
      void import("despia-native").then(({ default: despia }) => {
        if (disposed) return;
        despia("preventdefault://autoscroll?enabled=false");
        record("native-autoscroll-requested");
        restoreNative = () => despia("preventdefault://autoscroll?enabled=true");
      }).catch(() => record("native-bridge-error"));
    }
    const vv = window.visualViewport;
    let restingHeight = window.innerHeight;
    let restingWidth = window.innerWidth;
    const update = () => {
      if (restingWidth !== window.innerWidth) {
        restingWidth = window.innerWidth;
        restingHeight = window.innerHeight;
      }
      const bounds = parent.getBoundingClientRect();
      const height = chatViewportHeight(parent.clientHeight, bounds.top, window.innerHeight, vv?.height ?? window.innerHeight);
      page.style.top = "0px";
      page.style.bottom = "auto";
      page.style.height = `${height}px`;
      const typing = !!composerRef.current?.contains(document.activeElement);
      if (!typing) restingHeight = Math.max(restingHeight, window.innerHeight);
      page.dataset["keyboard"] = String(Math.min(window.innerHeight, vv?.height ?? window.innerHeight) < restingHeight);
      record("viewport", { innerHeight: window.innerHeight, visualHeight: vv?.height ?? window.innerHeight, offsetTop: vv?.offsetTop ?? 0, parentTop: bounds.top, parentHeight: parent.clientHeight, height, typing, scrollY: window.scrollY });
      const scroll = scrollRef.current;
      if (scroll && nearBottomRef.current) scroll.scrollTop = scroll.scrollHeight;
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    page.addEventListener("focusin", update);
    page.addEventListener("focusout", update);
    const observer = new ResizeObserver(update);
    observer.observe(parent);
    if (composerRef.current) observer.observe(composerRef.current);
    return () => {
      disposed = true;
      restoreNative?.();
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      page.removeEventListener("focusin", update);
      page.removeEventListener("focusout", update);
      observer.disconnect();
      body.style.cssText = previousBody;
      root.style.overflow = previousOverflow;
      window.scrollTo(previousScroll.x, previousScroll.y);
    };
  }, [pageRef, scrollRef, composerRef, nearBottomRef, record]);
}

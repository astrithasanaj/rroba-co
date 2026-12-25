import { useEffect, type RefObject } from "react";

/** One chat-local compensation, measured against its actual shell rather than
 * the window, so a natively resized WebView is never compensated twice. */
export function useChatViewport(
  pageRef: RefObject<HTMLDivElement | null>,
  scrollRef: RefObject<HTMLDivElement | null>,
  composerRef: RefObject<HTMLFormElement | null>,
  nearBottomRef: RefObject<boolean>,
) {
  useEffect(() => {
    const page = pageRef.current;
    const parent = page?.parentElement;
    if (!page || !parent) return;
    const vv = window.visualViewport;
    let restingHeight = window.innerHeight;
    const update = () => {
      const bounds = parent.getBoundingClientRect();
      const visibleTop = vv?.offsetTop ?? 0;
      const visibleBottom = visibleTop + (vv?.height ?? window.innerHeight);
      const top = Math.max(0, visibleTop - bounds.top);
      const bottom = Math.max(0, bounds.bottom - visibleBottom);
      // Zero is essential: removing bottom makes this absolute flex container
      // content-sized and puts the composer immediately below a short history.
      page.style.top = `${top}px`;
      page.style.bottom = `${bottom}px`;
      const typing = !!composerRef.current?.contains(document.activeElement);
      if (!typing) restingHeight = Math.max(restingHeight, window.innerHeight);
      page.dataset["keyboard"] = String(bottom > 0 || (typing && window.innerHeight < restingHeight));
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
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      page.removeEventListener("focusin", update);
      page.removeEventListener("focusout", update);
      observer.disconnect();
    };
  }, [pageRef, scrollRef, composerRef, nearBottomRef]);
}

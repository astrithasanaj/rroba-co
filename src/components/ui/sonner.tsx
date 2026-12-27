import { useEffect, useState } from "react";
import { CheckCircle2, Info, TriangleAlert, CircleAlert } from "lucide-react";
import { Toaster as Sonner, toast, useSonner } from "sonner";
import { toastDefaultDuration, toastTopOffset } from "@/lib/toast-presentation";
import "./sonner.css";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const { toasts } = useSonner();

  useEffect(() => {
    // Updating the same ID preserves the original type, action and callbacks.
    // Explicit durations (including Infinity) and interactive/loading toasts stay intact.
    for (const item of toasts) {
      if (item.duration === undefined && !item.action && !item.cancel && !item.promise && item.type !== "loading") {
        toast.message(item.title, { id: item.id, duration: toastDefaultDuration(item.type) });
      }
    }
  }, [toasts]);

  useEffect(() => {
    if (!container) return;
    const probe = document.createElement("span");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;top:var(--rroba-safe-top);width:0;height:0;pointer-events:none;visibility:hidden";
    document.body.append(probe);
    let frame = 0;
    const measure = () => {
      const safeTop = probe.getBoundingClientRect().top;
      const bottoms: number[] = [];
      for (const header of document.querySelectorAll<HTMLElement>("header, .type-nav-header, .type-picker-header")) {
        if (header.closest('[inert], [aria-hidden="true"]') || header.getClientRects().length === 0) continue;
        const bounds = header.getBoundingClientRect();
        const style = getComputedStyle(header);
        // Covered page headers must not override the active sheet navigation.
        const hit = document.elementsFromPoint(bounds.left + bounds.width / 2, Math.max(safeTop, bounds.top) + Math.min(8, bounds.height / 2)).find((element) => !container.contains(element));
        if (hit && !header.contains(hit)) continue;
        // Only navigation in the top band, not content section headers lower down.
        if (bounds.top <= safeTop + 80 && bounds.bottom > safeTop && style.visibility !== "hidden" && style.display !== "none") bottoms.push(bounds.bottom);
      }
      const top = `${toastTopOffset(safeTop, bottoms)}px`;
      if (container.style.getPropertyValue("--rroba-toast-top") !== top) container.style.setProperty("--rroba-toast-top", top);
      frame = container.childElementCount > 0 ? requestAnimationFrame(measure) : 0;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      probe.remove();
    };
  }, [container]);

  return (
    <Sonner
      ref={setContainer}
      position="top-center"
      className="rroba-toaster"
      offset={{ top: "var(--rroba-toast-top, calc(var(--rroba-safe-top) + 12px))", left: 16, right: 16 }}
      mobileOffset={{ top: "var(--rroba-toast-top, calc(var(--rroba-safe-top) + 12px))", left: 16, right: 16 }}
      expand
      gap={10}
      duration={4000}
      icons={{ success: <CheckCircle2 size={20} />, info: <Info size={20} />, error: <CircleAlert size={20} />, warning: <TriangleAlert size={20} /> }}
      toastOptions={{ classNames: { toast: "rroba-toast" } }}
      {...props}
    />
  );
};

export { Toaster };

import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { TransformWrapper, TransformComponent, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { useTranslation } from "@/i18n";
import { productImageGesture, productImageIndex } from "./product-image-gestures";

type Props = {
  images: string[];
  alt: string;
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
};

/** Only mounted by the explicitly enabled product gallery; no fetches or signing. */
export function ProductImageViewer({ images, alt, index, onIndexChange, onClose }: Props) {
  const { history } = useRouter();
  const { t } = useTranslation();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const historyToken = useRef<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);
  const mounted = useRef(false);
  const marker = "__rrobaProductViewer";
  useEffect(() => {
    mounted.current = true;
    const token = historyToken.current ?? crypto.randomUUID();
    historyToken.current = token;
    // One same-URL entry is necessary even for a directly opened/shared product:
    // browser back can otherwise leave the document before a blocker runs.
    if (window.history.state?.[marker] !== token) {
      history.push(history.location.href, { ...history.location.state, __rrobaProductViewer: token });
      history.flush();
    }
    const back = () => {
      if (window.history.state?.[marker] === token) return;
      historyToken.current = null;
      onCloseRef.current();
    };
    window.addEventListener("popstate", back);
    return () => {
      mounted.current = false;
      if (closeTimer.current) clearTimeout(closeTimer.current);
      window.removeEventListener("popstate", back);
      // Do not consume the entry during development effect replay.
      queueMicrotask(() => {
        if (!mounted.current && historyToken.current === token && window.history.state?.[marker] === token) {
          historyToken.current = null;
          history.back();
        }
      });
    };
  }, []);
  const close = () => {
    if (closeTimer.current) return;
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      if (historyToken.current && window.history.state?.[marker] === historyToken.current) history.back();
      else onCloseRef.current();
    }, reducedMotion ? 0 : 140);
  };
  const [scale, setScale] = useState(1);
  const [failed, setFailed] = useState(false);
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const attachSurface = useCallback((node: HTMLDivElement | null) => {
    surfaceRef.current = node;
    setSurface(node);
  }, []);
  const zoomRef = useRef<ReactZoomPanPinchRef | null>(null);
  const lastTap = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastZoom = useRef(0);
  const pointerType = useRef("mouse");
  const gesture = useRef<{ x: number; y: number; scale: number; multi: boolean; time: number } | null>(null);

  useEffect(() => {
    if (!surface) return;
    const measure = () => setArea({ width: surface.clientWidth, height: surface.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => setReducedMotion(media.matches);
    motion();
    media.addEventListener("change", motion);
    return () => { observer.disconnect(); media.removeEventListener("change", motion); };
  }, [surface]);

  const changeImage = (next: number) => {
    const valid = productImageIndex(next, images.length);
    if (valid === index) return;
    setScale(1);
    setFailed(false);
    setNatural({ width: 0, height: 0 });
    lastTap.current = null;
    lastZoom.current = 0;
    onIndexChange(valid);
  };
  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) return;
    if (gesture.current) { gesture.current.multi ||= event.touches.length > 1; return; }
    gesture.current = { x: touch.clientX, y: touch.clientY, scale, multi: event.touches.length > 1, time: performance.now() };
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = gesture.current;
    if (event.touches.length) { if (start) start.multi = true; return; }
    gesture.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const time = performance.now();
    if (!start.multi && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) < 8 && time - start.time < 300) {
      const previous = lastTap.current;
      if (previous && time - previous.time < 300 && Math.hypot(touch.clientX - previous.x, touch.clientY - previous.y) < 40) {
        lastTap.current = null;
        toggleZoom(touch.clientX, touch.clientY);
      } else lastTap.current = { x: touch.clientX, y: touch.clientY, time };
      return;
    }
    lastTap.current = null;
    const action = productImageGesture(touch.clientX - start.x, touch.clientY - start.y, Math.max(scale, start.scale), start.multi);
    if (action === "close") close();
    else if (action === "next") changeImage(index + 1);
    else if (action === "previous") changeImage(index - 1);
  };
  const ratio = natural.width && natural.height ? Math.min(area.width / natural.width, area.height / natural.height) : 0;
  const width = ratio ? natural.width * ratio : area.width;
  const height = ratio ? natural.height * ratio : area.height;
  const toggleZoom = (clientX: number, clientY: number) => {
    const ref = zoomRef.current;
    const bounds = surfaceRef.current?.getBoundingClientRect();
    const time = performance.now();
    if (!ref || !bounds || time - lastZoom.current < 50) return;
    lastZoom.current = time;
    const current = ref.instance.state;
    if (current.scale > 1.05) { ref.centerView(1, reducedMotion ? 0 : 180); return; }
    const x = clientX - bounds.left;
    const y = clientY - bounds.top;
    const bounded = (position: number, size: number, viewport: number) => size <= viewport ? (viewport - size) / 2 : Math.max(viewport - size, Math.min(0, position));
    ref.setTransform(
      bounded(x - (x - current.positionX) * 2.5 / current.scale, width * 2.5, area.width),
      bounded(y - (y - current.positionY) * 2.5 / current.scale, height * 2.5, area.height),
      2.5, reducedMotion ? 0 : 180,
    );
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="product-viewer-overlay" data-closing={closing} />
        <DialogPrimitive.Content
          className="product-viewer" aria-describedby={undefined} data-no-swipe-back data-closing={closing}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              if (scale <= 1.01) changeImage(index + (event.key === "ArrowRight" ? 1 : -1));
            }
          }}
        >
          <DialogPrimitive.Title className="sr-only">{t("product.viewer_title")}</DialogPrimitive.Title>
          <div ref={attachSurface} className="product-viewer-surface" data-scale={scale.toFixed(2)}
            onTouchStartCapture={onTouchStart} onTouchEnd={onTouchEnd}
            onPointerDownCapture={(event) => { pointerType.current = event.pointerType; }}
            onMouseDownCapture={(event) => { if (pointerType.current === "touch") { event.preventDefault(); event.stopPropagation(); } }}
            onMouseUpCapture={(event) => { if (pointerType.current === "touch") { event.preventDefault(); event.stopPropagation(); } }}
            onDoubleClickCapture={(event) => { event.preventDefault(); event.stopPropagation(); if (pointerType.current !== "touch") toggleZoom(event.clientX, event.clientY); }}
            onTouchCancelCapture={() => { gesture.current = null; }}>
            {failed ? <p role="status" className="text-white">{t("product.viewer_failed")}</p> : (
              <TransformWrapper key={`${index}-${width}-${height}`} minScale={1} maxScale={4} centerOnInit centerZoomedOut limitToBounds smooth
                wheel={{ disabled: true }} panning={{ disabled: scale <= 1.01, velocityDisabled: true }}
                doubleClick={{ disabled: true }}
                zoomAnimation={{ disabled: reducedMotion }} autoAlignment={{ animationTime: reducedMotion ? 0 : 180 }}
                onInit={(ref) => { zoomRef.current = ref; }}
                onTransform={(ref, state) => { zoomRef.current = ref; setScale(state.scale); }}>
                <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }} contentStyle={{ width: width || "100%", height: height || "100%" }}>
                  <img src={images[index]} alt={`${alt} ${index + 1}`} draggable={false} fetchPriority="high"
                    className="product-viewer-image"
                    onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                    onError={() => setFailed(true)} />
                </TransformComponent>
              </TransformWrapper>
            )}
          </div>
          {images.length > 1 && <div className="product-viewer-counter" aria-live="polite" aria-atomic="true">{index + 1} / {images.length}</div>}
          <button type="button" onClick={() => close()} className="product-viewer-close" aria-label={t("common.close")}>
            <X size={24} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
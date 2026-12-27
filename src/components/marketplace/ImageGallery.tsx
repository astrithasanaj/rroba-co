import { useEffect, useRef, useState } from "react";
import { ProductImageViewer } from "./ProductImageViewer";
import { useTranslation } from "@/i18n";
import {
  TransformWrapper,
  TransformComponent,
  type ReactZoomPanPinchRef,
} from "react-zoom-pan-pinch";

type Props = {
  images: string[];
  alt: string;
  /** Product-only presentation; other gallery consumers keep their existing layout. */
  presentation?: "product";
  fullscreen?: boolean;
};

export function ImageGallery({ images, alt, presentation, fullscreen = false }: Props) {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const wasViewerOpen = useRef(false);
  const tap = useRef({ x: 0, y: 0, moved: false, multi: false });
  const pointers = useRef(new Set<number>());
  const [zoomedIndex, setZoomedIndex] = useState<number | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const multiple = images.length > 1;
  const isZoomed = zoomedIndex !== null;

  useEffect(() => {
    if (!viewerOpen && wasViewerOpen.current) {
      const slide = scrollerRef.current?.children[active];
      if (slide instanceof HTMLElement) slide.focus({ preventScroll: true });
    }
    wasViewerOpen.current = viewerOpen;
  }, [viewerOpen, active]);

  // Preload neighbors
  useEffect(() => {
    const toPreload = [active - 1, active + 1].filter(
      (i) => i >= 0 && i < images.length,
    );
    toPreload.forEach((i) => {
      const img = new Image();
      img.src = images[i];
    });
  }, [active, images]);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== active) setActive(idx);
  };

  const goTo = (i: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  const handleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (fullscreen) {
      // The zoom library makes images non-hit-testable; validate the actual
      // photograph bounds instead of requiring the event target to be an img.
      const image = e.currentTarget.querySelectorAll("img")[active];
      const bounds = image?.getBoundingClientRect();
      if (image?.naturalWidth && bounds && e.clientX >= bounds.left && e.clientX <= bounds.right && e.clientY >= bounds.top && e.clientY <= bounds.bottom && !tap.current.moved && !tap.current.multi && !isZoomed) setViewerOpen(true);
      return;
    }
    if (!multiple || isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const third = rect.width / 3;
    if (x < third && active > 0) goTo(active - 1);
    else if (x > rect.width - third && active < images.length - 1) goTo(active + 1);
  };

  return (
    <div className={presentation === "product" ? "product-image-gallery relative w-full overflow-hidden" : "relative aspect-[4/5] w-full overflow-hidden"} data-no-swipe-back={fullscreen || undefined}>
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        onClick={fullscreen ? undefined : handleTap}
        onClickCapture={fullscreen ? handleTap : undefined}
        onPointerDownCapture={(event) => {
          if (!fullscreen) return;
          if (!pointers.current.size) tap.current = { x: event.clientX, y: event.clientY, moved: false, multi: false };
          pointers.current.add(event.pointerId);
          tap.current.multi ||= pointers.current.size > 1;
        }}
        onPointerMoveCapture={(event) => {
          if (pointers.current.has(event.pointerId) && Math.hypot(event.clientX - tap.current.x, event.clientY - tap.current.y) > 8) tap.current.moved = true;
        }}
        onPointerUpCapture={(event) => { pointers.current.delete(event.pointerId); }}
        onPointerCancelCapture={(event) => { pointers.current.delete(event.pointerId); tap.current.moved = true; }}
        className="flex h-full w-full snap-x snap-mandatory overflow-y-hidden scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          scrollSnapType: isZoomed ? "none" : "x mandatory",
          overflowX: isZoomed ? "hidden" : "auto",
          willChange: "transform",
        }}
      >
        {images.map((src, i) => (
          <div key={i} className="relative h-full w-full flex-shrink-0 snap-center snap-always"
            {...(fullscreen ? { role: "button", tabIndex: 0, "aria-label": t("product.viewer_open", { n: i + 1 }), onKeyDown: (event: React.KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setActive(i); setViewerOpen(true); } } } : {})}>
            <TransformWrapper
              doubleClick={{ disabled: true }}
              pinch={{ step: 5 }}
              wheel={{ disabled: true }}
              panning={{ disabled: true }}
              minScale={1}
              maxScale={4}
              onTransform={(_ref: unknown, state: { scale: number }) => {
                if (state.scale > 1.01) {
                  setZoomedIndex(i);
                } else if (zoomedIndex === i) {
                  setZoomedIndex(null);
                }
              }}
              onPinchStop={(ref: ReactZoomPanPinchRef) => {
                ref.resetTransform();
              }}
            >
              <TransformComponent
                wrapperStyle={{ width: "100%", height: "100%" }}
                contentStyle={{ width: "100%", height: "100%" }}
              >
                <img
                  src={src}
                  alt={`${alt} ${i + 1}`}
                  draggable={false}
                  {...(presentation === "product" && i === 0 ? { fetchPriority: "high" as const } : {})}
                  className="h-full w-full object-contain object-center"
                />
              </TransformComponent>
            </TransformWrapper>
          </div>
        ))}
      </div>

      {multiple && presentation !== "product" && (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex gap-1">
          {images.map((_, i) => (
            <div
              key={i}
              className={`h-0.5 flex-1 rounded-full transition-opacity ${
                i === active ? "bg-white opacity-100" : "bg-white opacity-30"
              }`}
            />
          ))}
        </div>
      )}

      {multiple && presentation === "product" && (
        <div className="product-image-counter pointer-events-none absolute bottom-3 right-3" aria-live="polite" aria-atomic="true">{active + 1} / {images.length}</div>
      )}
      {presentation !== "product" && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-b from-transparent to-background/40" />}
      {viewerOpen && <ProductImageViewer images={images} alt={alt} index={active}
        onIndexChange={(index) => { setActive(index); scrollerRef.current?.scrollTo({ left: index * scrollerRef.current.clientWidth, behavior: "instant" }); }}
        onClose={() => setViewerOpen(false)} />}
    </div>
  );
}

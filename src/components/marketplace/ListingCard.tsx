import { rememberLoadedImage, wasImageLoaded, forgetLoadedImage } from "@/lib/image-readiness";
import { SoldRibbon } from "@/components/marketplace/SoldRibbon";
import { Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { ImageOff } from "lucide-react";
import { LikeButton } from "./LikeButton";
import type { ListingView } from "@/lib/listings";

import { useQueryClient } from "@tanstack/react-query";
import { feedCardMeta } from "@/lib/home-feed";

import { warmImage } from "@/lib/prefetch";
import { prefetchProductListing } from "@/lib/product-queries";
import { prefetchPublicProfile } from "@/lib/profile-queries";

export function ListingCard({
  listing,
  eager = false,
  isOnProfileGrid = false,
  variant = "default",
  badge,
}: {
  /** Short label shown top-left on the photo, e.g. "New". */
  badge?: string;
  variant?: "default" | "home" | "feed";
  listing: ListingView;
  aspect?: "3/4" | "1/1" | "4/5";
  eager?: boolean;
  isOnProfileGrid?: boolean;
}) {
  const isHome = variant === "home";
  // The standard marketplace card, as on Home: image-led, heart bottom-right,
  // two short text rows. Profile grids keep their own layout.
  const isFeed = variant === "feed" || (variant === "default" && !isOnProfileGrid);
  const isCompact = isHome || isFeed;
  const aspectClass = "aspect-[4/5]";
  const isSold = listing.sold || listing.status === "sold";
  const [readyImage, setReadyImage] = useState<{ url: string; cached: boolean } | null>(null);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const imageLoaded = readyImage?.url === listing.coverUrl;
  const imageBroken = brokenUrl === listing.coverUrl;
  const attachImage = useCallback((image: HTMLImageElement | null) => {
    // The ref runs on attachment, before paint, including browser-cache hits
    // whose load event may already have happened before React attached it.
    if (image && (wasImageLoaded(listing.coverUrl) || image.complete && image.naturalWidth > 0)) {
      rememberLoadedImage(listing.coverUrl);
      setReadyImage({ url: listing.coverUrl, cached: true });
    }
  }, [listing.coverUrl]);
  const imageTransition = readyImage?.cached ? "none" : "opacity 80ms linear";
  const queryClient = useQueryClient();
  const prefetch = () => {
    prefetchProductListing(queryClient, listing.id);
    if (listing.coverUrl) warmImage(listing.coverUrl);
    // Selgerprofilen er neste naturlige steg fra et kort — kun ved intent,
    // aldri for hele feeden.
    if (listing.user_id) prefetchPublicProfile(queryClient, listing.user_id);
  };

  // Bruk imageCount når tilgjengelig, fall tilbake til imageUrls (bakover-
  // kompatibel med rader hydrert i "all"-modus).
  const totalImages = listing.imageCount ?? listing.imageUrls.length;
  const hasCover = !!listing.coverUrl && !imageBroken;

  return (
    <Link
      to="/product/$id"
      params={{ id: listing.id }}
      onMouseEnter={prefetch}
      onTouchStart={prefetch}
      onFocus={prefetch}
      className="group block"
    >
      <div
        className={`relative ${aspectClass} overflow-hidden ${isFeed ? "rounded-[11px]" : isHome ? "rounded-[22px]" : "rounded-2xl"}`}
        style={{ position: "relative", backgroundColor: "var(--background)" }}
      >
        {/* Stabil placeholder — reserverer alltid plassen, ingen layout shift */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            backgroundColor: "var(--background)",
            opacity: hasCover && imageLoaded ? 0 : 1,
            transition: imageTransition,
          }}
        />

        {hasCover && (
          <img
            ref={attachImage}
            src={listing.coverUrl}
            alt={listing.title}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={eager ? "high" : "auto"}
            onLoad={() => {
              const cached = wasImageLoaded(listing.coverUrl);
              rememberLoadedImage(listing.coverUrl);
              setReadyImage(previous => previous?.url === listing.coverUrl
                ? previous : { url: listing.coverUrl, cached });
            }}
            onError={() => { forgetLoadedImage(listing.coverUrl); setBrokenUrl(listing.coverUrl); }}
            className="h-full w-full object-contain object-center"
            style={{
              opacity: imageLoaded ? 1 : 0,
              transition: imageTransition,
            }}
          />
        )}

        {!hasCover && (
          <div
            role="img"
            aria-label={listing.title}
            className="absolute inset-0 flex items-center justify-center"
            style={{ color: "var(--brand-ink-muted, #8a8a8a)" }}
          >
            <ImageOff aria-hidden="true" className="h-8 w-8" strokeWidth={1.4} />
          </div>
        )}

        {/* Rroba watermark */}
        {hasCover && !isCompact && (
          <span
            className="pointer-events-none absolute left-2 top-2 select-none italic"
            style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontSize: 10,
              color: "#ffffff",
              opacity: 0.85,
              letterSpacing: "0.02em",
              textShadow: "0 1px 2px rgba(0,0,0,0.25)",
            }}
          >
            Rroba
          </span>
        )}

        {totalImages > 1 && !isSold && hasCover && !isCompact && (
          <div className="pointer-events-none absolute inset-x-2 top-2 flex gap-1">
            {Array.from({ length: totalImages }).map((_, i) => (
              <div
                key={i}
                className={`h-0.5 flex-1 rounded-full ${i === 0 ? "bg-white opacity-100" : "bg-white opacity-30"}`}
              />
            ))}
          </div>
        )}


        {isSold && <SoldRibbon />}

        {badge && (
          <span
            className="pointer-events-none absolute left-2 top-2 z-[2] rounded-full px-2 py-0.5 type-metadata"
            style={{ backgroundColor: "var(--background)", color: "var(--home-ink)", fontWeight: 500 }}
          >
            {badge}
          </span>
        )}

        {isHome && (
          <LikeButton
            listingId={listing.id}
            variant="overlay"
            size={22}
            className="absolute right-1.5 top-1.5 z-[3]"
          />
        )}

        {isFeed && (
          <LikeButton
            listingId={listing.id}
            variant="overlay-light"
            size={23}
            className="absolute bottom-0 right-0 z-[3]"
          />
        )}

        {listing.is_promoted && !isHome && (
          <span
            className="pointer-events-none select-none"
            style={{
              position: "absolute",
              bottom: 8,
              left: 10,
              fontSize: 10,
              fontStyle: "italic",
              color: "rgba(255,255,255,0.72)",
              letterSpacing: "0.2px",
              textShadow: "0 1px 2px rgba(0,0,0,0.35)",
              zIndex: 2,
            }}
          >
            Sponsorizuar
          </span>
        )}
      </div>
      {isFeed ? (
        <div className="mt-1.5 px-1">
          <p className="type-feed-title truncate" style={{ color: "var(--home-ink)" }}>
            {listing.title}
          </p>
          <p className="type-feed-meta truncate" style={{ color: "var(--home-taupe)" }}>
            {feedCardMeta(listing.size, listing.price)}
          </p>
        </div>
      ) : isHome ? (
        <div className="mt-2.5 px-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <p
              className="type-product line-clamp-1"
              style={{ color: "var(--home-ink)" }}
            >
              {listing.title}
            </p>
            <p
              className="type-product shrink-0 whitespace-nowrap"
              style={{ color: "var(--home-ink)" }}
            >
              €{listing.price}
            </p>
          </div>
          <p className="type-metadata mt-1 line-clamp-1" style={{ color: "var(--home-taupe)" }}>
            {[listing.brand || listing.category, listing.size, listing.city]
              .filter(Boolean)
              .join("  ·  ")}
          </p>
        </div>
      ) : (
      <div className="mt-2 px-0.5">
        <div className="flex items-start justify-between gap-2">
          <p
            className="type-product line-clamp-1"
            style={isSold && isOnProfileGrid ? { color: "#8a8a8a" } : undefined}
          >
            {listing.title}
          </p>
          <p
            className="type-product shrink-0"
            style={isSold && isOnProfileGrid ? { color: "#8a8a8a" } : undefined}
          >
            €{listing.price}
          </p>
        </div>
        <p className="type-metadata mt-0.5 text-muted-foreground">
          {listing.brand || listing.category} · {listing.size}
        </p>
        {listing.city && <p className="type-metadata text-muted-foreground">{listing.city}</p>}
      </div>
      )}
    </Link>
  );
}

import { useSheetBack } from "@/components/marketplace/useSheetBack";
import { usePageBack } from "@/hooks/usePageBack";
import { applyListingAvailability } from "@/lib/listing-availability";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  MessageCircle,
  Star,
  BadgeCheck,
  Share,
  MapPin,
  ChevronRight,
  Heart,
  Bookmark,
} from "lucide-react";
import { toast } from "sonner";
import { MobileShell } from "@/components/marketplace/MobileShell";
import { ImageGallery } from "@/components/marketplace/ImageGallery";
import { useRecommendationView } from "@/hooks/useRecommendations";
import { ListingCard } from "@/components/marketplace/ListingCard";

import { MoreSheet } from "@/components/marketplace/MoreSheet";
import { COLOR_OPTIONS } from "@/components/marketplace/ColorPickerSheet";
import "@/components/marketplace/product-detail.css";
import { useUserCollections } from "@/lib/user-collections";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/hooks/useCurrentUser";
import { hydrateListings, type ListingRow, type ListingView } from "@/lib/listings";
import { SwipeBackWrapper } from "@/components/SwipeBackWrapper";
import { getListingLikeInfo } from "@/lib/likes.functions";
import {
  fetchPublicProfile,
  prefetchPublicProfile,
  publicProfileKey,
} from "@/lib/profile-queries";
import {
  fetchProductListing,
  PRODUCT_LISTING_STALE_MS,
  productListingKey,
} from "@/lib/product-queries";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";

export const Route = createFileRoute("/product/$id")({
  component: ProductRoute,
});

function ProductRoute() {
  const { id } = useParams({ from: "/product/$id" });
  return (
    <SwipeBackWrapper className="product-page-root">
      <ProductDetail key={id} />
    </SwipeBackWrapper>
  );
}

// Delte klasse-strenger for konsekvent stil
const ICON_BTN =
  "product-icon-button grid place-items-center transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2";
const META_TEXT_INK = { color: "var(--brand-ink)" } as const;
const META_TEXT_MUTED = { color: "var(--brand-ink-muted)" } as const;

async function fetchSimilarListings(category: string, excludeId: string): Promise<ListingView[]> {
  const { data: sim } = await applyListingAvailability(supabase
    .from("marketplace_listings")
    .select("*")
    .eq("category", category)
    .neq("id", excludeId))
    .eq("sold", false)
    .limit(8);
  return hydrateListings((sim ?? []) as ListingRow[], { thumbnail: true, mode: "cover" });
}

const EMPTY_LIKE_INFO = { count: 0, recentLiker: null as string | null, recentLikerId: null as string | null };

function ProductDetail() {
  const goBack = usePageBack();
  const { id } = useParams({ from: "/product/$id" });
  const navigate = useNavigate({ from: "/messages" });
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  
  const [me, setMe] = useState<string | null>(null);

  const [moreOpen, setMoreOpen] = useState(false);
  useSheetBack(moreOpen, setMoreOpen);
  const [descExpanded, setDescExpanded] = useState(false);
  const activeRef = useRef(true);
  const { likes, saves, toggleLike, toggleSave } = useUserCollections();

  useEffect(() => {
    activeRef.current = true;
    getCurrentUserId().then((id) => { if (activeRef.current) setMe(id); });
    return () => { activeRef.current = false; };
  }, []);

  const listingQuery = useQuery({
    queryKey: productListingKey(id),
    queryFn: () => fetchProductListing(id, queryClient),
    staleTime: PRODUCT_LISTING_STALE_MS,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  const listingData = listingQuery.data;
  const listing = listingData && listingData !== "unavailable" && listingData.id === id ? listingData : null;
  useRecommendationView(listing);

  // Selger og "lignende" hentes parallelt så snart listing-raden finnes.
  // Selgeren bruker samme key/fetcher som profilsiden og profil-prefetch,
  // så ett kall dekker begge.
  const sellerQuery = useQuery({
    queryKey: publicProfileKey(listing?.user_id ?? ""),
    queryFn: () => fetchPublicProfile(listing!.user_id),
    enabled: !!listing?.user_id,
    staleTime: 60_000,
  });
  const seller = sellerQuery.data?.id === listing?.user_id ? sellerQuery.data : null;

  const similarQuery = useQuery({
    queryKey: ["product-similar", listing?.category ?? null, id] as const,
    queryFn: () => fetchSimilarListings(listing!.category, id),
    enabled: !!listing?.category,
    staleTime: 30_000,
  });
  const similar = similarQuery.data ?? [];

  const likeInfoQuery = useQuery({
    queryKey: ["product-like-info", id] as const,
    queryFn: () => getListingLikeInfo({ data: { listingId: id } }),
    staleTime: 30_000,
  });
  const likeInfo = likeInfoQuery.data ?? EMPTY_LIKE_INFO;

  const loading = listingQuery.isPending;

  useEffect(() => {
    if (listingData === "unavailable") {
      toast.info(t("product.unavailable"));
      navigate({ to: "/" });
    }
  }, [listingData]);

  const sendMessage = async () => {
    if (!me) {
      navigate({ to: "/auth" });
      return;
    }
    if (!listing) return;
    const { data: eligible } = await applyListingAvailability(supabase.from("marketplace_listings").select("id").eq("id", listing.id)).maybeSingle();
    if (!eligible) {
      queryClient.setQueryData(productListingKey(id), "unavailable");
      return;
    }
    if (me === listing.user_id) {
      toast.error(t("product.cannot_message_self"));
      return;
    }
    // Find or create conversation
    const { data: existing, error: lookupError } = await supabase
      .from("conversations")
      .select("id")
      .eq("listing_id", listing.id)
      .eq("buyer_id", me)
      .eq("seller_id", listing.user_id)
      .maybeSingle();
    if (!activeRef.current) return;
    if (lookupError) { toast.error(t("common.something_went_wrong")); return; }
    let convId = existing?.id;
    if (!convId) {
      const { data: created, error } = await supabase
        .from("conversations")
        .insert({ listing_id: listing.id, buyer_id: me, seller_id: listing.user_id })
        .select("id")
        .single();
      if (!activeRef.current) return;
      if (error) {
        // Another tap/session can win the existing product/buyer unique key.
        const { data: raced } = await supabase.from("conversations").select("id")
          .eq("listing_id", listing.id).eq("buyer_id", me).eq("seller_id", listing.user_id).maybeSingle();
        if (!raced || !activeRef.current) { toast.error(t("common.something_went_wrong")); return; }
        convId = raced.id;
      } else {
        convId = created.id;
      }
    }
    navigate({
      to: "/messages",
      search: (prev: {
        thread: string | undefined;
        view: "list" | "archive" | "new";
        tab: "all" | "buy" | "sell";
      }) => ({ ...prev, thread: convId }),
    });
  };

  if (loading && !listing) {
    return (
      <MobileShell>
        <div className="product-detail-page" aria-hidden="true" data-testid="product-loading">
          <div className="product-gallery-placeholder animate-pulse bg-muted" />
          <div className="px-4 pt-4">
            <div className="flex justify-between gap-4"><div className="h-7 w-2/3 rounded bg-muted" /><div className="h-7 w-16 rounded bg-muted" /></div>
            <div className="my-3 h-4 w-24 rounded bg-muted" />
            {[0, 1, 2, 3].map((row) => <div key={row} className="flex h-11 items-center justify-between border-b border-border"><div className="h-4 w-20 rounded bg-muted" /><div className="h-4 w-16 rounded bg-muted" /></div>)}
            <div className="mt-5 h-5 w-28 rounded bg-muted" />
            <div className="mt-3 h-4 w-full rounded bg-muted" />
            <div className="mt-6 flex items-center gap-3"><div className="h-12 w-12 rounded-full bg-muted" /><div className="h-5 w-28 rounded bg-muted" /></div>
          </div>
        </div>
      </MobileShell>
    );
  }

  if (!listing) {
    return (
      <MobileShell>
        <div className="p-10 text-center" style={META_TEXT_INK}>
          <p>{t("product.not_found")}</p>
          <Link
            to="/"
            className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2 rounded"
            style={{ color: "var(--brand-rose)" }}
          >
            {t("product.back_to_home")}
          </Link>
        </div>
      </MobileShell>
    );
  }

  const meta: [string, string][] = [
    [t("product.meta_brand"), listing.brand],
    [t("product.meta_size"), listing.size],
    [t("product.meta_color"), listing.color ? listing.color.split(",").map((color) => tCategory(color.trim(), t)).join(", ") : ""],
    [t("product.meta_condition"), tCategory(listing.condition, t)],
  ].filter((row): row is [string, string] => Boolean(row[1]));
  const additionalMeta: [string, string][] = [
    [t("product.meta_category"), tCategory(listing.category, t)],
    [t("product.meta_type"), listing.subcategory ? tCategory(listing.subcategory, t) : ""],
    [t("product.meta_gender"), listing.gender ? tCategory(listing.gender, t) : ""],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  const images = listing.imageUrls.length ? listing.imageUrls : [listing.coverUrl];
  const isSold = listing.sold || listing.status === "sold";
  const isOwn = me === listing.user_id;
  const firstLine = listing.description.split("\n")[0].slice(0, 100);

  const isDescriptionTruncated = firstLine.length < listing.description.length;

  const descriptionPreview = isDescriptionTruncated ? `${firstLine}…` : firstLine;

  return (
    <MobileShell>
      <div className="product-detail-page">
      <div className="product-gallery relative">
        <ImageGallery images={images} alt={listing.title} presentation="product" fullscreen />
        <div className="product-floating-controls absolute inset-x-0 z-20 flex items-center justify-between px-3">
          <button type="button" onClick={goBack} aria-label={t("common.back")} className={`${ICON_BTN} product-floating-button`}>
            <ChevronLeft size={24} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setMoreOpen(true)} aria-label={t("common.share")} className={`${ICON_BTN} product-floating-button`}>
            <Share size={22} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Sold banner */}
      {isSold && (
        <div
          className="w-full px-5 py-3 text-center text-sm font-bold"
          style={{ backgroundColor: "var(--brand-rose)", color: "var(--primary-foreground)" }}
        >
          {t("product.is_sold_banner")}
        </div>
      )}

      <div className="px-4 pt-4">
        <div className="product-title-row grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <h1 className="product-title m-0 break-words">{listing.title}</h1>
          <p className="product-price m-0 whitespace-nowrap">€{listing.price}</p>
        </div>
        {listing.city && <p className="mb-4 mt-2 flex items-center gap-1.5 text-[15px] text-muted-foreground"><MapPin size={17} strokeWidth={1.7} aria-hidden="true" />{listing.city}</p>}
        <dl className="product-attributes border-t border-border">
          {meta.map(([k, v]) => (
            <div key={k} className="product-attribute-row">
              <dt>{k}</dt>
              <dd>
                {k === t("product.meta_color") ? listing.color.split(",").map((name, index) => {
                  const option = COLOR_OPTIONS.find((color) => color.name === name.trim());
                  return <span key={`${name}-${index}`} className="inline-block">{index > 0 && ", "}{option && option.inner !== "rainbow" && <span aria-hidden="true" className="product-color-swatch" style={{ backgroundColor: option.inner }} />}{tCategory(name.trim(), t)}</span>;
                }) : v}
              </dd>
            </div>
          ))}
        </dl>

        {listing.description && (
          <section className="product-description border-b border-border py-4">
            <h2 className="mb-2 text-[19px] font-semibold">{t("product.description")}</h2>
            {isDescriptionTruncated ? (
              <>
                <button type="button" onClick={() => setDescExpanded((v) => !v)} aria-expanded={descExpanded} className="w-full rounded text-left text-[16px] leading-normal focus-visible:ring-2 focus-visible:ring-primary">
                  <span className="whitespace-pre-wrap break-words">{descExpanded ? listing.description : descriptionPreview}</span>
                  <span className="mt-2 block text-[14px] font-medium text-primary">{descExpanded ? t("product.show_less") : t("product.read_more")}</span>
                </button>
              </>
            ) : <p className="whitespace-pre-wrap break-words text-[16px] leading-normal">{listing.description}</p>}
          </section>
        )}

      {/* Social proof line */}
      {likeInfo.count > 0 && (
        <p
          className="px-[18px] py-1 text-[13px]"
          style={META_TEXT_INK}
          aria-label={
            likeInfo.count === 1 ? t("product.liked_by_1") : t("product.liked_by_n").replace("{n}", String(likeInfo.count))
          }
        >
          <span className="font-semibold">{t("product.liked_by_label")}</span>{" "}
          {likeInfo.count === 1 ? t("product.person_1") : t("product.persons_n").replace("{n}", String(likeInfo.count))}
        </p>
      )}

      {/* Seller profile card */}
      {!seller && sellerQuery.isPending && listing.user_id && (
        <div className="product-seller-row flex items-center gap-3 border-b border-border py-3" aria-hidden="true" data-testid="product-seller-loading">
          <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-muted" />
          <div className="min-w-0 flex-1"><div className="h-5 w-28 animate-pulse rounded bg-muted" /><div className="mt-2 h-3 w-20 animate-pulse rounded bg-muted" /></div>
        </div>
      )}
      {seller && (
        <Link
          to="/user/$id"
          params={{ id: seller.id }}
          onMouseEnter={() => prefetchPublicProfile(queryClient, seller.id)}
          onTouchStart={() => prefetchPublicProfile(queryClient, seller.id)}
          onFocus={() => prefetchPublicProfile(queryClient, seller.id)}
          aria-label={`${t("product.view_profile")}: ${seller.name || t("product.user_fallback")}`}
          className="product-seller-row flex items-center gap-3 border-b border-border py-3 focus-visible:ring-2 focus-visible:ring-primary"
        >
          <img
            src={
              seller.avatar_url ||
              `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(seller.name || "U")}`
            }
            alt=""
            aria-hidden="true"
            className="h-12 w-12 shrink-0 rounded-full object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <p className="break-words text-[17px] font-semibold" style={META_TEXT_INK}>
                {seller.name || t("product.user_fallback")}
              </p>
              <BadgeCheck
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--brand-rose)" }}
                fill="currentColor"
                aria-hidden="true"
              />
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-xs" style={META_TEXT_MUTED}>
              <span className="inline-flex items-center gap-0.5">
                <Star className="h-3 w-3" fill="currentColor" aria-hidden="true" />{" "}
                {seller.rating_avg.toFixed(1)}
              </span>
              <span>· {t("product.ratings_count").replace("{n}", String(seller.rating_count))}</span>
            </div>
          </div>
          <ChevronRight size={20} strokeWidth={1.7} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      )}

      <dl className="product-attributes mt-3">
        {additionalMeta.map(([k, v]) => <div key={k} className="product-attribute-row"><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      </div>

      {/* Existing similar items, presented in the shared two-column grid. */}
      {similar.length > 0 && (
        <section id="similar-section" className="mt-6">
          <h3 className="mb-3 px-4 text-[19px] font-semibold" style={META_TEXT_INK}>
            {t("product.similar_items")}
          </h3>
          <div className="grid grid-cols-2 gap-x-2 gap-y-4 px-4 pb-4">
            {similar.map((p) => (
              <div key={p.id} className="min-w-0">
                <ListingCard listing={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Product-only persistent actions, above the device safe area. */}
      <div
        className="product-action-bar flex items-center gap-2 border-t px-4 py-3"
        style={{ backgroundColor: "var(--brand-surface)", borderColor: "var(--brand-border)" }}
      >
        <button
          type="button"
          onClick={() => {
            if (!me) return navigate({ to: "/auth" });
            toggleLike(listing.id);
          }}
          aria-label={likes.has(listing.id) ? t("product.unlike") : t("product.like")}
          aria-pressed={likes.has(listing.id)}
          className={`${ICON_BTN} product-square-button border`}
          style={{ borderColor: "var(--brand-border)" }}
        >
          <Heart
            size={24}
            strokeWidth={1.5}
            color={likes.has(listing.id) ? "var(--brand-rose)" : "var(--brand-ink)"}
            fill={likes.has(listing.id) ? "var(--brand-rose)" : "none"}
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!me) return navigate({ to: "/auth" });
            toggleSave(listing.id);
          }}
          aria-label={saves.has(listing.id) ? t("product.unsave") : t("product.save")}
          aria-pressed={saves.has(listing.id)}
          className={`${ICON_BTN} product-square-button border`}
        >
          <Bookmark
            size={24}
            strokeWidth={1.5}
            color={saves.has(listing.id) ? "var(--brand-rose)" : "var(--brand-ink)"}
            fill={saves.has(listing.id) ? "var(--brand-rose)" : "none"}
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          onClick={sendMessage}
          disabled={isSold || isOwn}
          className="product-message-button flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-2 text-[15px] font-semibold transition-transform duration-150 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2"
          style={{
            background: "var(--brand-rose)",
            color: "var(--primary-foreground)",
            height: 52,
          }}
        >
          <MessageCircle
            size={20}
            strokeWidth={2}
            aria-hidden="true"
          />
          {isSold ? t("product.sold") : t("product.message_seller")}
        </button>
      </div>



      </div>




      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        productId={listing.id}
        productUrl={
          typeof window !== "undefined" ? `${window.location.origin}/product/${listing.id}` : ""
        }
        productTitle={listing.title}
        reporterId={me}
      />
    </MobileShell>
  );
}

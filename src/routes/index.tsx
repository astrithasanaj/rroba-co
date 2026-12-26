import { applyListingAvailability } from "@/lib/listing-availability";
import { applyKnownListingUnavailability } from "@/hooks/useListingAvailability";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getForYouRecommendations, validateForYouRecommendations } from "@/lib/recommendations.functions";
import { RECOMMENDATION_CONFIG } from "@/lib/recommendation-config";
import { stableOrganicSnapshot } from "@/lib/recommendation-ranking";

import { Bell, ChevronRight, UserPlus } from "lucide-react";
import catMode from "@/assets/cat-mode.jpg";
import catOutdoor from "@/assets/cat-outdoor.jpg";
import catInterior from "@/assets/cat-interior.jpg";
import catFemije from "@/assets/cat-femije.jpg";
import catArt from "@/assets/cat-art.jpg";
import catElektronik from "@/assets/cat-elektronik.jpg";
import catHobi from "@/assets/cat-hobi.jpg";
import { MobileShell } from "@/components/marketplace/MobileShell";
import { ListingCard } from "@/components/marketplace/ListingCard";
import { ProductGridSkeleton, SkeletonBox } from "@/components/marketplace/Skeletons";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";
import { HOME_CATEGORIES } from "@/lib/categories";
import { hydrateListings, type ListingRow, type ListingView } from "@/lib/listings";
import { mergeHomeFeed } from "@/lib/home-feed";
import { isGenderSpecificCategory, GENDER_SPECIFIC_CATEGORIES } from "@/lib/category-taxonomy";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";

export const Route = createFileRoute("/")({
  component: HomePage,
  head: () => ({ meta: [{ title: "Rroba — Fashion marketplace" }, { name: "description", content: "Discover clothing and more on Rroba." }, { property: "og:title", content: "Rroba — Fashion marketplace" }, { property: "og:description", content: "Discover clothing and more on Rroba." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
});

const PAGE_BG = "var(--home-bg)";
const INK = "var(--home-ink)";
const MUTED = "var(--home-taupe)";
const WINE = "var(--home-wine)";

const CATEGORY_IMAGES: Record<string, string> = {
  mode: catMode,
  outdoor: catOutdoor,
  interior: catInterior,
  femije: catFemije,
  art: catArt,
  elektronik: catElektronik,
  hobi: catHobi,
};

type Tab = "for-you" | "following";

// Remembered while the app stays open, so coming back from a product keeps the
// chosen tab and the category row where the user left it.
let rememberedTab: Tab = "for-you";
let rememberedCategoryScroll = 0;

// ---------- Data helpers (pure fetchers, reused by useQuery) ----------

type Prefs = {
  uid: string | null;
  allowedGenders: string[];
  genderFilter: string;
};

function passesPersonalization(
  r: Pick<ListingRow, "category" | "gender">,
  allowedGenders: string[],
) {
  if (r.gender == null) return true;
  if (!isGenderSpecificCategory(r.category)) return true;
  return allowedGenders.includes(r.gender);
}

async function fetchPrefs(uid: string | null): Promise<Prefs> {
  let myGenders: string[] = [];
  if (uid) {
    const { data: profileRow } = await supabase
      .from("profiles")
      .select("preferences")
      .eq("id", uid)
      .maybeSingle();
    const prefs = profileRow?.preferences as { genders?: string[] } | null;
    myGenders = prefs?.genders ?? [];
  }
  const wantsWomen =
    myGenders.includes("women") || myGenders.includes("both") || myGenders.length === 0;
  const wantsMen =
    myGenders.includes("men") || myGenders.includes("both") || myGenders.length === 0;

  const allowedGenders: string[] = [];
  if (wantsWomen) allowedGenders.push("Femra");
  if (wantsMen) allowedGenders.push("Meshkuj");

  const neutralCategoriesList = `"${[
    "Interier & mobilie",
    "Outdoor & sport",
    "Art & dizajn",
    "Elektronikë & zë",
    "Hobi",
  ].join('","')}"`;
  const genderSpecificList = `"${GENDER_SPECIFIC_CATEGORIES.join('","')}"`;
  const allowedGendersList = allowedGenders.map((g) => `"${g}"`).join(",");
  const genderFilter = [
    "gender.is.null",
    `category.not.in.(${genderSpecificList})`,
    `category.in.(${neutralCategoriesList})`,
    allowedGenders.length > 0 ? `gender.in.(${allowedGendersList})` : null,
  ]
    .filter(Boolean)
    .join(",");

  return { uid, allowedGenders, genderFilter };
}

async function fetchNewThisWeek(genderFilter: string): Promise<ListingView[]> {
  const weekAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows } = await applyListingAvailability(supabase
    .from("marketplace_listings")
    .select("*"))
    .neq("category", "Fëmijë & bebe")
    .or(genderFilter)
    .gte("created_at", weekAgoIso)
    .order("created_at", { ascending: false })
    .limit(10);
  const list = (rows ?? []) as ListingRow[];
  if (list.length === 0) return [];
  return hydrateListings(list, { thumbnail: true, mode: "cover" });
}

type PromotedRegular = {
  promoted: ListingView[];
  regular: ListingView[];
  regularRows: ListingRow[];
};

async function fetchPromotedRegular(includeRegular = true): Promise<PromotedRegular> {
  const nowIso = new Date().toISOString();
  const { data: promos } = await supabase
    .from("promotions")
    .select("listing_id, listings!inner(*)")
    .eq("type", "feed_top")
    .eq("status", "active")
    .eq("payment_confirmed", true)
    .eq("listings.status", "active")
    .eq("listings.sold", false)
    .gt("listings.expires_at", "now")
    .gt("ends_at", nowIso);

  let promotedRows = ((promos ?? []) as Array<{ listings: ListingRow | null }>)
    .map((p) => p.listings)
    .filter((r): r is ListingRow => !!r && r.status === "active");
  if (promotedRows.length) {
    const { data: sellers, error } = await supabase.from("public_profiles").select("id").in("id", [...new Set(promotedRows.map(row => row.user_id))]);
    const allowed = new Set((sellers ?? []).map(row => row.id));
    promotedRows = error ? [] : promotedRows.filter(row => allowed.has(row.user_id));
  }
  const promotedIds = promotedRows.map((r) => r.id);

  let query = applyListingAvailability(supabase
    .from("marketplace_listings")
    .select("*"))
    .order("created_at", { ascending: false })
    .limit(60);
  if (promotedIds.length > 0) {
    query = query.not("id", "in", `(${promotedIds.join(",")})`);
  }
  const regular = includeRegular ? (await query).data : [];
  const regularRows = (regular ?? []) as ListingRow[];

  const [hydratedPromoted, hydratedRegular] = await Promise.all([
    hydrateListings(promotedRows, { thumbnail: true, mode: "cover" }),
    hydrateListings(regularRows, { thumbnail: true, mode: "cover" }),
  ]);
  const promotedWithFlag = hydratedPromoted.map((l) => ({ ...l, is_promoted: true }));
  return {
    promoted: promotedWithFlag.slice(0, 10),
    regular: hydratedRegular,
    regularRows,
  };
}

async function fetchTrending(
  prefs: Prefs,
  regularRows: ListingRow[],
): Promise<ListingView[]> {
  const weekAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: likeRows } = await supabase
    .from("listing_likes")
    .select("listing_id")
    .gte("created_at", weekAgoIso);

  const likeCounts = new Map<string, number>();
  for (const r of (likeRows ?? []) as Array<{ listing_id: string }>) {
    likeCounts.set(r.listing_id, (likeCounts.get(r.listing_id) ?? 0) + 1);
  }
  const rankedIds = Array.from(likeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  let trendingRows: ListingRow[] = [];
  if (rankedIds.length > 0) {
    const { data: trendingActive } = await applyListingAvailability(supabase
      .from("marketplace_listings")
      .select("*"))
      .neq("category", "Fëmijë & bebe")
      .or(prefs.genderFilter)
      .in("id", rankedIds);
    const byId = new Map<string, ListingRow>();
    for (const row of (trendingActive ?? []) as ListingRow[]) byId.set(row.id, row);
    trendingRows = rankedIds
      .map((id) => byId.get(id))
      .filter((r): r is ListingRow => !!r)
      .slice(0, 5);
  }

  if (trendingRows.length < 5) {
    const have = new Set(trendingRows.map((r) => r.id));
    const fillers = regularRows.filter(
      (r) =>
        !have.has(r.id) &&
        r.category !== "Fëmijë & bebe" &&
        passesPersonalization(r, prefs.allowedGenders),
    );
    trendingRows = [...trendingRows, ...fillers].slice(0, 5);
  }

  if (trendingRows.length === 0) return [];
  return hydrateListings(trendingRows, { thumbnail: true, mode: "cover" });
}

type FollowingData = { ids: string[]; listings: ListingView[] };

async function fetchFollowing(uid: string | null): Promise<FollowingData> {
  if (!uid) return { ids: [], listings: [] };
  const { data: follows } = await supabase
    .from("followers")
    .select("following_id")
    .eq("follower_id", uid);
  const ids = (follows ?? []).map((f) => f.following_id);
  if (ids.length === 0) return { ids: [], listings: [] };
  const { data: rows } = await applyListingAvailability(supabase
    .from("marketplace_listings")
    .select("*"))
    .in("user_id", ids)
    .order("created_at", { ascending: false })
    .limit(60);
  const listings = await hydrateListings((rows ?? []) as ListingRow[], {
    thumbnail: true,
    mode: "cover",
  });
  return { ids, listings };
}

// ---------- Component ----------

function HomePage() {
  const queryClient = useQueryClient();
  const hasUnreadNotifications = useUnreadNotifications();
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>(() => rememberedTab);

  const handleTabChange = (next: Tab) => {
    if (next === tab) return;
    rememberedTab = next;
    setTab(next);
    const scroller =
      typeof document !== "undefined" ? document.querySelector<HTMLElement>(".page-wrapper") : null;
    if (scroller && scroller.scrollTop > 0) {
      scroller.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Reactive identity is updated even when Home is unmounted; an old cached
  // home-auth result must never select the previous account's feed on return.
  const { user, loading: authLoading } = useCurrentUser();
  const authQuery = { isSuccess: !authLoading };
  const uid = user?.id ?? null;
  const uidKey = uid ?? "anonymous";
  const fetchRecommendations = useServerFn(getForYouRecommendations);
  const checkEligibility = useServerFn(validateForYouRecommendations);
  // Update only Home identity and recommendation caches on account changes.
  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      if (next !== uid) {
        void queryClient.cancelQueries({ queryKey: ["home-for-you", uidKey] });
        queryClient.removeQueries({ queryKey: ["home-for-you", uidKey] });
        void queryClient.cancelQueries({ queryKey: ["home-for-you-eligibility", uidKey] });
        queryClient.removeQueries({ queryKey: ["home-for-you-eligibility", uidKey] });
      }
    });
    return () => subscription.subscription.unsubscribe();
  }, [uid, uidKey, queryClient]);

  // Preferences — keyed per user so cross-user contamination is impossible.
  const prefsQuery = useQuery({
    queryKey: ["home-prefs", uidKey] as const,
    queryFn: () => fetchPrefs(uid),
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    enabled: authQuery.isSuccess && !uid,
  });
  const prefs = prefsQuery.data;

  // Promoted + regular grid.
  const promotedRegularQuery = useQuery({
    queryKey: ["home-promoted-regular", uidKey] as const,
    queryFn: () => fetchPromotedRegular(),
    staleTime: 30_000,
    enabled: authQuery.isSuccess && !uid,
  });

  // New this week — depends on prefs.
  const newWeekQuery = useQuery({
    queryKey: ["home-new-week", uidKey] as const,
    queryFn: () => fetchNewThisWeek(prefs!.genderFilter),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
    enabled: !!prefs && !uid,
  });

  // Trending — depends on prefs and needs regularRows as filler.
  // Uses ensureQueryData so a refetch waits for a fresh promoted/regular pull.
  const trendingQuery = useQuery({
    queryKey: ["home-trending", uidKey] as const,
    queryFn: async () => {
      const pr = await queryClient.ensureQueryData({
        queryKey: ["home-promoted-regular", uidKey] as const,
        queryFn: () => fetchPromotedRegular(),
        staleTime: 30_000,
      });
      return fetchTrending(prefs!, pr.regularRows);
    },
    staleTime: 30_000,
    placeholderData: (prev) => prev,
    enabled: !!prefs && !uid,
  });

  const recommendationQuery = useQuery({
    queryKey: ["home-for-you", uidKey, RECOMMENDATION_CONFIG.version] as const,
    enabled: authQuery.isSuccess && !!uid,
    staleTime: RECOMMENDATION_CONFIG.snapshotMs,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: false,
    queryFn: async () => {
      try {
        const [result, placements] = await Promise.all([fetchRecommendations(), fetchPromotedRegular(false)]);
        if (result.userId !== uid) throw new Error("Recommendation identity changed");
        const organic = await hydrateListings(result.items as ListingRow[], { thumbnail: true, mode: "cover" });
        const next = mergeHomeFeed(placements.promoted, organic);
        const previous = queryClient.getQueryData<ListingView[]>(["home-for-you", uidKey, RECOMMENDATION_CONFIG.version]);
        // Security removals apply immediately; surviving organic IDs keep their rows
        // during realtime refresh. New snapshots happen on a new browsing session.
        if (previous) {
          return mergeHomeFeed(placements.promoted, stableOrganicSnapshot(previous.filter(item => !item.is_promoted), organic));
        }
        return next;
      } catch {
        const fallbackPrefs = await fetchPrefs(uid);
        const regular = await fetchPromotedRegular();
        const [trending, recent] = await Promise.all([fetchTrending(fallbackPrefs, regular.regularRows), fetchNewThisWeek(fallbackPrefs.genderFilter)]);
        const candidates = mergeHomeFeed(regular.promoted, trending, recent, regular.regular);
        if (!candidates.length) return [];
        const { data: sellers, error } = await supabase.from("public_profiles").select("id").in("id", [...new Set(candidates.map(item => item.user_id))]);
        if (error) return [];
        const allowed = new Set((sellers ?? []).map(seller => seller.id));
        return candidates.filter(item => allowed.has(item.user_id));
      }
    },
  });

  const eligibilityQuery = useQuery({
    queryKey: ["home-for-you-eligibility", uidKey, RECOMMENDATION_CONFIG.version] as const,
    enabled: !!uid && recommendationQuery.data !== undefined,
    staleTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const ids = (queryClient.getQueryData<ListingView[]>(["home-for-you", uidKey, RECOMMENDATION_CONFIG.version]) ?? []).map(item => item.id).slice(0, 70);
      // A just-computed snapshot was already checked by the ranking query.
      const updated = queryClient.getQueryState(["home-for-you", uidKey, RECOMMENDATION_CONFIG.version])?.dataUpdatedAt ?? 0;
      if (!ids.length || Date.now() - updated < 1000) return { userId: uid, requested: ids, eligible: ids };
      return checkEligibility({ data: { ids } });
    },
  });
  useEffect(() => {
    const validation = eligibilityQuery.data;
    if (!validation || validation.userId !== uid) return;
    const rejected = new Set(validation.requested.filter(id => !validation.eligible.includes(id)));
    if (rejected.size) queryClient.setQueryData<ListingView[]>(["home-for-you", uidKey, RECOMMENDATION_CONFIG.version], previous => previous?.filter(item => !rejected.has(item.id)));
  }, [eligibilityQuery.data, uid, uidKey, queryClient]);

  // Following feed.
  const followingQuery = useQuery({
    queryKey: ["home-following", uidKey] as const,
    queryFn: () => fetchFollowing(uid),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
    enabled: authQuery.isSuccess,
  });

  // Realtime — one channel for both feed and following (they share the
  // `listings` event source). Invalidation is debounced so a burst of listing
  // events triggers a single refetch instead of one per event. Cached data
  // stays rendered while the background refetch runs.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const pending = { feed: false, following: false };

    const flush = () => {
      timer = null;
      if (pending.feed) {
        pending.feed = false;
        queryClient.invalidateQueries({ queryKey: ["home-promoted-regular", uidKey] });
        queryClient.invalidateQueries({ queryKey: ["home-new-week", uidKey] });
        queryClient.invalidateQueries({ queryKey: ["home-trending", uidKey] });
        queryClient.invalidateQueries({ queryKey: ["home-for-you", uidKey] });
      }
      if (pending.following) {
        pending.following = false;
        queryClient.invalidateQueries({ queryKey: ["home-following", uidKey] });
      }
    };

    const schedule = (what: "feed" | "following" | "both") => {
      if (what === "feed" || what === "both") pending.feed = true;
      if (what === "following" || what === "both") pending.following = true;
      if (timer) return;
      timer = setTimeout(flush, 3000);
    };

    const ch = supabase
      .channel("home-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "listings" }, (event) => {
        const row = event.new as Partial<ListingRow>;
        const old = event.old as Partial<ListingRow>;
        const id = row.id ?? old.id;
        if (id && (event.eventType === "DELETE" || row.sold || (row.status && row.status !== "active"))) {
          applyKnownListingUnavailability(queryClient, id, row.sold || row.status === "sold" ? { status: "sold", sold: true } : null);
          const key = ["product-listing", id];
          queryClient.setQueryData(key, (previous: unknown) => previous && typeof previous === "object" && (row.sold || row.status === "sold") ? { ...previous, sold: true, status: "sold" } : "unavailable");
        }
        schedule("both");
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "promotions" }, () =>
        schedule("feed"),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "followers" }, () =>
        schedule("following"),
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(ch);
    };
  }, [queryClient, uidKey]);


  // Skeletons appear only when a query has never had data.
  const regularData = promotedRegularQuery.data;
  const newWeekData = newWeekQuery.data;
  const trendingData = trendingQuery.data;
  const followingData = followingQuery.data;

  // One continuous feed from the existing sources, in the existing priority:
  // paid placements, trending, new this week, then the newest listings. The
  // newest listings follow the same rules the page already applies when it
  // uses them to fill up the trending row.
  const publicFeedReady =
    regularData !== undefined &&
    trendingData !== undefined &&
    newWeekData !== undefined &&
    prefs !== undefined;
  const publicFeedItems = useMemo(() => {
    if (!regularData || !trendingData || !newWeekData || !prefs) return [];
    const regular = regularData.regular.filter(
      (r) => r.category !== "Fëmijë & bebe" && passesPersonalization(r, prefs.allowedGenders),
    );
    return mergeHomeFeed(regularData.promoted, trendingData, newWeekData, regular);
  }, [regularData, trendingData, newWeekData, prefs]);
  const feedReady = authQuery.isSuccess && (uid ? recommendationQuery.data !== undefined : publicFeedReady);
  const feedItems = uid ? recommendationQuery.data ?? [] : publicFeedItems;

  return (
    <MobileShell>
      <div style={{ backgroundColor: PAGE_BG, minHeight: "100%" }}>
        <header
          className="sticky top-0 z-30"
          style={{ backgroundColor: PAGE_BG, paddingTop: "env(safe-area-inset-top, 0px)" }}
        >
          <div
            className="grid items-center"
            style={{
              gridTemplateColumns: "44px minmax(0, 1fr) 44px",
              height: 52,
              padding: "0 8px 0 14px",
            }}
          >
            <h1
              className="type-brand italic"
              aria-label="Rroba"
              style={{ color: INK, "--type-display-size": "34px" } as React.CSSProperties}
            >
              R
            </h1>
            <div
              className="flex items-center justify-center"
              style={{ gap: 26, minWidth: 0 }}
              role="tablist"
            >
              <TabButton active={tab === "for-you"} onClick={() => handleTabChange("for-you")}>
                {t("home.tab_for_you")}
              </TabButton>
              <TabButton active={tab === "following"} onClick={() => handleTabChange("following")}>
                {t("home.tab_following")}
              </TabButton>
            </div>
            <Link
              to="/notifications"
              className="relative grid h-11 w-11 place-items-center"
              aria-label={t("home.notifications_aria")}
            >
              <Bell className="h-6 w-6" strokeWidth={1.7} style={{ color: INK }} />
              {hasUnreadNotifications && (
                <span
                  aria-hidden="true"
                  className="absolute h-2 w-2 rounded-full"
                  style={{ top: 9, right: 9, backgroundColor: WINE }}
                />
              )}
            </Link>
          </div>
        </header>

        <div key={tab} className="animate-fade-in" style={{ animationDuration: "150ms" }}>
          {tab === "for-you" ? (
            <ForYou loading={!feedReady} items={feedItems} />
          ) : (
            <FollowingFeed
              loading={followingData === undefined}
              hasFollowing={(followingData?.ids.length ?? 0) > 0}
              listings={followingData?.listings ?? []}
            />
          )}
        </div>

      </div>
    </MobileShell>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className="relative inline-flex items-center whitespace-nowrap"
      style={{
        minHeight: 44,
        background: "transparent",
        color: active ? WINE : MUTED,
        fontSize: 16,
        fontWeight: active ? 600 : 500,
      }}
    >
      {children}
      {active && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 rounded-full"
          style={{ bottom: 5, height: 2, backgroundColor: WINE }}
        />
      )}
    </button>
  );
}

// Six whole photos and a slice of the next one on a phone-width screen.
const CATEGORY_SIZE = "clamp(50px, calc((min(100vw, 480px) - 33px) / 6.4), 60px)";

function CategoryCarousel() {
  const { t } = useTranslation();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [hasMore, setHasMore] = useState(false);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (rememberedCategoryScroll > 0) el.scrollLeft = rememberedCategoryScroll;
    const update = () => {
      rememberedCategoryScroll = el.scrollLeft;
      setHasMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const scrollOn = () => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: el.clientWidth * 0.6, behavior: "smooth" });
  };

  return (
    <nav className="relative mt-1" aria-label={t("home.categories")}>
      <div
        ref={scrollerRef}
        className="category-scroll"
        style={{ padding: "0 9px", gap: 4, scrollPaddingLeft: 9, scrollPaddingRight: 9 }}
      >
        {HOME_CATEGORIES.map(({ key, label }) => {
          const k: string = key;
          const hasGender = k === "mode" || k === "femije";
          const hasSubcategory =
            k === "outdoor" ||
            k === "interior" ||
            k === "art" ||
            k === "elektronik" ||
            k === "hobi";
          const linkProps = hasGender
            ? ({ to: "/category/$slug/choose-gender", params: { slug: key } } as const)
            : hasSubcategory
              ? ({ to: "/category/$slug/subcategory", params: { slug: key } } as const)
              : ({
                  to: "/category/$slug/$gender",
                  params: { slug: key, gender: "all" },
                } as const);
          return (
            <Link
              key={key}
              {...linkProps}
              aria-label={tCategory(label, t)}
              className="tap-icon block shrink-0 overflow-hidden rounded-full"
              style={{
                width: CATEGORY_SIZE,
                height: CATEGORY_SIZE,
                backgroundColor: "var(--home-sand)",
                scrollSnapAlign: "start",
              }}
            >
              <img
                src={CATEGORY_IMAGES[k]}
                alt=""
                width={60}
                height={60}
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </Link>
          );
        })}
      </div>
      {hasMore && (
        <button
          type="button"
          onClick={scrollOn}
          aria-label={t("home.categories_more")}
          className="absolute right-0 top-0 grid place-items-center"
          style={{ width: 30, height: "100%", background: "transparent" }}
        >
          <ChevronRight
            aria-hidden="true"
            className="h-5 w-5"
            strokeWidth={2.6}
            style={{
              color: "var(--background)",
              filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.45))",
            }}
          />
        </button>
      )}
    </nav>
  );
}

function FeedCardSkeleton() {
  return (
    <div>
      <SkeletonBox
        className="w-full rounded-[11px]"
        style={{ aspectRatio: "9 / 10", backgroundColor: "var(--home-sand)" }}
      />
      <div className="mt-2 space-y-1.5 px-1">
        <SkeletonBox
          className="h-3.5 w-3/4 rounded"
          style={{ backgroundColor: "var(--home-sand)" }}
        />
        <SkeletonBox className="h-3 w-1/3 rounded" style={{ backgroundColor: "var(--home-sand)" }} />
      </div>
    </div>
  );
}

function ForYou({ loading, items }: { loading: boolean; items: ListingView[] }) {
  const { t } = useTranslation();

  return (
    <>
      <CategoryCarousel />

      {!loading && items.length === 0 ? (
        <div
          className="mx-5 mt-8 rounded-2xl border border-dashed p-8 text-center text-sm"
          style={{ borderColor: "var(--home-line)", color: MUTED }}
        >
          {t("home.empty_no_items")}
        </div>
      ) : (
        <section
          className="grid grid-cols-2"
          style={{ marginTop: 12, padding: "0 10px", columnGap: 6, rowGap: 14 }}
        >
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <FeedCardSkeleton key={i} />)
            : items.map((l, i) => (
                <ListingCard key={l.id} listing={l} eager={i < 4} variant="feed" />
              ))}
        </section>
      )}

      <div className="h-24" />
    </>
  );
}


function FollowingFeed({
  loading,
  hasFollowing,
  listings,
}: {
  loading: boolean;
  hasFollowing: boolean;
  listings: ListingView[];
}) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <section className="mt-6 px-[18px]">
        <ProductGridSkeleton count={6} />
      </section>
    );
  }

  if (!hasFollowing) {
    return (
      <div className="mt-10 flex flex-col items-center px-8 text-center">
        <div
          className="mb-4 grid h-16 w-16 place-items-center rounded-full"
          style={{ backgroundColor: "var(--home-sand)" }}
        >
          <UserPlus className="h-7 w-7" strokeWidth={1.6} style={{ color: INK }} />
        </div>
        <h3 className="text-lg font-bold" style={{ color: INK }}>
          {t("home.following_empty_title")}
        </h3>
        <p className="mt-2 max-w-xs text-sm" style={{ color: MUTED }}>
          {t("home.following_empty_body")}
        </p>
        <Link
          to="/search"
          className="mt-6 rounded-full px-6 py-3 text-sm font-semibold"
          style={{ backgroundColor: WINE, color: "var(--home-ivory)" }}
        >
          {t("home.following_empty_cta")}
        </Link>
      </div>
    );
  }

  if (listings.length === 0) {
    return (
      <div
        className="mx-5 mt-8 rounded-2xl border border-dashed p-8 text-center text-sm"
        style={{ borderColor: "var(--home-line)", color: MUTED }}
      >
        {t("home.following_no_listings")}
      </div>
    );
  }

  return (
    <section className="mt-4 px-[18px]">
      <div className="grid grid-cols-2 gap-x-3 gap-y-5">
        {listings.map((l, i) => (
          <ListingCard key={l.id} listing={l} eager={i < 4} variant="home" />
        ))}
      </div>
      <div className="h-24" />
    </section>
  );
}

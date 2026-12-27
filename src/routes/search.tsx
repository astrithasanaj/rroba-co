import { useDelayedPending } from "@/hooks/useDelayedPending";
import { DelayedLoading } from "@/components/marketplace/DelayedLoading";
import { usePageBack } from "@/hooks/usePageBack";
import { KidsCategoryPage } from "@/components/marketplace/KidsCategoryPage";
import { isKidsBrowse } from "@/lib/kids-browsing";
import { applyListingAvailability } from "@/lib/listing-availability";
import { createFileRoute, getRouteApi, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search as SearchIcon,
  X,
  SlidersHorizontal,
  Loader2,
  Clock,
  Users,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Tag,
} from "lucide-react";
import { useTranslation } from "@/i18n";
import { SwipeBackWrapper } from "@/components/SwipeBackWrapper";
import { useRecommendationRecorder } from "@/hooks/useRecommendations";
import { structuredSearchIntent } from "@/lib/recommendation-intent";
import { RECOMMENDATION_CONFIG } from "@/lib/recommendation-config";
const CAT_LABEL_TO_KEY: Record<string, string> = {
  "Modë & aksesorë": "categories.mode",
  "Fëmijë & bebe": "categories.femije",
  "Interier & mobilie": "categories.interior",
  "Outdoor & sport": "categories.outdoor",
  "Sport & pajisje": "categories.outdoor",
  "Art & dizajn": "categories.art",
  "Elektronikë & zë": "categories.elektronik",
  "Hobi": "categories.hobi",
  "Vajza": "categories.vajza",
  "Djem": "categories.djem",
  "Bebe": "categories.bebe",
};
function tCategory(label: string, translate: (k: string) => string): string {
  const key = CAT_LABEL_TO_KEY[label];
  if (!key) return label;
  const out = translate(key);
  return out === key ? label : out;
}

import { ListingCard } from "@/components/marketplace/ListingCard";
import { MobileShell } from "@/components/marketplace/MobileShell";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/hooks/useCurrentUser";
import { HOME_CATEGORIES } from "@/lib/categories";
import { hydrateListings, type ListingRow, type ListingView } from "@/lib/listings";
import { prefetchPublicProfile } from "@/lib/profile-queries";
import { warmImage } from "@/lib/prefetch";
import {
  activeShortcut,
  isShortcutId,
  OTHER_NODES,
  keepCompatibleSizes,
  sizeGroupsFor,
  type ShortcutId,
} from "@/lib/explore-shortcuts";
import { BrandPickerSheet } from "@/components/marketplace/BrandPickerSheet";
import { SizeFilterSheet } from "@/components/marketplace/SizeFilterSheet";
import {
  ActiveFilterChips,
  buildCommonChips,
  type FilterChip,
} from "@/components/marketplace/ActiveFilterChips";
import {
  ExploreFiltersSheet,
  type ExploreFilterValues,
  type ExploreSort,
} from "@/components/marketplace/ExploreFiltersSheet";
import {
  MainCategoryCarousel,
  ShortcutCarousel,
  SubcategoryTabs,
  SHORTCUT_IMAGES,
} from "@/components/marketplace/ExploreCategoryTiles";
import {
  applyListingFilters,
  brandIndexQueryOptions,
  brandKey,
  countListings,
  searchString,
  searchStringList,
  suggestBrands,
  topBrands,
  toggleBrand,
  type BrandEntry,
  type BrandSuggestion,
  type GenderTab,
  type ListingFilterInput,
} from "@/lib/listing-search";
import {
  emptySelection,
  selectedDbCategories,
  selectedSubcategoryLabels,
  selectionChips,
  CATEGORY_TAXONOMY,
  type CategorySelection,
} from "@/lib/category-taxonomy";

const BG = "var(--brand-surface)";
const CARD = "var(--brand-surface)";
const INK = "var(--brand-ink)";
const MUTED = "var(--brand-ink-secondary)";
const DIVIDER = "var(--brand-border)";
const CORAL = "var(--brand-rose)";
const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-[color:var(--brand-surface)]";

type Tab = "main" | "profile" | "brand" | "category";

// Everything the customer chose lives in the URL, so opening a listing and
// going back returns to the same search, filters and (cached) results.
type Search = {
  q?: string;
  category?: string;
  section?: "new" | "trending";
  brands?: string[];
  g?: GenderTab;
  cats?: string[];
  subs?: string[];
  /** Category photo the customer tapped. */
  sc?: ShortcutId;
  size?: string;
  sizes?: string[];
  colors?: string[];
  sort?: ExploreSort;
  condition?: string;
  city?: string;
  gender?: string;
  priceMin?: string;
  priceMax?: string;
  tab?: Tab;
};

export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    q: searchString(s.q),
    category: searchString(s.category),
    section: s.section === "new" || s.section === "trending" ? s.section : undefined,
    brands: searchStringList(s.brands),
    g: s.g === "Femra" || s.g === "Meshkuj" || s.g === "Fëmijë" ? s.g : undefined,
    cats: searchStringList(s.cats),
    subs: searchStringList(s.subs),
    sc: isShortcutId(s.sc) ? s.sc : undefined,
    size: searchString(s.size),
    sizes: searchStringList(s.sizes),
    colors: searchStringList(s.colors),
    sort: s.sort === "price_asc" || s.sort === "price_desc" ? s.sort : s.sort === "newest" ? "newest" : undefined,
    condition: searchString(s.condition),
    city: searchString(s.city),
    gender: searchString(s.gender),
    priceMin: searchString(s.priceMin),
    priceMax: searchString(s.priceMax),
    tab: s.tab === "profile" || s.tab === "brand" || s.tab === "category" ? s.tab : undefined,
  }),
  head: () => ({ meta: [
    { title: "Explore | Rroba" },
    { name: "description", content: "Discover available fashion, kids and baby items, and more on Rroba." },
    { property: "og:title", content: "Explore | Rroba" },
    { property: "og:description", content: "Discover available items on Rroba." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => (
    <SwipeBackWrapper>
      <SearchContent />
    </SwipeBackWrapper>
  ),
});

function SearchContent() {
  const search = getRouteApi("/search").useSearch();
  return isKidsBrowse(search) ? <KidsCategoryPage /> : <SearchPage />;
}

const NO_BRANDS: BrandEntry[] = [];

/** Empty text and empty lists leave the URL instead of staying as "". */
function tidySearch(next: Search): Search {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) continue;
    out[key] = value;
  }
  return out as Search;
}

type ProfileRow = {
  id: string;
  name: string | null;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  city: string | null;
};

const RECENT_KEY = "rroba-recent-searches";

function loadRecent(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as string[]).slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecent(list: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5)));
  } catch {
    /* ignore */
  }
}

// Tab used when the link carries none; follows the customer's last choice in this session.
let rememberedTab: GenderTab = "Femra";

type CategoryContext = {
  g?: GenderTab;
  sc?: ShortcutId | undefined;
  cats?: string[];
  subs?: string[];
};

function SearchPage() {
  const goBack = usePageBack();
  const { t } = useTranslation();
  const recordInterest = useRecommendationRecorder();
  const navigate = useNavigate();
  const navigateSearch = Route.useNavigate();
  const search = Route.useSearch();
  const isResultsScreen = useRouterState({ select: s => Boolean(s.location.state.__rrobaSearchResults) });
  const { q: initialQ, category: initialCategory, section } = search;
  const equipmentOnly = (search.cats?.length === 1 && search.cats[0] === "outdoor") || search.category === "Outdoor & sport";
  const [q, setQ] = useState(initialQ ?? "");
  const [focused, setFocused] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showBrandPicker, setShowBrandPicker] = useState(false);
  const [showSizePicker, setShowSizePicker] = useState(false);
  const [categorySearchOpen, setCategorySearchOpen] = useState(false);

  const update = useCallback(
    (patch: Partial<Search>, replace = true) => {
      navigateSearch({
        to: ".",
        search: (prev) => tidySearch({ ...prev, ...patch, ...(equipmentOnly && replace ? { cats: ["outdoor"], g: undefined, gender: undefined, sc: undefined, category: undefined, size: undefined, sizes: undefined } : {}) }),
        replace,
        resetScroll: false,
      });
    },
    [navigateSearch, equipmentOnly],
  );

  const brandsId = (search.brands ?? []).join("\u0001");
  const brands = useMemo(() => (brandsId ? brandsId.split("\u0001") : []), [brandsId]);
  const sizesId = (search.sizes ?? (search.size ? [search.size] : [])).join("\u0001");
  const sizes = useMemo(() => (sizesId ? sizesId.split("\u0001") : []), [sizesId]);
  const colorsId = (search.colors ?? []).join("\u0001");
  const colors = useMemo(() => (colorsId ? colorsId.split("\u0001") : []), [colorsId]);
  const sort: ExploreSort = search.sort ?? "newest";

  const catsId = (search.cats ?? []).join("\u0001");
  const subsId = (search.subs ?? []).join("\u0001");
  const catSelection = useMemo<CategorySelection>(() => {
    const sel = emptySelection();
    if (catsId) catsId.split("\u0001").forEach((c) => sel.categories.add(c));
    if (subsId) subsId.split("\u0001").forEach((c) => sel.subcategories.add(c));
    if (!catsId && !subsId && initialCategory) {
      const node = CATEGORY_TAXONOMY.find((n) => n.categories.includes(initialCategory));
      if (node) sel.categories.add(node.key);
    }
    return sel;
  }, [catsId, subsId, initialCategory]);

  const inferredGender: GenderTab | null = equipmentOnly ? null : search.g
    ?? (search.sc && ["vajza", "djem", "bebe"].includes(search.sc)
      ? "Fëmijë"
      : search.cats?.includes("femije")
        ? "Fëmijë"
        : search.cats?.includes("mode") || (search.sc && ["veshje", "kepuce", "canta", "aksesore", "sport", "tjera"].includes(search.sc))
          ? rememberedTab === "Fëmijë" ? "Femra" : rememberedTab
          : null);
  const genderTab = inferredGender;
  useEffect(() => {
    if (search.g) rememberedTab = search.g;
  }, [search.g]);
  const tab: Tab = search.tab ?? "main";
  const setTab = (next: Tab) => update({ tab: next === "main" ? undefined : next });
  const shortcut = genderTab ? activeShortcut(genderTab, search.sc) : null;
  const selectedMainKey = useMemo(() => {
    if (catSelection.categories.size === 1) return [...catSelection.categories][0];
    return shortcut?.node;
  }, [catSelection, shortcut]);
  const selectedMainNode = selectedMainKey
    ? CATEGORY_TAXONOMY.find((node) => node.key === selectedMainKey)
    : undefined;
  const catChips = useMemo(() => selectionChips(catSelection), [catSelection]);
  const dbCategories = useMemo(() => selectedDbCategories(catSelection), [catSelection]);
  const subLabels = useMemo(() => selectedSubcategoryLabels(catSelection), [catSelection]);
  const sizeGroups = useMemo(
    () => equipmentOnly ? [] : sizeGroupsFor(genderTab, shortcut, subLabels),
    [genderTab, shortcut, subLabels, equipmentOnly],
  );

  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const inputRef = useRef<HTMLInputElement>(null);
  const [me, setMe] = useState<string | null>(null);
  const [profileResults, setProfileResults] = useState<ProfileRow[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileResultQ, setProfileResultQ] = useState<string | null>(null);
  const [profileCounts, setProfileCounts] = useState<Record<string, number>>({});
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    getCurrentUserId().then((id) => setMe(id));
  }, []);
  useEffect(() => {
    for (const images of Object.values(SHORTCUT_IMAGES)) {
      for (const src of Object.values(images)) warmImage(src);
    }
  }, []);

  const hasQuery = q.trim().length > 0;
  const [debouncedQ, setDebouncedQ] = useState(q.trim());
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => {
    const incoming = (initialQ ?? "").trim();
    if (incoming === debouncedQ) return;
    setQ(initialQ ?? "");
    setDebouncedQ(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ]);
  useEffect(() => {
    const current = (initialQ ?? "").trim();
    if (current === debouncedQ) return;
    update({ q: debouncedQ || undefined }, !(debouncedQ && !isResultsScreen && !current && !search.cats?.length && !search.subs?.length && !search.sc && !search.g && !search.brands?.length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const hasCategoryContext = catSelection.categories.size > 0 || catSelection.subcategories.size > 0 || !!shortcut || !!search.g;
  const hasOtherFilters = sizes.length > 0 || colors.length > 0 || !!search.condition || !!search.city || !!search.gender || !!search.priceMin || !!search.priceMax || sort !== "newest";
  const showLanding = !hasQuery && !section && !hasCategoryContext && brands.length === 0 && !hasOtherFilters;
  const isFashionMain = selectedMainKey === "mode" || selectedMainKey === "femije";
  const isFashionBrowse = !showLanding && !hasQuery && !shortcut && isFashionMain && catSelection.subcategories.size === 0;
  const isCategoryView = !showLanding && (!hasQuery || equipmentOnly) && !isFashionBrowse && (!!shortcut || !!selectedMainNode || catSelection.subcategories.size > 0);
  const showSearchField = !isCategoryView || categorySearchOpen || hasQuery;
  const pageTitle = isCategoryView
    ? shortcut
      ? t(shortcut.labelKey)
      : selectedMainNode
        ? tCategory(selectedMainNode.label, t)
        : t("search.title")
    : t("search.title");

  const subcategoryOptions = useMemo(() => {
    if (shortcut?.id === "sport") return [
      { key: "mode::Veshje sportive", label: "Veshje sportive" },
      { key: "mode::Sportet", label: "Këpucë sportive" },
    ];
    if (shortcut?.id === "tjera") {
      return OTHER_NODES.map((node) => ({ key: `cat:${node.key}`, label: node.label }));
    }
    if (shortcut?.node) {
      const node = CATEGORY_TAXONOMY.find((item) => item.key === shortcut.node);
      if (!node) return [];
      if (shortcut.group) {
        const group = node.groups.find((item) => item.label === shortcut.group);
        return (group?.children ?? []).map((label) => ({ key: `${node.key}::${label}`, label }));
      }
      return node.groups.map((group) => ({ key: `${node.key}::${group.label}`, label: group.label }));
    }
    if (selectedMainNode) {
      return selectedMainNode.groups.map((group) => ({ key: `${selectedMainNode.key}::${group.label}`, label: group.label }));
    }
    return [];
  }, [shortcut, selectedMainNode]);
  const activeSubcategory = useMemo(() => {
    const values = [...catSelection.subcategories];
    return values.length === 1 && subcategoryOptions.some((option) => option.key === values[0]) ? values[0] : "";
  }, [catSelection, subcategoryOptions]);

  const setContext = (next: CategoryContext, replace = true) => {
    const nextTab = "g" in next ? next.g : genderTab;
    const nextShortcut = nextTab ? activeShortcut(nextTab, "sc" in next ? next.sc : search.sc) : null;
    const nextSubs = "subs" in next ? (next.subs ?? []) : [...catSelection.subcategories];
    const labels = nextSubs.map((key) => key.split("::")[1]).filter((label): label is string => !!label);
    update({
      ...next,
      category: undefined,
      size: undefined,
      sizes: nextTab ? keepCompatibleSizes(sizes, sizeGroupsFor(nextTab, nextShortcut, labels)) : [],
    }, replace);
  };
  const setGenderTab = (next: GenderTab) => {
    if (next === genderTab) return;
    rememberedTab = next;
    setContext({ g: next, cats: [next === "Fëmijë" ? "femije" : "mode"], sc: undefined, subs: [] });
  };
  const pickMainCategory = (key: string) => {
    const category = CATEGORY_TAXONOMY.find(node => node.key === key);
    if (category?.categories.length === 1) recordInterest("explicit", { category: category.categories[0] });
    const nextGender = key === "femije" ? "Fëmijë" : key === "mode" ? (rememberedTab === "Fëmijë" ? "Femra" : rememberedTab) : undefined;
    setContext({ cats: [key], g: nextGender, sc: undefined, subs: [] }, false);
  };
  const pickShortcut = (id: ShortcutId) => {
    const nextShortcut = shortcut?.id === id ? undefined : id;
    const parentKey = shortcut?.node ?? selectedMainKey;
    setContext({ sc: nextShortcut, cats: nextShortcut ? [] : parentKey ? [parentKey] : [], subs: [] }, false);
  };
  const selectSubcategory = (key: string) => {
    if (key && !key.startsWith("cat:")) {
      const category = CATEGORY_TAXONOMY.find(node => node.key === key.split("::")[0]);
      recordInterest("explicit", { ...(category?.categories.length === 1 ? { category: category.categories[0] } : {}), subcategory: key.split("::")[1] });
    }
    if (key.startsWith("cat:")) {
      setContext({ cats: [key.slice(4)], sc: undefined, subs: [] }, false);
      return;
    }
    setContext({ subs: key ? [key] : [] });
  };
  const pickCategoryCard = (key: string) => {
    const category = CATEGORY_TAXONOMY.find(node => node.key === key);
    if (category?.categories.length === 1) recordInterest("explicit", { category: category.categories[0] });
    const nextGender = key === "femije" ? "Fëmijë" : key === "mode" ? (rememberedTab === "Fëmijë" ? "Femra" : rememberedTab) : undefined;
    setContext({ sc: undefined, cats: [key], subs: [], g: nextGender }, false);
  };

  const filterValues = useMemo<ExploreFilterValues>(() => ({
    brands,
    sizes,
    colors,
    condition: search.condition,
    city: search.city,
    gender: search.gender,
    priceMin: search.priceMin,
    priceMax: search.priceMax,
    sort,
  }), [brands, sizes, colors, search.condition, search.city, search.gender, search.priceMin, search.priceMax, sort]);

  const makeFilterInput = useCallback((values: ExploreFilterValues, selection: CategorySelection): ListingFilterInput => {
    const selectedCategories = selectedDbCategories(selection);
    const selectedSubs = selectedSubcategoryLabels(selection);
    const nextCategories = selectedCategories.length > 0 ? selectedCategories : (shortcut?.categories ?? []);
    const neutralPasses = debouncedQ.length > 0 || values.brands.length > 0 || nextCategories.length > 0 || selectedSubs.length > 0;
    const input: ListingFilterInput = {
      q: debouncedQ,
      brands: values.brands,
      categories: nextCategories,
      subcategories: selectedSubs.length ? selectedSubs : shortcut?.id === "sport" ? ["Veshje sportive", "Sportet"] : selectedSubs,
      subcategoryTitleFallback: true,
      condition: values.condition,
      city: values.city,
      gender: values.gender,
      priceMin: values.priceMin,
      priceMax: values.priceMax,
      sizes: values.sizes,
      colors: values.colors,
      genderTab,
      neutralPassesGenderTab: neutralPasses,
    };
    if (shortcut?.genders) input.genders = shortcut.genders;
    if (shortcut?.babyOnly) input.babyOnly = true;
    if (equipmentOnly) {
      input.categories = ["Outdoor & sport"];
      input.equipmentOnly = true;
      input.gender = undefined;
      input.genderTab = null;
      input.sizes = [];
      input.size = undefined;
    }
    return input;
  }, [debouncedQ, shortcut, genderTab, equipmentOnly]);
  const filterInput = useMemo(() => makeFilterInput(filterValues, catSelection), [makeFilterInput, filterValues, catSelection]);
  const brandIndexQuery = useQuery(brandIndexQueryOptions);
  const brandIndex = brandIndexQuery.data ?? NO_BRANDS;
  const brandMatches = useMemo(
    () => (hasQuery ? suggestBrands(brandIndex, q, brands, 20) : []),
    [brandIndex, q, brands, hasQuery],
  );
  const brandVariants = useMemo(
    () => brands.map((b) => brandIndex.find((e) => e.key === brandKey(b))?.variants ?? []),
    [brands, brandIndex],
  );
  const resultsEnabled = brands.length === 0 || !brandIndexQuery.isPending;
  const resultsQuery = useQuery({
    queryKey: ["search-results", { ...filterInput, brandVariants, section: section ?? null, sort }] as const,
    enabled: resultsEnabled,
    refetchOnMount: "always",
    staleTime: 30_000,
    queryFn: async () => {
      let query = applyListingAvailability(supabase.from("marketplace_listings").select("*"));
      query = applyListingFilters(query, { ...filterInput, brandIndex });
      if (sort === "price_asc") query = query.order("price", { ascending: true }).order("created_at", { ascending: false });
      else if (sort === "price_desc") query = query.order("price", { ascending: false }).order("created_at", { ascending: false });
      else query = query.order("created_at", { ascending: false });
      const { data } = await query.limit(60);
      const { data: activeBoosts } = await supabase
        .from("promotions")
        .select("listing_id")
        .eq("type", "search_top")
        .eq("status", "active")
        .gt("ends_at", new Date().toISOString());
      const boostedIds = new Set((activeBoosts ?? []).map((p) => p.listing_id));
      const sorted = [...((data ?? []) as ListingRow[])].sort((a, b) => {
        const aBoosted = boostedIds.has(a.id) ? 1 : 0;
        const bBoosted = boostedIds.has(b.id) ? 1 : 0;
        return bBoosted - aBoosted;
      });
      return hydrateListings(sorted as ListingRow[], { thumbnail: true, mode: "cover" });
    },
  });
  const resultCountQuery = useQuery({
    queryKey: ["search-results-count", { ...filterInput, brandVariants }] as const,
    enabled: resultsEnabled,
    refetchOnMount: "always",
    staleTime: 30_000,
    queryFn: () => countListings({ ...filterInput, brandIndex }),
  });
  const waitingForSearch = q.trim() !== debouncedQ;
  const results: ListingView[] = waitingForSearch ? [] : resultsQuery.data ?? [];
  const totalResults = resultCountQuery.data;
  const loading = waitingForSearch || resultsQuery.data === undefined;
  const refreshing = resultsQuery.isFetching;

  // Profile + brand search, kept intact from the previous Explore implementation.
  useEffect(() => {
    if (!hasQuery) {
      setProfileResults([]);
      setProfileCounts({});
      return;
    }
    let active = true;
    const run = async () => {
      setProfileLoading(true);
      const rawQ = q.trim();
      const term = `%${rawQ}%`;
      const normQ = rawQ.toLowerCase().replace(/[\s._-]+/g, "");
      const slugTerm = `%${normQ}%`;
      const orClauses = [`username.ilike.${term}`, `display_name.ilike.${term}`, `name.ilike.${term}`];
      if (normQ.length > 0) orClauses.push(`search_slug.ilike.${slugTerm}`);
      const { data: profs } = await supabase
        .from("public_profiles")
        .select("id,name,display_name,username,avatar_url,city,search_slug")
        .or(orClauses.join(","))
        .limit(40);
      if (!active) return;
      const list = (profs ?? []) as (ProfileRow & { search_slug?: string | null })[];
      let counts: Record<string, number> = {};
      if (list.length > 0) {
        const ids = list.map((p) => p.id);
        const { data: cnt } = await applyListingAvailability(supabase.from("marketplace_listings").select("user_id").in("user_id", ids));
        (cnt ?? []).forEach((r: any) => {
          counts[r.user_id] = (counts[r.user_id] ?? 0) + 1;
        });
        if (active) setProfileCounts(counts);
        const meId = await getCurrentUserId();
        if (meId && active) {
          const { data: mine } = await supabase.from("followers").select("following_id").eq("follower_id", meId).in("following_id", ids);
          if (active) {
            setFollowingSet((prev) => {
              const next = new Set(prev);
              (mine ?? []).forEach((r: any) => next.add(r.following_id));
              return next;
            });
          }
        }
      } else setProfileCounts({});
      const normalize = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[\s._-]+/g, "");
      const scoreOf = (p: ProfileRow & { search_slug?: string | null }) => {
        const u = normalize(p.username);
        const d = normalize(p.display_name);
        const n = normalize(p.name);
        const slug = (p.search_slug ?? `${u}${d}${n}`) as string;
        if (normQ && u === normQ) return 0;
        if (normQ && (d === normQ || n === normQ)) return 1;
        if (normQ && (u.startsWith(normQ) || d.startsWith(normQ) || n.startsWith(normQ))) return 2;
        if (normQ && slug.includes(normQ)) return 3;
        return 4;
      };
      const ranked = [...list].sort((a, b) => {
        const sa = scoreOf(a);
        const sb = scoreOf(b);
        if (sa !== sb) return sa - sb;
        const ca = counts[a.id] ?? 0;
        const cb = counts[b.id] ?? 0;
        if ((cb > 0 ? 1 : 0) !== (ca > 0 ? 1 : 0)) return (cb > 0 ? 1 : 0) - (ca > 0 ? 1 : 0);
        return cb - ca;
      });
      if (active) { setProfileResults(ranked.slice(0, 20)); setProfileResultQ(q); }
      if (active) setProfileLoading(false);
    };
    const timer = setTimeout(run, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, hasQuery]);

  const toggleFollow = async (targetId: string) => {
    if (!me || me === targetId) return;
    const isFollowing = followingSet.has(targetId);
    const next = new Set(followingSet);
    if (isFollowing) {
      next.delete(targetId);
      setFollowingSet(next);
      const { error } = await supabase.from("followers").delete().eq("follower_id", me).eq("following_id", targetId);
      if (error) {
        const revert = new Set(next);
        revert.add(targetId);
        setFollowingSet(revert);
      }
    } else {
      next.add(targetId);
      setFollowingSet(next);
      const { error } = await supabase.from("followers").insert({ follower_id: me, following_id: targetId });
      if (error) {
        const revert = new Set(next);
        revert.delete(targetId);
        setFollowingSet(revert);
      }
    }
  };

  const matchedCategories = useMemo(() => {
    if (!hasQuery) return [];
    const term = q.trim().toLowerCase();
    return HOME_CATEGORIES.filter((c) => c.label.toLowerCase().includes(term));
  }, [q, hasQuery]);
  const commitRecent = (term: string) => {
    const value = term.trim();
    if (!value) return;
    if (RECOMMENDATION_CONFIG.collectBehavior && tab === "main") {
      const intent = structuredSearchIntent(value, brandIndex.map(b => b.name), results.map(r => r.size));
      if (intent) recordInterest("search", intent);
    }
    setRecent((prev) => {
      const next = [value, ...prev.filter((x) => x.toLowerCase() !== value.toLowerCase())].slice(0, 5);
      saveRecent(next);
      return next;
    });
  };
  const removeRecent = (term: string) => {
    setRecent((prev) => {
      const next = prev.filter((x) => x !== term);
      saveRecent(next);
      return next;
    });
  };
  const clearRecent = () => {
    setRecent([]);
    saveRecent([]);
  };

  const applyBrands = (next: string[]) => {
    if (next.length === 1) recordInterest("explicit", { brand: next[0] });
    update({ brands: next, tab: undefined }, !showLanding || isResultsScreen);
  };
  const applySizes = (next: string[]) => {
    if (next.length === 1 && filterInput.categories?.length === 1) recordInterest("explicit", { category: filterInput.categories[0], size: next[0] });
    update({ sizes: next, size: undefined });
  };
  const pickSuggestedBrand = (s: BrandSuggestion) => {
    recordInterest("search", { brand: s.brand.name });
    const rest = s.rest.trim();
    setQ(rest);
    setDebouncedQ(rest);
    update({ brands: toggleBrand(brands, s.brand.name), q: rest || undefined, tab: undefined });
    inputRef.current?.blur();
  };
  const patchFilters = (next: { brands?: string[]; condition?: string; city?: string; gender?: string; priceMin?: string; priceMax?: string }) => update(next);
  const removeChip = (id: string) => {
    const next: CategorySelection = { categories: new Set(catSelection.categories), subcategories: new Set(catSelection.subcategories) };
    if (id.startsWith("cat:")) next.categories.delete(id.slice(4));
    else if (id.startsWith("sub:")) next.subcategories.delete(id.slice(4));
    setContext({ cats: [...next.categories], subs: [...next.subcategories] });
  };
  const chips: FilterChip[] = [
    ...buildCommonChips(t, brands, {}, patchFilters).map((chip) => ({ ...chip, onEdit: () => setShowBrandPicker(true), editLabel: t("search.filter_brand") })),
    ...sizes.map((size) => ({
      id: `size:${size}`,
      label: size,
      removeLabel: t("search.remove_size", { v: size }),
      onRemove: () => applySizes(sizes.filter((s) => s !== size)),
      onEdit: () => setShowSizePicker(true),
      editLabel: t("search.filter_size"),
    })),
    ...colors.map((color) => ({
      id: `color:${color}`,
      label: tCategory(color, t),
      removeLabel: t("search.remove_filter", { v: tCategory(color, t) }),
      onRemove: () => update({ colors: colors.filter((value) => value !== color) }),
      onEdit: () => setShowFilters(true),
      editLabel: t("search.filter_color"),
    })),
    ...buildCommonChips(t, [], { condition: search.condition, city: search.city, gender: search.gender, priceMin: search.priceMin, priceMax: search.priceMax }, patchFilters),
    ...(!shortcut && !isFashionBrowse && !isCategoryView ? catChips.map((c) => {
      const label = tCategory(c.label, t);
      return { id: c.id, label, removeLabel: t("search.remove_filter", { v: label }), onRemove: () => removeChip(c.id) };
    }) : []),
  ];
  const clearAllFilters = () => update({
    brands: undefined,
    size: undefined,
    sizes: undefined,
    colors: undefined,
    condition: undefined,
    city: undefined,
    gender: undefined,
    priceMin: undefined,
    priceMax: undefined,
    sort: undefined,
  });
  const canClear = chips.length > 0;
  const moreFilterCount = [search.condition, search.city, search.gender].filter(Boolean).length + (search.priceMin || search.priceMax ? 1 : 0) + colors.length + (sort !== "newest" ? 1 : 0);
  const categorySummary = shortcut ? t(shortcut.labelKey) : catChips.map((c) => tCategory(c.label, t)).join(", ");
  const showRecent = focused && !hasQuery && !canClear && !showLanding;
  const featuredBrands = topBrands(brandIndex, null, [], 4);

  const applyExploreFilters = ({ values, selection }: { values: ExploreFilterValues; selection: CategorySelection }) => {
    if (RECOMMENDATION_CONFIG.collectBehavior && !q.trim()) {
      const categories = selectedDbCategories(selection);
      const subcategories = selectedSubcategoryLabels(selection);
      recordInterest("explicit", {
        ...(categories.length === 1 ? { category: categories[0] } : {}),
        ...(subcategories.length === 1 ? { subcategory: subcategories[0] } : {}),
        ...(values.brands.length === 1 ? { brand: values.brands[0] } : {}),
        ...(values.sizes.length === 1 && categories.length === 1 ? { size: values.sizes[0] } : {}),
        ...(values.gender ? { gender: values.gender } : {}),
        ...(values.priceMin ? { minPrice: Number(values.priceMin) } : {}),
        ...(values.priceMax ? { maxPrice: Number(values.priceMax) } : {}),
      });
    }
    const sameSelection = [...selection.categories].sort().join("\u0001") === [...catSelection.categories].sort().join("\u0001")
      && [...selection.subcategories].sort().join("\u0001") === [...catSelection.subcategories].sort().join("\u0001");
    update({
      brands: values.brands,
      sizes: values.sizes,
      size: undefined,
      colors: values.colors,
      condition: values.condition,
      city: values.city,
      gender: values.gender,
      priceMin: values.priceMin,
      priceMax: values.priceMax,
      sort: values.sort === "newest" ? undefined : values.sort,
      cats: [...selection.categories],
      subs: [...selection.subcategories],
      sc: sameSelection ? search.sc : undefined,
    });
  };

  const quickFilters = !showLanding && (
    <div className={`mt-4 grid gap-2 px-[14px] ${sizeGroups.length > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
      <QuickFilterButton label={t("search.filter_brand")} count={brands.length} onClick={() => setShowBrandPicker(true)} trailing={<ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />} />
      {sizeGroups.length > 0 && <QuickFilterButton label={t("search.filter_size")} count={sizes.length} onClick={() => setShowSizePicker(true)} trailing={<ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />} />}
      <QuickFilterButton label={t("search.filters_title")} count={moreFilterCount} onClick={() => setShowFilters(true)} leading={<SlidersHorizontal aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />} />
    </div>
  );
  const activeChips = <ActiveFilterChips chips={chips} onClearAll={clearAllFilters} showClearAll={false} className="mt-3 px-[14px]" />;

  return (
    <MobileShell>
      <div style={{ backgroundColor: BG, minHeight: "100vh" }} className="pb-32">
        <header className="explore-header px-[14px]">
          <div className="type-nav-header -mx-[14px]">
            <button type="button" onClick={goBack} aria-label={t("common.back")} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${FOCUS_RING}`}>
              <ChevronLeft size={24} strokeWidth={1.8} aria-hidden="true" style={{ color: INK }} />
            </button>
            {!isCategoryView && <h1 className="type-nav-title" style={{ color: INK }}>{pageTitle}</h1>}
            {isCategoryView && <div className="type-nav-title min-w-0 flex-1">
              <h1 className="truncate text-[26px] font-semibold leading-tight" style={{ color: INK }}>{pageTitle}</h1>
              {isCategoryView && genderTab && (selectedMainKey === "mode" || selectedMainKey === "femije" || shortcut?.node === "mode" || shortcut?.node === "femije") && <p className="mt-0.5 text-[13px]" style={{ color: MUTED }}>{tCategory(genderTab, t)}</p>}
            </div>}
            {isCategoryView && (
              <button
                type="button"
                aria-label={t("search.search_aria")}
                onClick={() => {
                  setCategorySearchOpen(true);
                  requestAnimationFrame(() => inputRef.current?.focus());
                }}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${FOCUS_RING}`}
              >
                <SearchIcon aria-hidden="true" className="h-6 w-6" strokeWidth={1.8} style={{ color: INK }} />
              </button>
            )}
          </div>
          {showSearchField && (
            <div className={`${isCategoryView ? "mt-1" : "mt-[10px]"} flex h-[46px] items-center gap-2.5 rounded-full px-4`} style={{ backgroundColor: "var(--brand-rose-soft)" }} onClick={() => inputRef.current?.focus()}>
              <SearchIcon aria-hidden="true" className="h-5 w-5 shrink-0" style={{ color: MUTED }} />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setTimeout(() => setFocused(false), 150)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitRecent(q);
                    inputRef.current?.blur();
                  }
                }}
                placeholder={t("search.search_placeholder")}
                enterKeyHint="search"
                inputMode="search"
                autoComplete="off"
                aria-label={t("search.search_aria")}
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:font-normal"
                style={{ color: INK }}
              />
              {q && <button type="button" onClick={() => { setQ(""); inputRef.current?.focus(); }} aria-label={t("search.clear_search")} className="-mr-2 grid h-11 w-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"><X aria-hidden="true" className="h-5 w-5" style={{ color: MUTED }} /></button>}
            </div>
          )}
          {hasQuery && brandMatches.length > 0 && <BrandSuggestions items={brandMatches.slice(0, 3)} onPick={pickSuggestedBrand} />}
        </header>

        {showRecent ? (
          <BrowseAndRecent recent={recent} onBrowseAll={() => navigate({ to: "/users" })} onPick={(value) => { setQ(value); commitRecent(value); }} onRemove={removeRecent} onClear={clearRecent} />
        ) : showLanding ? (
          <>
            <MainCategoryCarousel onPick={pickMainCategory} />
            {featuredBrands.length > 0 && <BrandShortcuts brands={featuredBrands} onPick={(name) => update({ brands: [name] }, isResultsScreen)} onSeeAll={() => setShowBrandPicker(true)} />}
            <section className="mt-6 px-[14px]">
              <h2 className="text-[20px] font-semibold" style={{ color: INK }}>{t("search.new_arrivals")}</h2>
            </section>
            <ResultsSection key={JSON.stringify([q.trim(), filterInput, brandVariants, section, sort])} loading={loading} refreshing={refreshing} results={results} total={totalResults} canClear={false} onClear={clearAllFilters} />
          </>
        ) : hasQuery ? (
          <>
            {quickFilters}
            {activeChips}
            <div className="px-[14px]"><TabBar tab={tab} setTab={setTab} /></div>
            <TabbedResults key={JSON.stringify([q.trim(), filterInput, brandVariants, section, sort])} tab={tab} loading={loading} refreshing={refreshing} canClear={canClear} onClear={clearAllFilters} profileLoading={profileLoading || profileResultQ !== q} results={results} total={totalResults} profiles={profileResultQ === q ? profileResults : []} profileCounts={profileResultQ === q ? profileCounts : {}} followingSet={followingSet} me={me} onToggleFollow={toggleFollow} brands={brandMatches} matchedCategories={matchedCategories} onPickBrand={pickSuggestedBrand} onPickCategory={pickCategoryCard} />
          </>
        ) : (
          <>
            {isFashionBrowse && <><GenderTabs value={genderTab ?? "Femra"} onChange={setGenderTab} /><ShortcutCarousel tab={genderTab ?? "Femra"} selected={undefined} onPick={pickShortcut} /></>}
            {isCategoryView && subcategoryOptions.length > 0 && <SubcategoryTabs options={subcategoryOptions} active={activeSubcategory} onSelect={selectSubcategory} />}
            {quickFilters}
            {activeChips}
            <ResultsSection key={JSON.stringify([q.trim(), filterInput, brandVariants, section, sort])} loading={loading} refreshing={refreshing} results={results} total={totalResults} canClear={canClear} onClear={clearAllFilters} showCount={isCategoryView || canClear} />
          </>
        )}
      </div>

      <BrandPickerSheet open={showBrandPicker} onOpenChange={setShowBrandPicker} brands={brandIndex} value={brands} onApply={applyBrands} countKey={filterInput} countResults={(draft) => countListings({ ...filterInput, brands: draft, brandIndex })} />
      <SizeFilterSheet open={showSizePicker} onOpenChange={setShowSizePicker} groups={sizeGroups.map((group) => ({ id: group.id, label: t(group.id === "shoes" ? "search.cat_kepuce" : "search.cat_veshje"), options: group.options }))} value={sizes} onApply={applySizes} countKey={filterInput} countResults={(draft) => countListings({ ...filterInput, sizes: draft, brandIndex })} />
      <ExploreFiltersSheet open={showFilters} onOpenChange={setShowFilters} values={filterValues} selection={catSelection} baseSelection={catSelection} equipmentScope={!!equipmentOnly} browsingSummary={categorySummary} genderTab={genderTab} shortcut={shortcut} brandIndex={brandIndex} makeFilterInput={makeFilterInput} countResults={(input) => countListings({ ...input, brandIndex })} onApply={applyExploreFilters} />
    </MobileShell>
  );
}

function BrandSuggestions({
  items,
  onPick,
}: {
  items: BrandSuggestion[];
  onPick: (s: BrandSuggestion) => void;
}) {
  const { t } = useTranslation();
  return (
    <ul className="mt-2">
      {items.map((s) => (
        <li key={s.brand.key} style={{ borderBottom: "1px solid var(--brand-border)" }}>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(s)}
            className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-1 text-left ${FOCUS_RING}`}
          >
            <Tag aria-hidden="true" className="h-[18px] w-[18px] shrink-0" style={{ color: MUTED }} />
            <span className="min-w-0 flex-1 break-words text-[16px]" style={{ color: INK }}>
              <span className="font-semibold">{s.brand.name}</span>
              <span style={{ color: MUTED }}> · {t("search.brand_kind")}</span>
            </span>
            <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" style={{ color: MUTED }} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function BrandShortcuts({
  brands,
  onPick,
  onSeeAll,
}: {
  brands: BrandEntry[];
  onPick: (name: string) => void;
  onSeeAll: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="mt-6 px-[14px]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[20px] font-semibold" style={{ color: INK }}>{t("search.brands_title")}</h2>
        <button type="button" onClick={onSeeAll} className={`explore-brand-link inline-flex min-h-11 items-center gap-1 text-[14px] font-medium ${FOCUS_RING}`} style={{ color: MUTED }}>
          {t("search.brands_see_all")}
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
        {brands.map((brand) => (
          <button
            key={brand.key}
            type="button"
            onClick={() => onPick(brand.name)}
            className={`explore-brand-button min-h-11 shrink-0 rounded-[12px] border px-4 text-[15px] font-medium ${FOCUS_RING}`}
            style={{ borderColor: DIVIDER, color: INK, backgroundColor: CARD }}
          >
            {brand.name}
          </button>
        ))}
      </div>
    </section>
  );
}

function GenderTabs({
  value,
  onChange,
}: {
  value: GenderTab;
  onChange: (v: GenderTab) => void;
}) {
  const { t } = useTranslation();
  const tabs: GenderTab[] = ["Femra", "Meshkuj", "Fëmijë"];
  return (
    <div
      role="tablist"
      aria-label={t("search.gender_tabs_aria")}
      className="mx-4 mt-2 grid grid-cols-3"
      style={{ borderBottom: "1px solid var(--brand-border)" }}
    >
      {tabs.map((g) => {
        const active = value === g;
        return (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(g)}
            className="flex h-12 items-stretch justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
            style={{
              color: active ? CORAL : MUTED,
              fontSize: 16,
              fontWeight: active ? 600 : 500,
            }}
          >
            <span className="relative flex items-center px-2.5">
              {g === "Femra"
                ? t("search.gender_femra")
                : g === "Meshkuj"
                  ? t("search.gender_meshkuj")
                  : t("search.gender_femije")}
              {active && (
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: -1,
                    height: 2,
                    background: "var(--brand-coral)",
                    borderRadius: 2,
                  }}
                />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function QuickFilterButton({
  label,
  count,
  onClick,
  leading,
  trailing,
  disabled = false,
  disabledHint,
}: {
  label: string;
  count: number;
  onClick: () => void;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  disabled?: boolean;
  disabledHint?: string;
}) {
  const { t } = useTranslation();
  const active = count > 0 && !disabled;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={disabled ? disabledHint : undefined}
      className={`flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-[13px] px-2 transition-colors ${FOCUS_RING}`}
      style={{
        // "Madhësia (2)" has to fit a third of a 375px screen.
        fontSize: active ? 14 : 15,
        fontWeight: 500,
        backgroundColor: "var(--brand-surface)",
        color: active ? CORAL : INK,
        border: `1px solid ${active ? CORAL : "var(--brand-border)"}`,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      {leading}
      <span className="truncate">
        {active ? t("search.count_label", { label, n: count }) : label}
      </span>
      {!active && trailing}
    </button>
  );
}

function RecentSearches({
  items,
  onPick,
  onRemove,
  onClear,
}: {
  items: string[];
  onPick: (t: string) => void;
  onRemove: (t: string) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  if (items.length === 0) {
    return (
      <section className="mt-8 px-4">
        <h2 className="text-[20px] font-bold" style={{ color: INK }}>
          {t("search.recent")}
        </h2>
        <p className="mt-4 text-sm" style={{ color: MUTED }}>
          {t("search.no_recent")}
        </p>
      </section>
    );
  }
  return (
    <section className="mt-8 px-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px] font-bold" style={{ color: INK }}>
          {t("search.recent")}
        </h2>
        <button type="button" onClick={onClear} className="text-sm" style={{ color: MUTED }}>
          {t("search.clear_all")}
        </button>
      </div>
      <ul className="mt-3">
        {items.map((item) => (
          <li
            key={item}
            className="flex items-center gap-3 border-b py-3"
            style={{ borderColor: DIVIDER }}
          >
            <Clock aria-hidden="true" className="h-4 w-4" style={{ color: MUTED }} />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onPick(item);
              }}
              className="flex-1 text-left text-[15px]"
              style={{ color: INK }}
            >
              {item}
            </button>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onRemove(item);
              }}
              aria-label={t("search.remove_chip")}
            >
              <X className="h-4 w-4" style={{ color: MUTED }} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { t } = useTranslation();
  const items: { key: Tab; label: string }[] = [
    { key: "main", label: t("search.tab_main") },
    { key: "profile", label: t("search.tab_profile") },
    { key: "brand", label: t("search.tab_brand") },
    { key: "category", label: t("search.tab_category") },
  ];
  return (
    <div
      role="tablist"
aria-label={t("search.filter_results_aria")}
      className="mt-3 flex gap-2 overflow-x-auto no-scrollbar"
    >
      {items.map((it) => {
        const active = tab === it.key;
        return (
          <button
            key={it.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setTab(it.key)}
            className="rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
            style={{
              backgroundColor: active
                ? "color-mix(in srgb, var(--brand-rose) 12%, var(--brand-surface))"
                : "var(--brand-rose-soft)",
              color: active ? CORAL : INK,
            }}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

function BrowseAndRecent({
  recent,
  onBrowseAll,
  onPick,
  onRemove,
  onClear,
}: {
  recent: string[];
  onBrowseAll: () => void;
  onPick: (t: string) => void;
  onRemove: (t: string) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <section className="mt-6 px-4">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onBrowseAll();
          }}
          className="flex w-full items-center gap-3 rounded-2xl p-4 text-left"
          style={{ backgroundColor: CARD }}
        >
          <div
            className="grid h-11 w-11 place-items-center rounded-full"
            style={{ backgroundColor: "var(--brand-cream)" }}
          >
            <Users aria-hidden="true" className="h-5 w-5" style={{ color: INK }} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold" style={{ color: INK }}>
              {t("search.all_users")}
            </p>
            <p className="text-xs" style={{ color: MUTED }}>
              {t("search.browse_rroba")}
            </p>
          </div>
          <ChevronRight aria-hidden="true" className="h-5 w-5" style={{ color: MUTED }} />
        </button>
      </section>
      <RecentSearches items={recent} onPick={onPick} onRemove={onRemove} onClear={onClear} />
    </>
  );
}

function TabbedResults({
  tab,
  loading,
  refreshing,
  canClear,
  onClear,
  profileLoading,
  results,
  total,
  profiles,
  profileCounts,
  followingSet,
  me,
  onToggleFollow,
  brands,
  matchedCategories,
  onPickBrand,
  onPickCategory,
}: {
  tab: Tab;
  loading: boolean;
  refreshing: boolean;
  canClear: boolean;
  onClear: () => void;
  profileLoading: boolean;
  results: ListingView[];
  total?: number;
  profiles: ProfileRow[];
  profileCounts: Record<string, number>;
  followingSet: Set<string>;
  me: string | null;
  onToggleFollow: (id: string) => void;
  brands: BrandSuggestion[];
  matchedCategories: (typeof HOME_CATEGORIES)[number][];
  onPickBrand: (b: BrandSuggestion) => void;
  onPickCategory: (key: string) => void;
}) {
  const { t } = useTranslation();
  const delayedProfileLoading = useDelayedPending(profileLoading);
  if (tab === "profile") {
    return (
      <section className="mt-6 px-4">
        <p className="mb-3 text-xs" style={{ color: MUTED }}>
          {profileLoading ? delayedProfileLoading ? t("search.searching") : "" : t("search.profiles_count").replace("{n}", String(profiles.length))}
        </p>
        {profileLoading ? (
          <DelayedLoading><div role="status" aria-live="polite" className="grid place-items-center py-10">
            <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin" style={{ color: MUTED }} />
            <span className="sr-only">{t("search.loading_sr")}</span>
          </div></DelayedLoading>
        ) : profiles.length === 0 ? (
          <div
            role="status"
            className="rounded-2xl p-10 text-center text-sm"
            style={{ backgroundColor: CARD, color: MUTED }}
          >
            {t("search.no_profiles")}
          </div>
        ) : (
          <ul className="divide-y" style={{ borderColor: DIVIDER }}>
            {profiles.map((p) => (
              <ProfileListRow
                key={p.id}
                profile={p}
                count={profileCounts[p.id] ?? 0}
                isFollowing={followingSet.has(p.id)}
                isMe={me === p.id}
                canFollow={!!me}
                onToggleFollow={() => onToggleFollow(p.id)}
              />
            ))}
          </ul>
        )}
      </section>
    );
  }

  if (tab === "brand") {
    return (
      <section className="mt-6 px-4">
        <p className="mb-3 text-xs" style={{ color: MUTED }}>
          {brands.length === 1
            ? t("search.brands_one", { n: 1 })
            : t("search.brands_count", { n: brands.length })}
        </p>
        {brands.length === 0 ? (
          <div
            role="status"
            className="rounded-2xl p-10 text-center text-sm"
            style={{ backgroundColor: CARD, color: MUTED }}
          >
            {t("search.no_brands")}
          </div>
        ) : (
          <ul>
            {brands.map((b) => (
              <li key={b.brand.key} className="border-b" style={{ borderColor: DIVIDER }}>
                <button
                  type="button"
                  onClick={() => onPickBrand(b)}
                  className="min-h-12 w-full py-3 text-left text-[16px] font-medium"
                  style={{ color: INK }}
                >
                  {b.brand.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  if (tab === "category") {
    return (
      <section className="mt-6 px-4">
        {matchedCategories.length === 0 ? (
          <div
            role="status"
            className="rounded-2xl p-10 text-center text-sm"
            style={{ backgroundColor: CARD, color: MUTED }}
          >
            {t("search.no_categories")}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {matchedCategories.map(({ key, label, Icon, boxColor, iconColor }) => (
              <button
                key={key}
                type="button"
                onClick={() => onPickCategory(key)}
                className="flex h-[140px] flex-col items-start justify-between rounded-2xl p-4 text-left"
                style={{ backgroundColor: boxColor }}
              >
                <Icon className="h-8 w-8" strokeWidth={1.5} style={{ color: iconColor }} />
                <span className="text-[15px] font-bold leading-tight" style={{ color: INK }}>
                  {tCategory(label, t)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    );
  }

  // "main" / Kryesore — mixed
  return (
    <>
      {profiles.length > 0 && (
        <section className="mt-6 px-4">
          <h3 className="mb-2 text-sm font-bold" style={{ color: INK }}>
            {t("search.profiles_heading")}
          </h3>
          <ul>
            {profiles.slice(0, 3).map((p) => (
              <ProfileListRow
                key={p.id}
                profile={p}
                count={profileCounts[p.id] ?? 0}
                isFollowing={followingSet.has(p.id)}
                isMe={me === p.id}
                canFollow={!!me}
                onToggleFollow={() => onToggleFollow(p.id)}
              />
            ))}
          </ul>
        </section>
      )}
      {matchedCategories.length > 0 && (
        <section className="mt-4 px-4">
          <h3 className="mb-2 text-sm font-bold" style={{ color: INK }}>
            {t("search.categories_heading")}
          </h3>
          <div className="flex flex-wrap gap-2">
            {matchedCategories.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => onPickCategory(key)}
                className="rounded-full px-3 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: CARD, color: INK }}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      )}
      <ResultsSection
        loading={loading}
        refreshing={refreshing}
        results={results}
        total={total}
        canClear={canClear}
        onClear={onClear}
        showCount
      />
    </>
  );
}

function ProfileListRow({
  profile,
  count,
  isFollowing,
  isMe,
  canFollow,
  onToggleFollow,
}: {
  profile: ProfileRow;
  count: number;
  isFollowing: boolean;
  isMe: boolean;
  canFollow: boolean;
  onToggleFollow: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const prefetch = () => prefetchPublicProfile(queryClient, profile.id);
  const label = profile.display_name || profile.name || profile.username || t("search.user_fallback");
  return (
    <li className="flex items-center gap-3 border-b py-3" style={{ borderColor: DIVIDER }}>
      <Link
        to="/user/$id"
        params={{ id: profile.id }}
        onMouseEnter={prefetch}
        onTouchStart={prefetch}
        onFocus={prefetch}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <img
          src={
            profile.avatar_url ||
            `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(label)}`
          }
          alt=""
          className="h-11 w-11 shrink-0 rounded-full object-cover"
          style={{ backgroundColor: CARD }}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold" style={{ color: INK }}>
            {label}
          </p>
          <p className="truncate text-xs" style={{ color: MUTED }}>
            {[profile.city, `${count} ${count === 1 ? t("search.item_singular") : t("search.item_plural")}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </Link>
      {!isMe && canFollow && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFollow();
          }}
          className="shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-opacity active:opacity-80"
          style={{
            backgroundColor: isFollowing ? "var(--brand-rose-soft)" : CORAL,
            color: isFollowing ? "var(--brand-rose)" : "var(--brand-surface)",
            border: "none",
            fontWeight: 600,
          }}
        >
          {isFollowing ? t("search.following") : t("search.follow")}
        </button>
      )}
    </li>
  );
}

function ResultCardPlaceholder() {
  return (
    <div aria-hidden="true">
      <div
        className="aspect-[4/5] rounded-[11px]"
        style={{ backgroundColor: "var(--brand-rose-soft)" }}
      />
      <div className="mt-2 space-y-1.5 px-1">
        <div className="h-3.5 w-3/4 rounded" style={{ backgroundColor: "var(--brand-rose-soft)" }} />
        <div className="h-3.5 w-1/3 rounded" style={{ backgroundColor: "var(--brand-rose-soft)" }} />
      </div>
    </div>
  );
}

function ResultsSection({
  loading,
  refreshing,
  results,
  total,
  canClear,
  onClear,
  showCount = false,
}: {
  loading: boolean;
  refreshing: boolean;
  results: ListingView[];
  /** Exact matching count from the database, when it has loaded. */
  total?: number;
  canClear: boolean;
  onClear: () => void;
  showCount?: boolean;
}) {
  const { t } = useTranslation();
  const busy = loading || refreshing;
  const waiting = loading || (results.length === 0 && refreshing);
  const delayedWaiting = useDelayedPending(waiting);
  const count = total ?? results.length;
  return (
    <section className={`${showCount ? "mt-5" : "mt-4"} px-2.5`} aria-busy={busy}>
      {showCount && (
        <div className="mb-3 flex items-center justify-between px-1.5" aria-live="polite">
          <p className="text-[14px] font-medium" style={{ color: INK }}>
            {waiting
              ? delayedWaiting ? t("search.searching") : ""
              : total === undefined ? ""
              : count === 1
                ? t("search.results_one", { n: 1 })
                : t("search.results_count", { n: count })}
          </p>
          {canClear && <button type="button" onClick={onClear} className={`min-h-9 px-2 text-[14px] font-medium ${FOCUS_RING}`} style={{ color: CORAL }}>{t("search.clear")}</button>}
        </div>
      )}
      {waiting ? (
        <DelayedLoading><div role="status" className="grid grid-cols-2 gap-x-1.5 gap-y-3.5">
          <span className="sr-only">{t("search.searching_sr")}</span>
          {[0, 1, 2, 3].map((i) => (
            <ResultCardPlaceholder key={i} />
          ))}
        </div></DelayedLoading>
      ) : results.length === 0 ? (
        <div role="status" className="flex flex-col items-center px-4 py-10 text-center">
          <p className="text-[17px] font-semibold" style={{ color: INK }}>
            {canClear || showCount ? t("search.no_results_title") : t("search.empty_tab")}
          </p>
          {(canClear || showCount) && (
            <p className="mt-1.5 max-w-[300px] text-[14px] leading-normal" style={{ color: MUTED }}>
              {t("search.no_results_hint")}
            </p>
          )}
          {canClear && (
            <button
              type="button"
              onClick={onClear}
              className={`mt-4 min-h-11 rounded-full px-5 text-[15px] font-semibold ${FOCUS_RING}`}
              style={{ border: `1px solid ${CORAL}`, color: CORAL }}
            >
              {t("search.clear_filters")}
            </button>
          )}
        </div>
      ) : (
        <div
          className="grid grid-cols-2 gap-x-1.5 gap-y-3.5"
        >
          {results.map((r, i) => (
            <ListingCard key={r.id} listing={r} eager={i < 4} />
          ))}
        </div>
      )}
    </section>
  );
}

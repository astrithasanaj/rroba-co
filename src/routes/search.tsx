import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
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
  Shirt,
  Baby,
  Archive,
  Mountain,
  Frame,
  Speaker,
  Gamepad2,
  LayoutGrid,
  Venus,
  Mars,
  Tag,
} from "lucide-react";
import { useTranslation } from "@/i18n";
import { SwipeBackWrapper } from "@/components/SwipeBackWrapper";
import { takeSearchFocus } from "@/lib/search-focus";
const CAT_LABEL_TO_KEY: Record<string, string> = {
  "Modë & aksesorë": "categories.mode",
  "Fëmijë & bebe": "categories.femije",
  "Interier & mobilie": "categories.interior",
  "Outdoor & sport": "categories.outdoor",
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

import { MobileShell } from "@/components/marketplace/MobileShell";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/hooks/useCurrentUser";
import { HOME_CATEGORIES } from "@/lib/categories";
import {
  CONDITIONS,
  GENDERS,
  hydrateListings,
  type ListingRow,
  type ListingView,
} from "@/lib/listings";
import { useCities } from "@/hooks/useCities";
import { prefetchPublicProfile } from "@/lib/profile-queries";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { CategoryPickerSheet } from "@/components/marketplace/CategoryPickerSheet";
import { BrandPickerSheet } from "@/components/marketplace/BrandPickerSheet";
import {
  ActiveFilterChips,
  buildCommonChips,
  type FilterChip,
} from "@/components/marketplace/ActiveFilterChips";
import {
  applyListingFilters,
  brandIndexQueryOptions,
  brandKey,
  countListings,
  searchString,
  searchStringList,
  suggestBrands,
  toggleBrand,
  topBrands,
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
  selectionCount,
  CATEGORY_TAXONOMY,
  type CategorySelection,
} from "@/lib/category-taxonomy";

const BG = "var(--brand-surface)";
const CARD = "var(--brand-surface)";
const INK = "var(--brand-ink)";
const MUTED = "var(--brand-ink-secondary)";
const DIVIDER = "var(--brand-border)";
const CORAL = "var(--brand-rose)";
const GLASS_BG = "rgba(255,255,255,0.7)";
const GLASS_BORDER = "color-mix(in srgb, var(--brand-border) 80%, transparent)";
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
  size?: string;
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
    size: searchString(s.size),
    condition: searchString(s.condition),
    city: searchString(s.city),
    gender: searchString(s.gender),
    priceMin: searchString(s.priceMin),
    priceMax: searchString(s.priceMax),
    tab: s.tab === "profile" || s.tab === "brand" || s.tab === "category" ? s.tab : undefined,
  }),
  component: () => (
    <SwipeBackWrapper>
      <SearchPage />
    </SwipeBackWrapper>
  ),
});

type Filters = {
  size?: string;
  condition?: string;
  city?: string;
  gender?: string;
  priceMin?: string;
  priceMax?: string;
};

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

function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const navigateSearch = Route.useNavigate();
  const search = Route.useSearch();
  const { q: initialQ, category: initialCategory, section } = search;
  const [q, setQ] = useState(initialQ ?? "");
  const [focused, setFocused] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showBrandPicker, setShowBrandPicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [pickerInitialKey, setPickerInitialKey] = useState<string | undefined>(undefined);
  const [pickerInitialGroupLabel, setPickerInitialGroupLabel] = useState<string | undefined>(
    undefined,
  );
  const [pickerInitialBucket, setPickerInitialBucket] = useState(false);

  const update = useCallback(
    (patch: Partial<Search>) => {
      navigateSearch({
        to: ".",
        search: (prev) => tidySearch({ ...prev, ...patch }),
        replace: true,
      });
    },
    [navigateSearch],
  );

  const genderTab = search.g ?? null;
  const setGenderTab = (v: GenderTab | null) => update({ g: v ?? undefined });
  const tab: Tab = search.tab ?? "main";
  const setTab = (next: Tab) => update({ tab: next === "main" ? undefined : next });

  const brandsId = (search.brands ?? []).join("\u0001");
  const brands = useMemo(() => (brandsId ? brandsId.split("\u0001") : []), [brandsId]);

  const filters: Filters = useMemo(
    () => ({
      size: search.size,
      condition: search.condition,
      city: search.city,
      gender: search.gender,
      priceMin: search.priceMin,
      priceMax: search.priceMax,
    }),
    [search.size, search.condition, search.city, search.gender, search.priceMin, search.priceMax],
  );

  const catsId = (search.cats ?? []).join("\u0001");
  const subsId = (search.subs ?? []).join("\u0001");
  const catSelection = useMemo<CategorySelection>(() => {
    const sel = emptySelection();
    if (catsId) catsId.split("\u0001").forEach((c) => sel.categories.add(c));
    if (subsId) subsId.split("\u0001").forEach((c) => sel.subcategories.add(c));
    // Support deep-link ?category=Veshje etc.
    if (!catsId && !subsId && initialCategory) {
      const node = CATEGORY_TAXONOMY.find((n) => n.categories.includes(initialCategory));
      if (node) sel.categories.add(node.key);
    }
    return sel;
  }, [catsId, subsId, initialCategory]);
  const setCatSelection = (sel: CategorySelection) =>
    update({ cats: [...sel.categories], subs: [...sel.subcategories], category: undefined });

  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const inputRef = useRef<HTMLInputElement>(null);
  // Opened from the Home search bar: start with the cursor in the field.
  useEffect(() => {
    takeSearchFocus(inputRef.current);
  }, []);
  const [me, setMe] = useState<string | null>(null);
  const [profileResults, setProfileResults] = useState<ProfileRow[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileCounts, setProfileCounts] = useState<Record<string, number>>({});
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    getCurrentUserId().then((id) => setMe(id));
  }, []);

  const activeCount = useMemo(
    () => Object.values(filters).filter((v) => v && v.length > 0).length + brands.length,
    [filters, brands],
  );

  const catChips = useMemo(() => selectionChips(catSelection), [catSelection]);
  const dbCategories = useMemo(() => selectedDbCategories(catSelection), [catSelection]);
  const subLabels = useMemo(() => selectedSubcategoryLabels(catSelection), [catSelection]);

  const hasQuery = q.trim().length > 0;
  const hasCategory = selectionCount(catSelection) > 0;
  const showResults = hasQuery || hasCategory || !!section || activeCount > 0;

  // Debounced søketekst — holder query-key stabil mens brukeren skriver.
  const [debouncedQ, setDebouncedQ] = useState(q.trim());
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);

  // Tekst som kommer utenfra (lenke, tilbake-navigasjon) fyller feltet. Vårt
  // eget ekko av det brukeren nettopp skrev skal ikke overskrive skrivingen.
  useEffect(() => {
    const incoming = (initialQ ?? "").trim();
    if (incoming === debouncedQ) return;
    setQ(initialQ ?? "");
    setDebouncedQ(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ]);

  // Hold søketeksten i URL-en (replace) slik at tilbake-navigasjon fra en
  // annonse gjenoppretter samme søk — og treffer query-cachen.
  useEffect(() => {
    const current = (initialQ ?? "").trim();
    if (current === debouncedQ) return;
    update({ q: debouncedQ || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  // Brands with available listings — one cached request for shortcuts, picker and suggestions.
  const brandIndexQuery = useQuery(brandIndexQueryOptions);
  const brandIndex = brandIndexQuery.data ?? NO_BRANDS;
  const shortcutBrands = useMemo(
    () => topBrands(brandIndex, genderTab, brands),
    [brandIndex, genderTab, brands],
  );
  const brandMatches = useMemo(
    () => (hasQuery ? suggestBrands(brandIndex, q, brands, 20) : []),
    [brandIndex, q, brands, hasQuery],
  );

  const filterInput = useMemo<ListingFilterInput>(
    () => ({
      q: debouncedQ,
      brands,
      categories: dbCategories,
      subcategories: subLabels,
      subcategoryTitleFallback: true,
      ...filters,
      genderTab,
    }),
    [debouncedQ, brands, dbCategories, subLabels, filters, genderTab],
  );
  // Stored spellings of the selected brands (e.g. " Zara ") are part of the request.
  const brandVariants = useMemo(
    () => brands.map((b) => brandIndex.find((e) => e.key === brandKey(b))?.variants ?? []),
    [brands, brandIndex],
  );

  const resultsQuery = useQuery({
    queryKey: ["search-results", { ...filterInput, brandVariants, section: section ?? null }] as const,
    enabled: showResults && (brands.length === 0 || !brandIndexQuery.isPending),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      let query = supabase.from("listings").select("*").eq("status", "active");
      query = applyListingFilters(query, { ...filterInput, brandIndex });
      query = query.order("created_at", { ascending: section !== "trending" });
      const { data } = await query.limit(60);

      const { data: activeBoosts } = await supabase
        .from("promotions")
        .select("listing_id")
        .eq("type", "search_top")
        .eq("status", "active")
        .gt("ends_at", new Date().toISOString());

      const boostedIds = new Set((activeBoosts ?? []).map((p) => p.listing_id));

      const sorted = [...(data ?? [])].sort((a, b) => {
        const aBoosted = boostedIds.has(a.id) ? 1 : 0;
        const bBoosted = boostedIds.has(b.id) ? 1 : 0;
        return bBoosted - aBoosted;
      });

      return hydrateListings(sorted as ListingRow[], {
        thumbnail: true,
        mode: "cover",
      });
    },
  });

  const results: ListingView[] = showResults ? (resultsQuery.data ?? []) : [];
  // Spinner only while there is nothing to show; cached results stay on screen
  // (and keep their scroll position) while a newer answer loads.
  const loading = showResults && resultsQuery.data === undefined;
  const refreshing = showResults && resultsQuery.isFetching;

  // Profile + brand search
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
      // Normalized search term: lowercased, with spaces / -/ _ / . stripped.
      // Must match the SQL definition of profiles.search_slug.
      const normQ = rawQ.toLowerCase().replace(/[\s._-]+/g, "");
      const slugTerm = `%${normQ}%`;

      // Query both the raw fields (preserves prior behaviour) and the normalized
      // search_slug so "gianni cutz", "gianni-cutz", "GIANNICUTZ" all match.
      const orClauses = [
        `username.ilike.${term}`,
        `display_name.ilike.${term}`,
        `name.ilike.${term}`,
      ];
      if (normQ.length > 0) orClauses.push(`search_slug.ilike.${slugTerm}`);

      const { data: profs } = await supabase
        .from("public_profiles")
        .select("id,name,display_name,username,avatar_url,city,search_slug")
        .or(orClauses.join(","))
        .limit(40);
      if (!active) return;
      const list = (profs ?? []) as (ProfileRow & { search_slug?: string | null })[];

      // Counts of active listings per matched profile
      let counts: Record<string, number> = {};
      if (list.length > 0) {
        const ids = list.map((p) => p.id);
        const { data: cnt } = await supabase
          .from("listings")
          .select("user_id")
          .in("user_id", ids)
          .eq("status", "active");
        (cnt ?? []).forEach((r: any) => {
          counts[r.user_id] = (counts[r.user_id] ?? 0) + 1;
        });
        if (active) setProfileCounts(counts);

        // Following state for current user
        const meId = await getCurrentUserId();
        if (meId && active) {
          const { data: mine } = await supabase
            .from("followers")
            .select("following_id")
            .eq("follower_id", meId)
            .in("following_id", ids);
          if (active) {
            setFollowingSet((prev) => {
              const next = new Set(prev);
              (mine ?? []).forEach((r: any) => next.add(r.following_id));
              return next;
            });
          }
        }
      } else {
        setProfileCounts({});
      }

      // Rank: exact username → exact display/name → prefix → substring;
      // profiles with active listings win ties.
      const normalize = (s: string | null | undefined) =>
        (s ?? "").toLowerCase().replace(/[\s._-]+/g, "");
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
      if (active) setProfileResults(ranked.slice(0, 20));


      if (active) setProfileLoading(false);
    };
    const t = setTimeout(run, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [q, hasQuery]);

  const toggleFollow = async (targetId: string) => {
    if (!me || me === targetId) return;
    const isFollowing = followingSet.has(targetId);
    const next = new Set(followingSet);
    if (isFollowing) {
      next.delete(targetId);
      setFollowingSet(next);
      const { error } = await supabase
        .from("followers")
        .delete()
        .eq("follower_id", me)
        .eq("following_id", targetId);
      if (error) {
        const revert = new Set(next);
        revert.add(targetId);
        setFollowingSet(revert);
      }
    } else {
      next.add(targetId);
      setFollowingSet(next);
      const { error } = await supabase
        .from("followers")
        .insert({ follower_id: me, following_id: targetId });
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
    const t = term.trim();
    if (!t) return;
    setRecent((prev) => {
      const next = [t, ...prev.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 5);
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

  const pickCategoryCard = (key: string) => {
    update({ cats: [key], subs: undefined, category: undefined });
  };

  const removeChip = (id: string) => {
    const next: CategorySelection = {
      categories: new Set(catSelection.categories),
      subcategories: new Set(catSelection.subcategories),
    };
    if (id.startsWith("cat:")) next.categories.delete(id.slice(4));
    else if (id.startsWith("sub:")) next.subcategories.delete(id.slice(4));
    setCatSelection(next);
  };

  // Selecting a brand always lands on the product results (never stays on the Marka tab).
  const applyBrands = (next: string[]) => update({ brands: next, tab: undefined });
  const pickSuggestedBrand = (s: BrandSuggestion) => {
    const rest = s.rest.trim();
    setQ(rest);
    setDebouncedQ(rest);
    update({ brands: toggleBrand(brands, s.brand.name), q: rest || undefined, tab: undefined });
    inputRef.current?.blur();
  };

  const patchFilters = (next: Filters & { brands?: string[] }) => update(next);
  const chips: FilterChip[] = [
    ...buildCommonChips(t, brands, {}, patchFilters),
    ...catChips.map((c) => {
      const label = tCategory(c.label, t);
      return {
        id: c.id,
        label,
        removeLabel: t("search.remove_filter", { v: label }),
        onRemove: () => removeChip(c.id),
      };
    }),
    ...buildCommonChips(t, [], filters, patchFilters),
  ];
  const clearAllFilters = () =>
    update({
      brands: undefined,
      cats: undefined,
      subs: undefined,
      category: undefined,
      size: undefined,
      condition: undefined,
      city: undefined,
      gender: undefined,
      priceMin: undefined,
      priceMax: undefined,
    });

  return (
    <MobileShell>
      <div style={{ backgroundColor: BG, minHeight: "100vh" }} className="pb-32">
        <header className="px-5 pt-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.history.back()}
              aria-label={t("common.back")}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform duration-150 active:scale-[0.97] ${FOCUS_RING}`}
              style={{
                backgroundColor: GLASS_BG,
                border: `1px solid ${GLASS_BORDER}`,
                backdropFilter: "blur(8px)",
                WebkitBackdropFilter: "blur(8px)",
              }}
            >
              <ChevronLeft size={22} strokeWidth={2} aria-hidden="true" style={{ color: INK }} />
            </button>
            <h1 className="text-[32px] font-bold leading-none tracking-tight" style={{ color: INK }}>
              {t("search.title")}
            </h1>
          </div>

          <div
            className="mt-5 flex h-[52px] items-center gap-3 rounded-full px-5"
            style={{ backgroundColor: CARD, border: "1px solid var(--brand-border)" }}
            onClick={() => inputRef.current?.focus()}
          >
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
              className="flex-1 bg-transparent text-[16px] outline-none placeholder:font-normal"
              style={{ color: INK }}
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  inputRef.current?.focus();
                }}
                aria-label={t("search.clear_search")}
                className="-mr-2 grid h-11 w-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
              >
                <X aria-hidden="true" className="h-5 w-5" style={{ color: MUTED }} />
              </button>
            )}
          </div>

          {hasQuery && brandMatches.length > 0 && (
            <BrandSuggestions items={brandMatches.slice(0, 3)} onPick={pickSuggestedBrand} />
          )}

          {/* Gender tabs — Femra / Meshkuj / Fëmijë */}
          <GenderTabs value={genderTab} onChange={setGenderTab} />

          {/* Active filters — each chip removes only itself */}
          <ActiveFilterChips chips={chips} onClearAll={clearAllFilters} className="mt-3" />
          {/* Tab bar — only visible when the user is actively searching */}
          {hasQuery && <TabBar tab={tab} setTab={setTab} />}
        </header>

        {!hasQuery && (
          <BrandShortcuts
            brands={shortcutBrands}
            selected={brands}
            onToggle={(name) => applyBrands(toggleBrand(brands, name))}
            onSeeAll={() => setShowBrandPicker(true)}
          />
        )}

        {focused && !hasQuery && !showResults ? (
          <BrowseAndRecent
            recent={recent}
            onBrowseAll={() => navigate({ to: "/users" })}
            onPick={(t) => {
              setQ(t);
              commitRecent(t);
            }}
            onRemove={removeRecent}
            onClear={clearRecent}
          />
        ) : showResults ? (
          <TabbedResults
            tab={tab}
            loading={loading}
            refreshing={refreshing}
            chips={chips}
            profileLoading={profileLoading}
            results={results}
            profiles={profileResults}
            profileCounts={profileCounts}
            followingSet={followingSet}
            me={me}
            onToggleFollow={toggleFollow}
            brands={brandMatches}
            matchedCategories={matchedCategories}
            onPickBrand={pickSuggestedBrand}
            onPickCategory={pickCategoryCard}
          />
        ) : (
          <EksploreList
            genderTab={genderTab}
            onOpenPicker={(key, initialBucket, groupLabel) => {
              setPickerInitialKey(key);
              setPickerInitialGroupLabel(groupLabel);
              setPickerInitialBucket(!!initialBucket);
              setShowCategoryPicker(true);
            }}
          />
        )}

        {showResults && (
          <button
            type="button"
            onClick={() => setShowFilters(true)}
            className="fixed bottom-28 left-1/2 z-40 flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-full px-5 py-3 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2"
            style={{ backgroundColor: INK, color: "var(--brand-surface)" }}
          >
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
            <span className="text-sm font-semibold">{t("search.filter_button")}</span>
            {activeCount > 0 && (
              <span
                className="ml-1 grid h-5 w-5 place-items-center rounded-full bg-white text-[10px] font-bold"
                style={{ color: INK }}
              >
                {activeCount}
              </span>
            )}
          </button>
        )}
      </div>

      <CategoryPickerSheet
        open={showCategoryPicker}
        onOpenChange={(v) => {
          setShowCategoryPicker(v);
          if (!v) {
            setPickerInitialKey(undefined);
            setPickerInitialGroupLabel(undefined);
            setPickerInitialBucket(false);
          }
        }}
        value={catSelection}
        onApply={setCatSelection}
        initialNodeKey={pickerInitialKey}
        initialGroupLabel={pickerInitialGroupLabel}
        initialBucket={pickerInitialBucket}
        gender={genderTab ?? "Femra"}
      />

      <FiltersSheet
        open={showFilters}
        onOpenChange={setShowFilters}
        filters={filters}
        brands={brands}
        onPatch={patchFilters}
        onClear={clearAllFilters}
        onOpenBrands={() => setShowBrandPicker(true)}
      />

      <BrandPickerSheet
        open={showBrandPicker}
        onOpenChange={setShowBrandPicker}
        brands={brandIndex}
        value={brands}
        onApply={applyBrands}
        countKey={filterInput}
        countResults={(draft) => countListings({ ...filterInput, brands: draft, brandIndex })}
      />
    </MobileShell>
  );
}

const EKSPLORE_ROWS: {
  key: string;
  label: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number; style?: React.CSSProperties }>;
}[] = [
  { key: "mode", label: "Modë & aksesorë", Icon: Shirt },
  { key: "femije", label: "Fëmijë & bebe", Icon: Baby },
  { key: "interior", label: "Interier & mobilie", Icon: Archive },
  { key: "outdoor", label: "Outdoor & sport", Icon: Mountain },
  { key: "art", label: "Art & dizajn", Icon: Frame },
  { key: "elektronik", label: "Elektronikë & zë", Icon: Speaker },
  { key: "hobi", label: "Hobi", Icon: Gamepad2 },
];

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
  selected,
  onToggle,
  onSeeAll,
}: {
  brands: BrandEntry[];
  selected: string[];
  onToggle: (name: string) => void;
  onSeeAll: () => void;
}) {
  const { t } = useTranslation();
  if (brands.length === 0) return null;
  const selectedKeys = new Set(selected.map(brandKey));
  return (
    <section className="mt-4 px-5" aria-labelledby="search-brands-heading">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="search-brands-heading"
          className="text-[22px] font-bold leading-tight"
          style={{ color: INK }}
        >
          {t("search.brands_title")}
        </h2>
        <button
          type="button"
          onClick={onSeeAll}
          className={`-mr-2 min-h-11 shrink-0 rounded-full px-2 text-[14px] font-medium ${FOCUS_RING}`}
          style={{ color: MUTED }}
        >
          {t("search.brands_see_all")}
        </button>
      </div>
      <div className="mt-1 flex flex-wrap gap-2">
        {brands.map((b) => {
          const active = selectedKeys.has(b.key);
          return (
            <button
              key={b.key}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(b.name)}
              className={`min-h-11 max-w-full rounded-[13px] px-4 py-2 text-left text-[15px] font-semibold transition-colors ${FOCUS_RING}`}
              style={{
                backgroundColor: active ? CORAL : "var(--brand-surface)",
                color: active ? "#ffffff" : INK,
                border: `1px solid ${active ? CORAL : "var(--brand-border)"}`,
              }}
            >
              <span className="break-words">{b.name}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function GenderTabs({
  value,
  onChange,
}: {
  value: GenderTab | null;
  onChange: (v: GenderTab | null) => void;
}) {
  const { t } = useTranslation();
  const tabs: ("Femra" | "Meshkuj" | "Fëmijë")[] = ["Femra", "Meshkuj", "Fëmijë"];
  return (
    <div
      role="tablist"
      aria-label={t("search.gender_tabs_aria")}
      className="mt-4 flex items-center gap-6"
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
            onClick={() => onChange(active ? null : g)}
            className="relative pb-3 pt-1 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] rounded-sm"
            style={{
              color: active ? INK : MUTED,
              fontWeight: active ? 600 : 500,
            }}
          >
            {g === "Femra" ? t("search.gender_femra") : g === "Meshkuj" ? t("search.gender_meshkuj") : t("search.gender_femije")}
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
          </button>
        );
      })}
    </div>
  );
}

function EksploreList({
  genderTab,
  onOpenPicker,
}: {
  genderTab: "Femra" | "Meshkuj" | "Fëmijë" | null;
  onOpenPicker: (key?: string, initialBucket?: boolean, groupLabel?: string) => void;
}) {
  const { t } = useTranslation();
  const femijeRows = CATEGORY_TAXONOMY.find((n) => n.key === "femije")?.groups ?? [];
  const UNIVERSAL_KEYS = ["interior", "art", "elektronik", "hobi"];
  const rows = EKSPLORE_ROWS.filter(
    (row) => row.key !== "femije" && !UNIVERSAL_KEYS.includes(row.key),
  );
  const childIcons: Record<string, typeof Baby> = {
    Vajza: Venus,
    Djem: Mars,
    Bebe: Baby,
  };

  return (
    <section className="mt-4">
      {genderTab === "Fëmijë" ? (
        femijeRows.map(({ label }) => {
          const Icon = childIcons[label] ?? Baby;
          return (
            <button
              key={label}
              type="button"
              onClick={() => onOpenPicker("femije", false, label)}
              className="flex w-full items-center gap-3 px-5 py-3.5 text-left"
              style={{ borderBottom: "1px solid var(--brand-border)", background: BG }}
            >
              <span
                className="grid place-items-center"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  background: "var(--brand-ink)",
                  flexShrink: 0,
                }}
              >
                <Icon size={18} strokeWidth={1.7} style={{ color: "var(--brand-coral)" }} />
              </span>
              <span className="flex-1 text-[15px] font-medium" style={{ color: INK }}>
                {tCategory(label, t)}
              </span>
              <ChevronRight
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: "var(--brand-ink-muted)" }}
              />
            </button>
          );
        })
      ) : (
        <>
          {rows.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onOpenPicker(key)}
              className="flex w-full items-center gap-3 px-5 py-3.5 text-left"
              style={{ borderBottom: "1px solid var(--brand-border)", background: BG }}
            >
              <span
                className="grid place-items-center"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  background: "var(--brand-ink)",
                  flexShrink: 0,
                }}
              >
                <Icon size={18} strokeWidth={1.7} style={{ color: "var(--brand-coral)" }} />
              </span>
              <span className="flex-1 text-[15px] font-medium" style={{ color: INK }}>
                {tCategory(label, t)}
              </span>
              <ChevronRight
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: "var(--brand-ink-muted)" }}
              />
            </button>
          ))}
          <button
            type="button"
            onClick={() => onOpenPicker(undefined, true)}
            className="flex w-full items-center gap-3 px-5 py-3.5 text-left"
            style={{ borderBottom: "1px solid var(--brand-border)", background: BG }}
          >
            <span
              className="grid place-items-center"
              style={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                background: "var(--brand-ink)",
                flexShrink: 0,
              }}
            >
              <LayoutGrid
                aria-hidden="true"
                size={18}
                strokeWidth={1.7}
                style={{ color: "var(--brand-coral)" }}
              />
            </span>
            <span className="flex-1 text-[15px] font-medium" style={{ color: INK }}>
              {t("search.for_everyone")}
            </span>
            <ChevronRight
              aria-hidden="true"
              className="h-5 w-5"
              style={{ color: "var(--brand-ink-muted)" }}
            />
          </button>
        </>
      )}
    </section>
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
      <section className="mt-8 px-5">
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
    <section className="mt-8 px-5">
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
              backgroundColor: active ? INK : CARD,
              color: active ? "var(--brand-surface)" : INK,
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
      <section className="mt-6 px-5">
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
  chips,
  profileLoading,
  results,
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
  chips: FilterChip[];
  profileLoading: boolean;
  results: ListingView[];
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
  if (tab === "profile") {
    return (
      <section className="mt-6 px-5">
        <p className="mb-3 text-xs" style={{ color: MUTED }}>
          {profileLoading ? t("search.searching") : t("search.profiles_count").replace("{n}", String(profiles.length))}
        </p>
        {profileLoading ? (
          <div role="status" aria-live="polite" className="grid place-items-center py-10">
            <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin" style={{ color: MUTED }} />
            <span className="sr-only">{t("search.loading_sr")}</span>
          </div>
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
      <section className="mt-6 px-5">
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
      <section className="mt-6 px-5">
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
        <section className="mt-6 px-5">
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
        <section className="mt-4 px-5">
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
      <ResultsSection loading={loading} refreshing={refreshing} results={results} chips={chips} />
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

function ResultsSection({
  loading,
  refreshing,
  results,
  chips,
}: {
  loading: boolean;
  refreshing: boolean;
  results: ListingView[];
  chips: FilterChip[];
}) {
  const { t } = useTranslation();
  const busy = loading || refreshing;
  return (
    <section className="mt-6 px-5" aria-busy={busy}>
      {(busy || results.length > 0) && (
        <p className="mb-3 text-[13px]" style={{ color: MUTED }} aria-live="polite">
          {busy
            ? t("search.searching")
            : results.length === 1
              ? t("search.results_one", { n: 1 })
              : t("search.results_count", { n: results.length })}
        </p>
      )}
      {loading || (results.length === 0 && refreshing) ? (
        <div role="status" aria-live="polite" className="grid place-items-center py-10">
          <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin" style={{ color: MUTED }} />
          <span className="sr-only">{t("search.searching_sr")}</span>
        </div>
      ) : results.length === 0 ? (
        <div role="status" className="flex flex-col items-center px-2 py-6 text-center">
          <p className="text-[17px] font-semibold" style={{ color: INK }}>
            {t("search.no_results_title")}
          </p>
          <p className="mt-1.5 max-w-[300px] text-[14px] leading-normal" style={{ color: MUTED }}>
            {t("search.no_results_hint")}
          </p>
          {chips.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {chips.slice(0, 2).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.onRemove}
                  className={`min-h-11 rounded-full px-4 text-[14px] font-semibold ${FOCUS_RING}`}
                  style={{ border: "1px solid var(--brand-border)", color: INK }}
                >
                  {chip.removeLabel}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          className="grid grid-cols-2 gap-3 transition-opacity duration-150"
          style={{ opacity: refreshing ? 0.6 : 1 }}
        >
          {results.map((r, i) => (
            <CreamListingCard key={r.id} listing={r} eager={i < 4} />
          ))}
        </div>
      )}
    </section>
  );
}

function CreamListingCard({ listing, eager = false }: { listing: ListingView; eager?: boolean }) {
  return (
    <Link to="/product/$id" params={{ id: listing.id }} className="group block">
      <div
        className="relative aspect-[3/4] overflow-hidden rounded-2xl"
        style={{ backgroundColor: CARD }}
      >
        {listing.coverUrl && (
          <img
            src={listing.coverUrl}
            alt={listing.title}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            decoding="async"
            className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
          />
        )}
        
      </div>
      <div className="mt-2 px-0.5">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-1 text-sm font-medium" style={{ color: INK }}>
            {listing.title}
          </p>
          <p className="shrink-0 text-sm font-semibold" style={{ color: INK }}>
            €{listing.price}
          </p>
        </div>
        <p className="mt-0.5 text-xs" style={{ color: MUTED }}>
          {(listing.brand || listing.category) + " · " + listing.size}
        </p>
        {listing.city && (
          <p className="text-xs" style={{ color: MUTED }}>
            {listing.city}
          </p>
        )}
      </div>
    </Link>
  );
}

function FiltersSheet({
  open,
  onOpenChange,
  filters,
  brands,
  onPatch,
  onClear,
  onOpenBrands,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  filters: Filters;
  brands: string[];
  onPatch: (next: Filters) => void;
  onClear: () => void;
  onOpenBrands: () => void;
}) {
  const { t } = useTranslation();
  const { cities } = useCities();
  const cityNames = cities.map((c) => c.name);
  // Typed fields keep their own text so typing never waits for the URL.
  const [typed, setTyped] = useState({ size: "", priceMin: "", priceMax: "" });
  useEffect(() => {
    setTyped({
      size: filters.size ?? "",
      priceMin: filters.priceMin ?? "",
      priceMax: filters.priceMax ?? "",
    });
  }, [open, filters.size, filters.priceMin, filters.priceMax]);
  const type = (key: "size" | "priceMin" | "priceMax", value: string) => {
    setTyped((p) => ({ ...p, [key]: value }));
    onPatch({ [key]: value });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        className="overflow-y-auto border-0"
        style={{ backgroundColor: BG }}
      >
        <div className="flex items-center gap-3 pb-4">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={t("common.back")}
            className="grid place-items-center rounded-full transition-transform duration-150 active:scale-[0.97]"
            style={{
              width: 44,
              height: 44,
              backgroundColor: "rgba(255,255,255,0.7)",
              border: "1px solid color-mix(in srgb, var(--brand-border) 80%, transparent)",
              backdropFilter: "blur(8px)",
            }}
          >
            <ChevronLeft size={22} color="var(--brand-ink)" strokeWidth={2} />
          </button>
          <SheetTitle style={{ color: INK }}>{t("search.filters_title")}</SheetTitle>
        </div>
        <div className="mt-4 space-y-5">
          <div>
            <Label style={{ color: INK }}>{t("search.filter_brand")}</Label>
            <button
              type="button"
              onClick={onOpenBrands}
              className={`mt-2 flex min-h-12 w-full items-center gap-3 rounded-[14px] px-4 text-left ${FOCUS_RING}`}
              style={{ border: "1px solid var(--brand-border)", backgroundColor: CARD }}
            >
              <span
                className="min-w-0 flex-1 break-words text-[15px]"
                style={{ color: brands.length > 0 ? INK : MUTED, fontWeight: brands.length > 0 ? 600 : 400 }}
              >
                {brands.length > 0 ? brands.join(", ") : t("search.filter_brand_any")}
              </span>
              <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" style={{ color: MUTED }} />
            </button>
          </div>
          <FilterChips
label={t("search.filter_condition")}
            value={filters.condition}
            onChange={(v) => onPatch({ condition: v })}
            options={[...CONDITIONS]}
          />
          <FilterChips
label={t("search.filter_city")}
            value={filters.city}
            onChange={(v) => onPatch({ city: v })}
            options={cityNames}
          />
          <FilterChips
label={t("search.filter_gender")}
            value={filters.gender}
            onChange={(v) => onPatch({ gender: v })}
            options={[...GENDERS]}
          />
          <div>
            <Label style={{ color: INK }}>{t("search.filter_size")}</Label>
            <Input
              value={typed.size}
              onChange={(e) => type("size", e.target.value)}
              placeholder={t("search.filter_size_ph")}
              className="mt-1 border-0"
              style={{ backgroundColor: CARD, color: INK }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label style={{ color: INK }}>{t("search.filter_price_min")}</Label>
              <Input
                type="number"
                value={typed.priceMin}
                onChange={(e) => type("priceMin", e.target.value)}
                className="mt-1 border-0"
                style={{ backgroundColor: CARD, color: INK }}
              />
            </div>
            <div>
              <Label style={{ color: INK }}>{t("search.filter_price_max")}</Label>
              <Input
                type="number"
                value={typed.priceMax}
                onChange={(e) => type("priceMax", e.target.value)}
                className="mt-1 border-0"
                style={{ backgroundColor: CARD, color: INK }}
              />
            </div>
          </div>
          <div className="flex gap-2 pt-2 pb-24">
            <button
              onClick={onClear}
              className="flex-1 rounded-full py-3 text-sm font-medium"
              style={{ backgroundColor: CARD, color: INK }}
            >
              {t("search.clear")}
            </button>
            <button
              onClick={() => onOpenChange(false)}
              className="flex-1 rounded-full py-3 text-sm font-semibold"
              style={{ backgroundColor: INK, color: "var(--brand-surface)" }}
            >
              {t("search.apply")}
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function FilterChips({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  const { t } = useTranslation();
  return (
    <div>
      <Label style={{ color: INK }}>{label}</Label>
      <div role="group" aria-label={label} className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const active = value === o;
          return (
            <button
              key={o}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? "" : o)}
              className="rounded-full px-3 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
              style={{
                backgroundColor: active ? INK : CARD,
                color: active ? "var(--brand-surface)" : INK,
                border: active ? "none" : "1px solid var(--brand-border)",
              }}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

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
  ChevronDown,
  Tag,
} from "lucide-react";
import { useTranslation } from "@/i18n";
import { SwipeBackWrapper } from "@/components/SwipeBackWrapper";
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

import { ListingCard } from "@/components/marketplace/ListingCard";
import { MobileShell } from "@/components/marketplace/MobileShell";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserId } from "@/hooks/useCurrentUser";
import { HOME_CATEGORIES } from "@/lib/categories";
import {
  CONDITIONS,
  hydrateListings,
  type ListingRow,
  type ListingView,
} from "@/lib/listings";
import { useCities } from "@/hooks/useCities";
import { prefetchPublicProfile } from "@/lib/profile-queries";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { CategoryPickerSheet } from "@/components/marketplace/CategoryPickerSheet";
import { SizeFilterSheet } from "@/components/marketplace/SizeFilterSheet";
import { tCategory as tCategoryShared } from "@/i18n/tCategory";
import { warmImage } from "@/lib/prefetch";
import {
  SHORTCUTS,
  activeShortcut,
  isShortcutId,
  keepCompatibleSizes,
  refineOptions,
  shortcutsForTab,
  sizeGroupsFor,
  type RefineOption,
  type ShortcutId,
} from "@/lib/explore-shortcuts";
import veshjeFemra from "@/assets/explore-veshje-femra.webp.asset.json";
import kepuceFemra from "@/assets/explore-kepuce-femra.webp.asset.json";
import cantaFemra from "@/assets/explore-canta-femra.webp.asset.json";
import aksesoreFemra from "@/assets/explore-aksesore-femra.webp.asset.json";
import sportFemra from "@/assets/explore-sport-femra.webp.asset.json";
import teTjera from "@/assets/explore-te-tjera.webp.asset.json";
import veshjeMeshkuj from "@/assets/explore-veshje-meshkuj.webp.asset.json";
import kepuceMeshkuj from "@/assets/explore-kepuce-meshkuj.webp.asset.json";
import cantaMeshkuj from "@/assets/explore-canta-meshkuj.webp.asset.json";
import aksesoreMeshkuj from "@/assets/explore-aksesore-meshkuj.webp.asset.json";
import sportMeshkuj from "@/assets/explore-sport-meshkuj.webp.asset.json";
import vajzaPhoto from "@/assets/explore-vajza.webp.asset.json";
import djemPhoto from "@/assets/explore-djem.webp.asset.json";
import bebePhoto from "@/assets/explore-bebe.webp.asset.json";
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
/** Backdrop tone of the category photos, shown while a photo loads. */
const PHOTO_BG = "#EDE4D8";

/** One studio photo per category shortcut and tab. */
const SHORTCUT_IMAGES: Record<GenderTab, Partial<Record<ShortcutId, string>>> = {
  Femra: {
    veshje: veshjeFemra.url,
    kepuce: kepuceFemra.url,
    canta: cantaFemra.url,
    aksesore: aksesoreFemra.url,
    sport: sportFemra.url,
    tjera: teTjera.url,
  },
  Meshkuj: {
    veshje: veshjeMeshkuj.url,
    kepuce: kepuceMeshkuj.url,
    canta: cantaMeshkuj.url,
    aksesore: aksesoreMeshkuj.url,
    sport: sportMeshkuj.url,
    tjera: teTjera.url,
  },
  Fëmijë: { vajza: vajzaPhoto.url, djem: djemPhoto.url, bebe: bebePhoto.url },
};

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

// Tab used when the link carries none; follows the customer's last choice in this session.
let rememberedTab: GenderTab = "Femra";

type CategoryContext = {
  g?: GenderTab;
  sc?: ShortcutId | undefined;
  cats?: string[];
  subs?: string[];
};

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
  const [showSizePicker, setShowSizePicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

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

  const genderTab: GenderTab = search.g ?? rememberedTab;
  useEffect(() => {
    if (search.g) rememberedTab = search.g;
  }, [search.g]);
  const tab: Tab = search.tab ?? "main";
  const setTab = (next: Tab) => update({ tab: next === "main" ? undefined : next });

  const brandsId = (search.brands ?? []).join("\u0001");
  const brands = useMemo(() => (brandsId ? brandsId.split("\u0001") : []), [brandsId]);

  // A link from before sizes could be combined still carries a single `size`.
  const sizesId = (search.sizes ?? (search.size ? [search.size] : [])).join("\u0001");
  const sizes = useMemo(() => (sizesId ? sizesId.split("\u0001") : []), [sizesId]);

  const filters: Filters = useMemo(
    () => ({
      condition: search.condition,
      city: search.city,
      gender: search.gender,
      priceMin: search.priceMin,
      priceMax: search.priceMax,
    }),
    [search.condition, search.city, search.gender, search.priceMin, search.priceMax],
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

  // The photo the customer tapped. It narrows the same shared filters as the pickers.
  const shortcut = activeShortcut(genderTab, search.sc);

  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const inputRef = useRef<HTMLInputElement>(null);
  const [me, setMe] = useState<string | null>(null);
  const [profileResults, setProfileResults] = useState<ProfileRow[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileCounts, setProfileCounts] = useState<Record<string, number>>({});
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    getCurrentUserId().then((id) => setMe(id));
  }, []);

  // The other tabs' photos are fetched once, so switching tabs never shows empty tiles.
  useEffect(() => {
    for (const images of Object.values(SHORTCUT_IMAGES)) {
      for (const src of Object.values(images)) warmImage(src);
    }
  }, []);

  const catChips = useMemo(() => selectionChips(catSelection), [catSelection]);
  const dbCategories = useMemo(() => selectedDbCategories(catSelection), [catSelection]);
  const subLabels = useMemo(() => selectedSubcategoryLabels(catSelection), [catSelection]);
  const categories = useMemo(
    () => (dbCategories.length > 0 ? dbCategories : (shortcut?.categories ?? [])),
    [dbCategories, shortcut],
  );
  const sizeGroups = useMemo(
    () => sizeGroupsFor(genderTab, shortcut, subLabels),
    [genderTab, shortcut, subLabels],
  );

  /**
   * Every change of tab, photo or category goes through here, so sizes that no
   * longer exist for the new selection are dropped instead of hiding all results.
   */
  const setContext = (next: CategoryContext) => {
    const nextTab = next.g ?? genderTab;
    const nextShortcut = activeShortcut(nextTab, "sc" in next ? next.sc : search.sc);
    const nextSubs = "subs" in next ? (next.subs ?? []) : [...catSelection.subcategories];
    const labels = nextSubs
      .map((key) => key.split("::")[1])
      .filter((label): label is string => !!label);
    update({
      ...next,
      category: undefined,
      size: undefined,
      sizes: keepCompatibleSizes(sizes, sizeGroupsFor(nextTab, nextShortcut, labels)),
    });
  };

  const setGenderTab = (next: GenderTab) => {
    if (next === genderTab) return;
    rememberedTab = next;
    // Women's and men's photos mean the same categories; children's are their own.
    const sameShelves = (next === "Fëmijë") === (genderTab === "Fëmijë");
    if (sameShelves) setContext({ g: next });
    else setContext({ g: next, sc: undefined, cats: [], subs: [] });
  };

  const pickShortcut = (id: ShortcutId) =>
    setContext({ sc: shortcut?.id === id ? undefined : id, cats: [], subs: [] });

  const toggleRefine = (option: RefineOption) => {
    if (option.kind === "category") {
      const chosen = catSelection.categories.has(option.key);
      setContext({ cats: chosen ? [] : [option.key], subs: [] });
      return;
    }
    const subs = new Set(catSelection.subcategories);
    if (subs.has(option.key)) subs.delete(option.key);
    else subs.add(option.key);
    setContext({ subs: [...subs] });
  };

  // Chosen in the full category list: it replaces the photo shortcut.
  const setCatSelection = (sel: CategorySelection) =>
    setContext({ sc: undefined, cats: [...sel.categories], subs: [...sel.subcategories] });

  const hasQuery = q.trim().length > 0;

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

  // Brands with available listings — one cached request for the picker and suggestions.
  const brandIndexQuery = useQuery(brandIndexQueryOptions);
  const brandIndex = brandIndexQuery.data ?? NO_BRANDS;
  const brandMatches = useMemo(
    () => (hasQuery ? suggestBrands(brandIndex, q, brands, 20) : []),
    [brandIndex, q, brands, hasQuery],
  );

  // Browsing a tab shows that tab's fashion only. Once the customer searches or
  // picks a brand or category, items without a gender (electronics, sport, …) count too.
  const neutralPasses =
    debouncedQ.length > 0 || brands.length > 0 || categories.length > 0 || subLabels.length > 0;

  const filterInput = useMemo<ListingFilterInput>(() => {
    const input: ListingFilterInput = {
      q: debouncedQ,
      brands,
      categories,
      subcategories: subLabels,
      subcategoryTitleFallback: true,
      ...filters,
      sizes,
      genderTab,
      neutralPassesGenderTab: neutralPasses,
    };
    if (shortcut?.genders) input.genders = shortcut.genders;
    if (shortcut?.babyOnly) input.babyOnly = true;
    return input;
  }, [debouncedQ, brands, categories, subLabels, filters, sizes, genderTab, neutralPasses, shortcut]);
  // Stored spellings of the selected brands (e.g. " Zara ") are part of the request.
  const brandVariants = useMemo(
    () => brands.map((b) => brandIndex.find((e) => e.key === brandKey(b))?.variants ?? []),
    [brands, brandIndex],
  );

  const resultsQuery = useQuery({
    queryKey: ["search-results", { ...filterInput, brandVariants, section: section ?? null }] as const,
    enabled: brands.length === 0 || !brandIndexQuery.isPending,
    staleTime: 30_000,
    // Earlier results stay while a narrower answer loads — but never another tab's.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1].genderTab === genderTab ? previous : undefined,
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

  const results: ListingView[] = resultsQuery.data ?? [];
  // Placeholders only while there is nothing to show; cached results stay on screen
  // (and keep their scroll position) while a newer answer loads.
  const loading = resultsQuery.data === undefined;
  const refreshing = resultsQuery.isFetching;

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

  const pickCategoryCard = (key: string) => setContext({ sc: undefined, cats: [key], subs: [] });

  const removeChip = (id: string) => {
    const next: CategorySelection = {
      categories: new Set(catSelection.categories),
      subcategories: new Set(catSelection.subcategories),
    };
    if (id.startsWith("cat:")) next.categories.delete(id.slice(4));
    else if (id.startsWith("sub:")) next.subcategories.delete(id.slice(4));
    setContext({ cats: [...next.categories], subs: [...next.subcategories] });
  };

  // Selecting a brand always lands on the product results (never stays on the Marka tab).
  const applyBrands = (next: string[]) => update({ brands: next, tab: undefined });
  const applySizes = (next: string[]) => update({ sizes: next, size: undefined });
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
    ...sizes.map((size) => ({
      id: `size:${size}`,
      label: size,
      removeLabel: t("search.remove_size", { v: size }),
      onRemove: () => applySizes(sizes.filter((s) => s !== size)),
    })),
    // Under a photo shortcut the selected pills already show (and remove) these.
    ...(shortcut
      ? []
      : catChips.map((c) => {
          const label = tCategory(c.label, t);
          return {
            id: c.id,
            label,
            removeLabel: t("search.remove_filter", { v: label }),
            onRemove: () => removeChip(c.id),
          };
        })),
    ...buildCommonChips(t, [], filters, patchFilters),
  ];
  const clearAllFilters = () =>
    update({
      brands: undefined,
      sc: undefined,
      cats: undefined,
      subs: undefined,
      category: undefined,
      size: undefined,
      sizes: undefined,
      condition: undefined,
      city: undefined,
      gender: undefined,
      priceMin: undefined,
      priceMax: undefined,
    });
  const canClear = chips.length > 0 || !!shortcut;

  const moreFilterCount =
    [filters.condition, filters.city, filters.gender].filter(Boolean).length +
    (filters.priceMin || filters.priceMax ? 1 : 0) +
    (shortcut ? 0 : selectionCount(catSelection));
  const categorySummary = shortcut
    ? t(shortcut.labelKey)
    : catChips.map((c) => tCategory(c.label, t)).join(", ");

  const refine = shortcut ? refineOptions(shortcut, [...catSelection.categories]) : [];
  const showRecent = focused && !hasQuery && !canClear;

  return (
    <MobileShell>
      <div style={{ backgroundColor: BG, minHeight: "100vh" }} className="pb-32">
        <header className="px-4 pt-2">
          <div className="-ml-3 flex h-[52px] items-center gap-0.5">
            <button
              type="button"
              onClick={() => window.history.back()}
              aria-label={t("common.back")}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform duration-150 active:scale-[0.97] ${FOCUS_RING}`}
            >
              <ChevronLeft size={24} strokeWidth={1.8} aria-hidden="true" style={{ color: INK }} />
            </button>
            <h1 className="leading-none" style={{ color: INK }}>
              {t("search.title")}
            </h1>
          </div>

          <div
            className="mt-1 flex h-[46px] items-center gap-2.5 rounded-full px-4"
            style={{ backgroundColor: "var(--brand-rose-soft)" }}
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
              className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:font-normal"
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
        </header>

        {/* Femra / Meshkuj / Fëmijë */}
        <GenderTabs value={genderTab} onChange={setGenderTab} />

        {/* The same three buttons, in the same place, on every tab */}
        <div className="mt-3 grid grid-cols-3 gap-2 px-[14px]">
          <QuickFilterButton
            label={t("search.filter_brand")}
            count={brands.length}
            onClick={() => setShowBrandPicker(true)}
            trailing={<ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />}
          />
          <QuickFilterButton
            label={t("search.filter_size")}
            count={sizes.length}
            disabled={sizeGroups.length === 0}
            disabledHint={t("search.size_not_needed")}
            onClick={() => setShowSizePicker(true)}
            trailing={<ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />}
          />
          <QuickFilterButton
            label={t("search.filters_title")}
            count={moreFilterCount}
            onClick={() => setShowFilters(true)}
            leading={<SlidersHorizontal aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />}
          />
        </div>

        {/* Active filters — each chip removes only itself */}
        <ActiveFilterChips chips={chips} onClearAll={clearAllFilters} className="mt-3 px-4" />

        {/* Result tabs — only while the customer is typing a search */}
        {hasQuery && (
          <div className="px-4">
            <TabBar tab={tab} setTab={setTab} />
          </div>
        )}

        {showRecent ? (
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
        ) : hasQuery ? (
          <TabbedResults
            tab={tab}
            loading={loading}
            refreshing={refreshing}
            canClear={canClear}
            onClear={clearAllFilters}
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
          <>
            <CategoryGrid tab={genderTab} selected={shortcut?.id} onPick={pickShortcut} />
            {refine.length > 0 && (
              <RefinePills
                options={refine}
                selection={catSelection}
                onToggle={toggleRefine}
              />
            )}
            <div
              aria-hidden="true"
              className="mx-[14px] mt-5"
              style={{ borderTop: "1px solid var(--brand-border)" }}
            />
            <ResultsSection
              loading={loading}
              refreshing={refreshing}
              results={results}
              canClear={canClear}
              onClear={clearAllFilters}
            />
          </>
        )}
      </div>

      <CategoryPickerSheet
        open={showCategoryPicker}
        onOpenChange={setShowCategoryPicker}
        value={catSelection}
        onApply={setCatSelection}
        gender={genderTab}
      />

      <FiltersSheet
        open={showFilters}
        onOpenChange={setShowFilters}
        filters={filters}
        categorySummary={categorySummary}
        onPatch={patchFilters}
        onClear={clearAllFilters}
        onOpenCategories={() => {
          // The category list is its own full-screen page, so the filter sheet steps aside.
          setShowFilters(false);
          setShowCategoryPicker(true);
        }}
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

      <SizeFilterSheet
        open={showSizePicker}
        onOpenChange={setShowSizePicker}
        groups={sizeGroups.map((g) => ({
          id: g.id,
          label: t(g.id === "shoes" ? "search.cat_kepuce" : "search.cat_veshje"),
          options: g.options,
        }))}
        value={sizes}
        onApply={applySizes}
      />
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

function CategoryGrid({
  tab,
  selected,
  onPick,
}: {
  tab: GenderTab;
  selected: ShortcutId | undefined;
  onPick: (id: ShortcutId) => void;
}) {
  const { t } = useTranslation();
  const images = SHORTCUT_IMAGES[tab];
  return (
    <div
      role="group"
      aria-label={t("search.categories_aria")}
      className="mt-4 grid grid-cols-3 gap-x-[9px] gap-y-3.5 px-[14px]"
    >
      {shortcutsForTab(tab).map((id) => {
        const active = selected === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(id)}
            className={`flex min-w-0 flex-col items-center rounded-[14px] ${FOCUS_RING}`}
          >
            <span
              className="block aspect-[13/12] w-full overflow-hidden rounded-[14px]"
              style={{
                backgroundColor: PHOTO_BG,
                outline: active ? `2px solid ${CORAL}` : "none",
                outlineOffset: 2,
              }}
            >
              <img
                src={images[id]}
                alt=""
                width={480}
                height={480}
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </span>
            <span
              className="mt-1.5 max-w-full truncate text-[15px] leading-tight"
              style={{ color: active ? CORAL : INK, fontWeight: active ? 600 : 500 }}
            >
              {t(SHORTCUTS[id].labelKey)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function RefinePills({
  options,
  selection,
  onToggle,
}: {
  options: RefineOption[];
  selection: CategorySelection;
  onToggle: (option: RefineOption) => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t("search.refine_aria")}
      className="no-scrollbar mt-4 flex gap-2 overflow-x-auto px-[14px]"
    >
      {options.map((option) => {
        const active =
          option.kind === "category"
            ? selection.categories.has(option.key)
            : selection.subcategories.has(option.key);
        return (
          <button
            key={option.key}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(option)}
            className={`min-h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-[14px] transition-colors ${FOCUS_RING}`}
            style={{
              fontWeight: active ? 600 : 500,
              color: active ? CORAL : INK,
              backgroundColor: active
                ? "color-mix(in srgb, var(--brand-rose) 10%, var(--brand-surface))"
                : "var(--brand-surface)",
              border: `1px solid ${active ? CORAL : "var(--brand-border)"}`,
            }}
          >
            {tCategory(option.label, t)}
          </button>
        );
      })}
    </div>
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
      <section className="mt-6 px-4">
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
        className="aspect-[9/10] rounded-[11px]"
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
  canClear,
  onClear,
  showCount = false,
}: {
  loading: boolean;
  refreshing: boolean;
  results: ListingView[];
  /** Filters are active, so an empty answer offers to clear them. */
  canClear: boolean;
  onClear: () => void;
  /** "12 results" line, shown for typed searches only. */
  showCount?: boolean;
}) {
  const { t } = useTranslation();
  const busy = loading || refreshing;
  const waiting = loading || (results.length === 0 && refreshing);
  return (
    <section className={`${showCount ? "mt-5" : "mt-4"} px-2.5`} aria-busy={busy}>
      {showCount && (busy || results.length > 0) && (
        <p className="mb-3 px-1.5 text-[13px]" style={{ color: MUTED }} aria-live="polite">
          {busy
            ? t("search.searching")
            : results.length === 1
              ? t("search.results_one", { n: 1 })
              : t("search.results_count", { n: results.length })}
        </p>
      )}
      {waiting ? (
        <div role="status" className="grid grid-cols-2 gap-x-1.5 gap-y-3.5">
          <span className="sr-only">{t("search.searching_sr")}</span>
          {[0, 1, 2, 3].map((i) => (
            <ResultCardPlaceholder key={i} />
          ))}
        </div>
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
          className="grid grid-cols-2 gap-x-1.5 gap-y-3.5 transition-opacity duration-150"
          style={{ opacity: refreshing ? 0.6 : 1 }}
        >
          {results.map((r, i) => (
            <ListingCard key={r.id} listing={r} eager={i < 4} />
          ))}
        </div>
      )}
    </section>
  );
}

function FilterSection({
  title,
  summary,
  defaultOpen,
  children,
}: {
  title: string;
  summary?: string | undefined;
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section style={{ borderBottom: "1px solid var(--brand-border)" }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-14 w-full items-center gap-3 rounded-lg text-left ${FOCUS_RING}`}
      >
        <span className="text-[16px] font-semibold" style={{ color: INK }}>
          {title}
        </span>
        <span className="min-w-0 flex-1 truncate text-right text-[15px]" style={{ color: CORAL }}>
          {summary}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          style={{ color: MUTED }}
        />
      </button>
      {open && <div className="pb-4">{children}</div>}
    </section>
  );
}

function FiltersSheet({
  open,
  onOpenChange,
  filters,
  categorySummary,
  onPatch,
  onClear,
  onOpenCategories,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  filters: Filters;
  categorySummary: string;
  onPatch: (next: Filters) => void;
  onClear: () => void;
  onOpenCategories: () => void;
}) {
  const { t } = useTranslation();
  const { cities } = useCities();
  const cityNames = cities.map((c) => c.name);
  // Typed fields keep their own text so typing never waits for the URL.
  const [typed, setTyped] = useState({ priceMin: "", priceMax: "" });
  useEffect(() => {
    setTyped({ priceMin: filters.priceMin ?? "", priceMax: filters.priceMax ?? "" });
  }, [open, filters.priceMin, filters.priceMax]);
  const type = (key: "priceMin" | "priceMax", value: string) => {
    setTyped((p) => ({ ...p, [key]: value }));
    onPatch({ [key]: value });
  };
  const priceSummary =
    filters.priceMin && filters.priceMax
      ? t("search.price_range", { a: filters.priceMin, b: filters.priceMax })
      : filters.priceMax
        ? t("search.price_up_to", { n: filters.priceMax })
        : filters.priceMin
          ? t("search.price_from", { n: filters.priceMin })
          : undefined;
  const priceField = "h-12 rounded-[12px] border px-3.5 text-[16px] shadow-none";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        aria-describedby={undefined}
        className="border-0 p-0"
        style={{ backgroundColor: BG }}
      >
        <div className="absolute inset-0 flex flex-col">
          <div
            className="flex shrink-0 items-center gap-3 px-5 pb-2"
            style={{ paddingTop: "max(env(safe-area-inset-top), 20px)" }}
          >
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label={t("common.back")}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform duration-150 active:scale-[0.97] ${FOCUS_RING}`}
            >
              <ChevronLeft size={24} color="var(--brand-ink)" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <SheetTitle className="text-[22px] font-bold leading-tight" style={{ color: INK }}>
              {t("search.filters_title")}
            </SheetTitle>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
            <section style={{ borderBottom: "1px solid var(--brand-border)" }}>
              <button
                type="button"
                onClick={onOpenCategories}
                className={`flex min-h-14 w-full items-center gap-3 rounded-lg text-left ${FOCUS_RING}`}
              >
                <span className="shrink-0 text-[16px] font-semibold" style={{ color: INK }}>
                  {t("search.filter_category")}
                </span>
                <span
                  className="min-w-0 flex-1 truncate text-right text-[15px]"
                  style={{ color: categorySummary ? CORAL : MUTED }}
                >
                  {categorySummary || t("search.filter_category_any")}
                </span>
                <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" style={{ color: MUTED }} />
              </button>
            </section>

            <FilterSection
              title={t("search.filter_condition")}
              summary={filters.condition ? tCategoryShared(filters.condition, t) : undefined}
              defaultOpen
            >
              <FilterChips
                label={t("search.filter_condition")}
                value={filters.condition}
                onChange={(v) => onPatch({ condition: v })}
                options={[...CONDITIONS]}
                translate
              />
            </FilterSection>

            <FilterSection title={t("search.filter_price")} summary={priceSummary} defaultOpen>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="filter-price-min" className="text-[14px]" style={{ color: MUTED }}>
                    {t("search.filter_price_min")}
                  </Label>
                  <Input
                    id="filter-price-min"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={typed.priceMin}
                    onChange={(e) => type("priceMin", e.target.value)}
                    className={`mt-1.5 ${priceField}`}
                    style={{ backgroundColor: CARD, color: INK, borderColor: "var(--brand-border)" }}
                  />
                </div>
                <div>
                  <Label htmlFor="filter-price-max" className="text-[14px]" style={{ color: MUTED }}>
                    {t("search.filter_price_max")}
                  </Label>
                  <Input
                    id="filter-price-max"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={typed.priceMax}
                    onChange={(e) => type("priceMax", e.target.value)}
                    className={`mt-1.5 ${priceField}`}
                    style={{ backgroundColor: CARD, color: INK, borderColor: "var(--brand-border)" }}
                  />
                </div>
              </div>
            </FilterSection>

            <FilterSection
              title={t("search.filter_city")}
              summary={filters.city}
              defaultOpen={!!filters.city}
            >
              <FilterChips
                label={t("search.filter_city")}
                value={filters.city}
                onChange={(v) => onPatch({ city: v })}
                options={cityNames}
              />
            </FilterSection>
          </div>

          <div
            className="flex shrink-0 gap-2.5 px-5 pt-3"
            style={{
              borderTop: "1px solid var(--brand-border)",
              backgroundColor: BG,
              // The app's bottom bar stays above sheets; keep the buttons clear of it.
              paddingBottom: "calc(92px + env(safe-area-inset-bottom))",
            }}
          >
            <button
              type="button"
              onClick={onClear}
              className={`h-[52px] flex-1 rounded-full text-[15px] font-semibold ${FOCUS_RING}`}
              style={{ border: "1px solid var(--brand-border)", color: INK }}
            >
              {t("search.clear_filters")}
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className={`h-[52px] flex-[1.3] rounded-full text-[15px] font-semibold ${FOCUS_RING}`}
              style={{ backgroundColor: "var(--primary)", color: "var(--brand-surface)" }}
            >
              {t("search.show_results")}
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
  translate = false,
}: {
  label: string;
  value?: string | undefined;
  onChange: (v: string) => void;
  options: string[];
  /** Show a translated label; the stored value is what gets filtered on. */
  translate?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = value === o;
        return (
          <button
            key={o}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? "" : o)}
            className={`min-h-10 rounded-full px-4 text-[14px] transition-colors ${FOCUS_RING}`}
            style={{
              fontWeight: active ? 600 : 500,
              backgroundColor: active ? CORAL : CARD,
              color: active ? "var(--brand-surface)" : INK,
              border: `1px solid ${active ? CORAL : "var(--brand-border)"}`,
            }}
          >
            {translate ? tCategoryShared(o, t) : o}
          </button>
        );
      })}
    </div>
  );
}

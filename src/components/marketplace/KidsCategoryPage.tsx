import { DelayedLoading } from "@/components/marketplace/DelayedLoading";
import { usePageBack } from "@/hooks/usePageBack";
import { getRouteApi } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, Search, SlidersHorizontal, X } from "lucide-react";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";
import { supabase } from "@/integrations/supabase/client";
import { applyListingAvailability } from "@/lib/listing-availability";
import { applyListingFilters, buildBrandIndex, countListings, type BrandRow, type ListingFilterInput } from "@/lib/listing-search";
import { hydrateListings, type ListingRow } from "@/lib/listings";
import { kidsFilterInput, kidsProductTypes, kidsSelection, kidsShortcut, KIDS_NODE, KIDS_SHORTCUTS } from "@/lib/kids-browsing";
import { sizeGroupsFor, SHORTCUTS } from "@/lib/explore-shortcuts";
import { MobileShell } from "./MobileShell";
import { SHORTCUT_IMAGES, SubcategoryTabs } from "./ExploreCategoryTiles";
import { ListingCard } from "./ListingCard";
import { BrandPickerSheet } from "./BrandPickerSheet";
import { SizeFilterSheet } from "./SizeFilterSheet";
import { ExploreFiltersSheet, type ExploreFilterValues } from "./ExploreFiltersSheet";
import { ActiveFilterChips, buildCommonChips, type FilterChip } from "./ActiveFilterChips";
import type { CategorySelection } from "@/lib/category-taxonomy";
import "./kids-category.css";

const route = getRouteApi("/search");
export function KidsCategoryPage() {
  const goBack = usePageBack();
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const [q, setQ] = useState(search.q ?? "");
  const [brandOpen, setBrandOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const shortcut = kidsShortcut(search);
  const selection = useMemo(() => kidsSelection([...(search.subs ?? []), ...(shortcut?.group ? [`femije::${shortcut.group}`] : [])]), [search.subs, shortcut?.group]);
  const update = useCallback((patch: Partial<typeof search>, replace = true) => {
    navigate({ to: ".", replace, resetScroll: false, search: prev => ({ ...prev, ...patch, cats: [KIDS_NODE.key], g: undefined, category: undefined, tab: undefined, section: undefined }) });
  }, [navigate]);
  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => {
    if (q === (search.q ?? "")) return;
    const timer = setTimeout(() => update({ q: q.trim() || undefined }), 250);
    return () => clearTimeout(timer);
  }, [q, search.q, update]);

  const values: ExploreFilterValues = {
    brands: search.brands ?? [], sizes: search.sizes ?? (search.size ? [search.size] : []), colors: search.colors ?? [],
    condition: search.condition, city: search.city, priceMin: search.priceMin, priceMax: search.priceMax, sort: search.sort ?? "newest",
  };
  const makeInput = useCallback((draft: ExploreFilterValues, selected: CategorySelection) => kidsFilterInput({ ...draft, q: search.q }, selected, null), [search.q]);
  const input = makeInput(values, selection);
  const groups = sizeGroupsFor("Fëmijë", shortcut, kidsProductTypes(selection));
  const inventoryScope = kidsFilterInput({}, selection, shortcut);
  const brandQuery = useQuery({
    queryKey: ["kids-brand-index", inventoryScope], staleTime: 30_000, refetchOnMount: "always",
    queryFn: async () => {
      const rows: BrandRow[] = [];
      // Read all scoped brand spellings, not a global capped index dominated by adult inventory.
      for (let offset = 0; ; ) {
        const query = applyListingFilters(applyListingAvailability(supabase.from("marketplace_listings").select("id,brand,gender,category")), inventoryScope);
        const { data, error } = await query.order("id").range(offset, offset + 499);
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
        offset += data.length;
      }
      return buildBrandIndex(rows);
    },
  });
  const brands = brandQuery.data ?? [];
  const fullInput = { ...input, brandIndex: brands };
  const results = useQuery({
    queryKey: ["search-results", { ...fullInput, kids: true, sort: values.sort }],
    enabled: values.brands.length === 0 || brandQuery.isSuccess, staleTime: 30_000, refetchOnMount: "always",
    queryFn: async () => {
      let query = applyListingFilters(applyListingAvailability(supabase.from("marketplace_listings").select("*")), fullInput);
      if (values.sort === "price_asc" || values.sort === "price_desc") query = query.order("price", { ascending: values.sort === "price_asc" });
      const { data, error } = await query.order("created_at", { ascending: false }).order("id").limit(60);
      if (error) throw error;
      return hydrateListings((data ?? []) as ListingRow[], { thumbnail: true, mode: "cover" });
    },
  });
  const clear = () => update({ brands: undefined, sizes: undefined, size: undefined, colors: undefined, condition: undefined, city: undefined, gender: undefined, priceMin: undefined, priceMax: undefined, sort: undefined });
  const patchCommon = (patch: Partial<ExploreFilterValues>) => update(patch);
  const chips: FilterChip[] = [
    ...buildCommonChips(t, values.brands, { condition: values.condition, city: values.city, priceMin: values.priceMin, priceMax: values.priceMax }, patchCommon),
    ...(input.sizes ?? []).map(size => ({ id: `size:${size}`, label: size, removeLabel: t("search.remove_size", { v: size }), onRemove: () => update({ sizes: input.sizes?.filter(value => value !== size), size: undefined }) })),
    ...values.colors.map(color => ({ id: `color:${color}`, label: tCategory(color, t), removeLabel: t("search.remove_filter", { v: color }), onRemove: () => update({ colors: values.colors.filter(value => value !== color) }) })),
  ];
  const moreCount = values.colors.length + [values.condition, values.city, values.priceMin || values.priceMax].filter(Boolean).length + (values.sort !== "newest" ? 1 : 0);
  const applyFilters = ({ values: draft, selection: selected }: { values: ExploreFilterValues; selection: CategorySelection }) => {
    const scoped = kidsSelection([...selected.subcategories]);
    const nextShortcut = kidsShortcut({ subs: [...scoped.subcategories] });
    const safe = kidsFilterInput(draft, scoped, nextShortcut);
    update({ ...draft, sizes: safe.sizes, size: undefined, subs: [...scoped.subcategories], sc: nextShortcut?.id });
  };
  const filterButton = (label: string, count: number, onClick: () => void, size = false) => (
    <button type="button" onClick={onClick} data-active={count > 0} disabled={size && groups.length === 0}>
      {label === t("search.filters_title") && <SlidersHorizontal size={17} aria-hidden="true" />}
      <span>{count ? t("search.count_label", { label, n: count }) : label}</span>
      {label !== t("search.filters_title") && <ChevronDown size={16} aria-hidden="true" />}
    </button>
  );
  return <MobileShell><div className="kids-category">
    <header className="kids-category-header">
      <button className="kids-category-back" type="button" aria-label={t("common.back")} onClick={goBack}><span><ChevronLeft size={21} strokeWidth={1.8} aria-hidden="true" /></span></button>
      <h1>{t("categories.femije")}</h1><div aria-hidden="true" />
    </header>
    <div className="kids-category-search">
      <Search size={20} className="shrink-0" aria-hidden="true" />
      <input value={q} onChange={event => setQ(event.target.value)} aria-label={t("search.kids_placeholder")} placeholder={t("search.kids_placeholder")} inputMode="search" enterKeyHint="search" autoComplete="off" onKeyDown={event => { if (event.key === "Enter") { update({ q: q.trim() || undefined }); event.currentTarget.blur(); } }} />
      {q && <button type="button" aria-label={t("search.clear_search")} onClick={() => setQ("")}><X size={20} /></button>}
    </div>
    <nav className="kids-category-tiles" aria-label={t("search.categories_aria")}>
      {KIDS_SHORTCUTS.map((id, index) => <button key={id} type="button" aria-pressed={shortcut?.id === id} onClick={() => update({ sc: id, subs: [], size: undefined, sizes: undefined })}>
        <img src={SHORTCUT_IMAGES["Fëmijë"][id]} alt="" width={240} height={240} fetchPriority={index === 0 ? "high" : "auto"} decoding="async" /><span>{t(SHORTCUTS[id].labelKey)}</span>
      </button>)}
    </nav>
    {shortcut && <SubcategoryTabs options={(KIDS_NODE.groups.find(group => group.label === shortcut.group)?.children ?? []).map(label => ({ key: `femije::${label}`, label }))} active={kidsProductTypes(selection).length === 1 ? `femije::${kidsProductTypes(selection)[0]}` : ""} onSelect={key => update({ subs: key ? [key] : [], size: undefined, sizes: undefined })} />}
    <div className="kids-category-filters">
      {filterButton(t("search.filter_brand"), values.brands.length, () => setBrandOpen(true))}
      {filterButton(t("search.filter_size"), input.sizes?.length ?? 0, () => setSizeOpen(true), true)}
      {filterButton(t("search.filters_title"), moreCount, () => setFiltersOpen(true))}
    </div>
    <ActiveFilterChips chips={chips} onClearAll={clear} className="mt-3 px-[14px]" />
    <h2 className="kids-category-arrivals">{t("search.new_arrivals")}</h2>
    {results.isError || brandQuery.isError ? <div role="alert" className="kids-category-empty">{t("search.kids_load_error")}<button type="button" className="block mx-auto mt-3 text-primary" onClick={() => { void results.refetch(); void brandQuery.refetch(); }}>{t("search.kids_retry")}</button></div>
      : results.isPending || q.trim() !== (search.q ?? "") ? <DelayedLoading key={JSON.stringify([q.trim(), input])}><div className="kids-category-grid" role="status"><span className="sr-only">{t("search.searching_sr")}</span>{[0,1,2,3].map(index => <div key={index} className="aspect-[4/5] rounded-2xl bg-muted animate-pulse" />)}</div></DelayedLoading>
      : results.data.length === 0 ? <div role="status" className="kids-category-empty">{t("search.empty_tab")}</div>
      : <section aria-label={t("search.new_arrivals")} className="kids-category-grid">{results.data.map((listing, index) => <ListingCard key={listing.id} listing={listing} eager={index < 4} />)}</section>}
    <BrandPickerSheet open={brandOpen} onOpenChange={setBrandOpen} brands={brands} value={values.brands} onApply={next => update({ brands: next })} countKey={fullInput} countResults={next => countListings({ ...fullInput, brands: next })} />
    <SizeFilterSheet open={sizeOpen} onOpenChange={setSizeOpen} groups={groups.map(group => ({ ...group, label: t(group.id === "shoes" ? "search.cat_kepuce" : "search.cat_veshje") }))} value={input.sizes ?? []} onApply={next => update({ sizes: next, size: undefined })} countKey={fullInput} countResults={next => countListings({ ...fullInput, sizes: next })} />
    <ExploreFiltersSheet open={filtersOpen} onOpenChange={setFiltersOpen} values={{ ...values, sizes: input.sizes ?? [] }} selection={selection} baseSelection={selection} browsingSummary={t("categories.femije")} genderTab="Fëmijë" shortcut={shortcut} brandIndex={brands} makeFilterInput={makeInput} countResults={(draft: ListingFilterInput) => countListings({ ...draft, brandIndex: brands })} onApply={applyFilters} childrenScope />
  </div></MobileShell>;
}

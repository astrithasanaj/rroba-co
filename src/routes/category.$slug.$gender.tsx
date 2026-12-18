import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  SlidersHorizontal,
  PackageSearch,
  LayoutGrid,
} from "lucide-react";
import { MobileShell } from "@/components/marketplace/MobileShell";

import { supabase } from "@/integrations/supabase/client";
import { getCategory } from "@/lib/categories";
import {
  hydrateListings,
  type ListingRow,
  type ListingView,
  CITIES,
  CONDITIONS,
} from "@/lib/listings";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SwipeBackWrapper } from "@/components/SwipeBackWrapper";
import { CategoryPickerSheet } from "@/components/marketplace/CategoryPickerSheet";
import { emptySelection, type CategorySelection } from "@/lib/category-taxonomy";
import { BrandPickerSheet } from "@/components/marketplace/BrandPickerSheet";
import { ActiveFilterChips, buildCommonChips } from "@/components/marketplace/ActiveFilterChips";
import {
  applyListingFilters,
  brandIndexQueryOptions,
  brandKey,
  countListings,
  searchString,
  searchStringList,
  type BrandEntry,
  type ListingFilterInput,
} from "@/lib/listing-search";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";

const BG = "var(--brand-surface)";
const CARD = "var(--brand-surface)";
const INK = "var(--brand-ink)";
const MUTED = "var(--brand-ink-secondary)";

// Filters live in the URL so they survive opening a listing and going back.
type SearchParams = {
  subcategories?: string;
  brands?: string[];
  size?: string;
  condition?: string;
  city?: string;
  priceMin?: string;
  priceMax?: string;
};

export const Route = createFileRoute("/category/$slug/$gender")({
  component: () => (
    <SwipeBackWrapper>
      <CategoryResultsPage />
    </SwipeBackWrapper>
  ),
  validateSearch: (search: Record<string, unknown>): SearchParams => ({
    subcategories: typeof search.subcategories === "string" ? search.subcategories : undefined,
    brands: searchStringList(search.brands),
    size: searchString(search.size),
    condition: searchString(search.condition),
    city: searchString(search.city),
    priceMin: searchString(search.priceMin),
    priceMax: searchString(search.priceMax),
  }),
});

type Filters = {
  size?: string;
  condition?: string;
  city?: string;
  priceMin?: string;
  priceMax?: string;
};

const NO_BRANDS: BrandEntry[] = [];

function CategoryResultsPage() {
  const { slug, gender } = useParams({ from: "/category/$slug/$gender" });
  const search = Route.useSearch();
  const { t } = useTranslation();
  const subcategoryList = useMemo(
    () => (search.subcategories ? search.subcategories.split(",").filter(Boolean) : []),
    [search.subcategories],
  );
  const navigate = useNavigate();
  const def = getCategory(slug);
  const [showFilters, setShowFilters] = useState(false);
  const [showBrandPicker, setShowBrandPicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

  const brandsId = (search.brands ?? []).join("\u0001");
  const brands = useMemo(() => (brandsId ? brandsId.split("\u0001") : []), [brandsId]);
  const filters: Filters = useMemo(
    () => ({
      size: search.size,
      condition: search.condition,
      city: search.city,
      priceMin: search.priceMin,
      priceMax: search.priceMax,
    }),
    [search.size, search.condition, search.city, search.priceMin, search.priceMax],
  );
  const patchFilters = useCallback(
    (next: Filters & { brands?: string[] }) => {
      navigate({
        to: "/category/$slug/$gender",
        params: { slug, gender },
        search: (prev) => {
          const out: Record<string, unknown> = {};
          for (const [key, value] of Object.entries({ ...prev, ...next })) {
            if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0))
              continue;
            out[key] = value;
          }
          return out as SearchParams;
        },
        replace: true,
      });
    },
    [navigate, slug, gender],
  );
  const clearFilters = () =>
    patchFilters({ brands: [], size: "", condition: "", city: "", priceMin: "", priceMax: "" });

  const genderOption = useMemo(
    () => def?.genderOptions?.find((g) => g.slug === gender),
    [def, gender],
  );

  const title = useMemo(() => {
    if (!def) return "";
    const base = tCategory(def.label, t);
    return genderOption ? `${base} · ${tCategory(genderOption.label, t)}` : base;
  }, [def, genderOption, t]);

  const brandIndexQuery = useQuery(brandIndexQueryOptions);
  const brandIndex = brandIndexQuery.data ?? NO_BRANDS;
  const filterInput = useMemo<ListingFilterInput>(
    () => ({
      brands,
      categories: def?.categories ?? [],
      subcategories: subcategoryList,
      gender: genderOption?.dbValue,
      ...filters,
    }),
    [brands, def, subcategoryList, genderOption, filters],
  );
  const brandVariants = useMemo(
    () => brands.map((b) => brandIndex.find((e) => e.key === brandKey(b))?.variants ?? []),
    [brands, brandIndex],
  );

  const resultsQuery = useQuery({
    queryKey: ["category-results", slug, { ...filterInput, brandVariants }] as const,
    enabled: !!def && (brands.length === 0 || !brandIndexQuery.isPending),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      let query = supabase.from("listings").select("*").eq("status", "active");
      query = applyListingFilters(query, { ...filterInput, brandIndex });
      query = query.order("created_at", { ascending: false });
      const { data } = await query.limit(120);
      return hydrateListings((data ?? []) as ListingRow[], {
        thumbnail: true,
        mode: "cover",
      });
    },
  });
  const results: ListingView[] = resultsQuery.data ?? [];
  // Spinner only while there is nothing to show; cached results stay visible on return.
  const loading = resultsQuery.data === undefined || (results.length === 0 && resultsQuery.isFetching);

  if (!def) {
    return (
      <MobileShell>
        <div
          style={{ backgroundColor: BG, minHeight: "100vh", color: INK }}
          className="p-10 text-center"
        >
          {t("category.not_found")}
        </div>
      </MobileShell>
    );
  }

  const backTo = () => window.history.back();

  const activeCount =
    Object.values(filters).filter((v) => v && v.length > 0).length + brands.length;
  const chips = buildCommonChips(t, brands, filters, patchFilters);

  return (
    <MobileShell>
      <div style={{ backgroundColor: BG, minHeight: "100vh" }} className="pb-32">
        <header className="relative flex items-center justify-center px-5 pt-6 pb-3">
          <button
            type="button"
            onClick={backTo}
            aria-label={t("common.back")}
            className="absolute left-5 top-6 grid place-items-center rounded-full transition-transform duration-150 active:scale-[0.97]"
            style={{
              width: 44,
              height: 44,
              backgroundColor: "rgba(255,255,255,0.7)",
              border: "1px solid color-mix(in srgb, var(--brand-border) 80%, transparent)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
            }}
          >
            <ChevronLeft size={22} color="var(--brand-ink)" strokeWidth={2} />
          </button>
          <h1
            className="px-12 text-center text-[15px] font-bold leading-tight"
            style={{ color: INK }}
          >
            {title}
          </h1>
        </header>

        <div className="px-5 flex items-center justify-between gap-2">
          <p className="text-xs" style={{ color: MUTED }}>
            {loading
              ? t("category.loading")
              : results.length === 1
                ? t("category.items_one", { n: 1 })
                : t("category.items_count", { n: results.length })}
          </p>
          <button
            type="button"
            onClick={() => setShowCategoryPicker(true)}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: CARD, color: INK }}
          >
            <LayoutGrid aria-hidden="true" className="h-3.5 w-3.5" />
            {t("home.categories")}
          </button>
        </div>

        <ActiveFilterChips chips={chips} onClearAll={clearFilters} className="mt-3 px-5" />

        <section className="mt-4 px-5" aria-busy={loading}>
          {loading ? (
            <div role="status" aria-live="polite" className="grid place-items-center py-16">
              <Loader2
                aria-hidden="true"
                className="h-6 w-6 animate-spin"
                style={{ color: MUTED }}
              />
              <span className="sr-only">{t("category.loading")}</span>
            </div>
          ) : results.length === 0 ? (
            <div
              role="status"
              className="flex flex-col items-center gap-3 rounded-2xl p-10 text-center text-sm"
              style={{ backgroundColor: CARD, color: MUTED }}
            >
              <PackageSearch aria-hidden="true" className="h-10 w-10" strokeWidth={1.4} />
              {chips.length > 0 ? (
                <>
                  <span className="text-[16px] font-semibold" style={{ color: INK }}>
                    {t("search.no_results_title")}
                  </span>
                  <span>{t("search.no_results_hint")}</span>
                  <span className="mt-2 flex flex-wrap justify-center gap-2">
                    {chips.slice(0, 3).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={chip.onRemove}
                        className="min-h-11 rounded-full px-4 text-[14px] font-semibold"
                        style={{ border: "1px solid var(--brand-border)", color: INK }}
                      >
                        {chip.removeLabel}
                      </button>
                    ))}
                  </span>
                </>
              ) : (
                t("category.no_results")
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {results.map((r, i) => (
                <ResultCard key={r.id} listing={r} eager={i < 4} />
              ))}
            </div>
          )}
        </section>

        <button
          type="button"
          onClick={() => setShowFilters(true)}
          className="fixed bottom-28 left-1/2 z-40 flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-full px-5 py-3 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2"
          style={{ backgroundColor: INK, color: "var(--brand-surface)" }}
        >
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
          <span className="text-sm font-semibold">{t("common.filter")}</span>
          {activeCount > 0 && (
            <span
              className="ml-1 grid h-5 w-5 place-items-center rounded-full bg-white text-[10px] font-bold"
              style={{ color: INK }}
            >
              {activeCount}
            </span>
          )}
        </button>
      </div>

      <FiltersSheet
        open={showFilters}
        onOpenChange={setShowFilters}
        filters={filters}
        brands={brands}
        onPatch={patchFilters}
        onClear={clearFilters}
        onOpenBrands={() => setShowBrandPicker(true)}
      />

      <BrandPickerSheet
        open={showBrandPicker}
        onOpenChange={setShowBrandPicker}
        brands={brandIndex}
        value={brands}
        onApply={(next) => patchFilters({ brands: next })}
        countKey={filterInput}
        countResults={(draft) => countListings({ ...filterInput, brands: draft, brandIndex })}
      />

      <CategoryPickerSheet
        open={showCategoryPicker}
        onOpenChange={setShowCategoryPicker}
        value={emptySelection()}
        onApply={(sel: CategorySelection) => {
          navigate({
            to: "/search",
            search: { cats: [...sel.categories], subs: [...sel.subcategories] },
          });
        }}
      />
    </MobileShell>
  );
}

function ResultCard({ listing, eager = false }: { listing: ListingView; eager?: boolean }) {
  const { t } = useTranslation();
  const isNew = useMemo(() => {
    const created = new Date(listing.created_at).getTime();
    return Date.now() - created < 7 * 24 * 60 * 60 * 1000;
  }, [listing.created_at]);

  return (
    <Link to="/product/$id" params={{ id: listing.id }} className="group block">
      <div
        className="relative aspect-[4/5] overflow-hidden rounded-2xl"
        style={{ backgroundColor: CARD }}
      >
        {listing.coverUrl && (
          <img
            src={listing.coverUrl}
            alt={listing.title}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}
        {isNew && (
          <span
            className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: INK, color: "var(--brand-surface)" }}
          >
            {t("category.new_badge")}
          </span>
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
          {(listing.brand || "—") + " · " + (listing.size || "—")}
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
          <Chips
            label={t("search.filter_condition")}
            value={filters.condition}
            onChange={(v) => onPatch({ condition: v })}
            options={[...CONDITIONS]}
          />
          <Chips
            label={t("search.filter_city")}
            value={filters.city}
            onChange={(v) => onPatch({ city: v })}
            options={[...CITIES]}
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
          <div>
            <Label style={{ color: INK }}>{t("search.filter_brand")}</Label>
            <button
              type="button"
              onClick={onOpenBrands}
              className="mt-2 flex min-h-12 w-full items-center gap-3 rounded-[14px] px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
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
              {t("common.apply")}
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Chips({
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
  return (
    <div>
      <Label style={{ color: INK }}>{label}</Label>
      <div className="mt-2 flex flex-wrap gap-2">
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

import { createPortal } from "react-dom";
import { kidsProductTypes, kidsShortcut } from "@/lib/kids-browsing";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  Euro,
  LayoutGrid,
  MapPin,
  Palette,
  Ruler,
  SlidersHorizontal,
  Star,
  Tag,
  X,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";
import { CONDITIONS } from "@/lib/listings";
import { useCities } from "@/hooks/useCities";
import { COLOR_OPTIONS } from "@/components/marketplace/ColorPickerSheet";
import { CategoryPickerSheet } from "@/components/marketplace/CategoryPickerSheet";
import { BrandPickerSheet } from "@/components/marketplace/BrandPickerSheet";
import { SizeFilterSheet, type SizeFilterGroup } from "@/components/marketplace/SizeFilterSheet";
import { useSheetBack } from "@/components/marketplace/useSheetBack";
import {
  cloneSelection,
  emptySelection,
  selectedSubcategoryLabels,
  selectionChips,
  type CategorySelection,
} from "@/lib/category-taxonomy";
import { sizeGroupsFor, type Shortcut } from "@/lib/explore-shortcuts";
import type { BrandEntry, GenderTab, ListingFilterInput } from "@/lib/listing-search";

const INK = "var(--brand-ink)";
const MUTED = "var(--brand-ink-secondary)";
const BORDER = "var(--brand-border)";
const PLUM = "var(--brand-rose)";
const SURFACE = "var(--brand-surface)";
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2";
const RAINBOW =
  "conic-gradient(from 0deg, #b33830, #c39338, #ffe93b, #4ade80, #22d3ee, #6366f1, #d946ef, #b33830)";

export type ExploreSort = "newest" | "price_asc" | "price_desc";

export type ExploreFilterValues = {
  brands: string[];
  sizes: string[];
  colors: string[];
  condition?: string;
  city?: string;
  gender?: string;
  priceMin?: string;
  priceMax?: string;
  sort?: ExploreSort;
};

type ApplyValue = { values: ExploreFilterValues; selection: CategorySelection };

type Props = {
  childrenScope?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  values: ExploreFilterValues;
  selection: CategorySelection;
  /** Browsing context that Pastro must keep (the selected main category, if any). */
  baseSelection?: CategorySelection;
  browsingSummary?: string;
  equipmentScope?: boolean;
  genderTab: GenderTab | null;
  shortcut: Shortcut | null;
  brandIndex: BrandEntry[];
  makeFilterInput: (values: ExploreFilterValues, selection: CategorySelection) => ListingFilterInput;
  countResults: (input: ListingFilterInput) => Promise<number>;
  onApply: (next: ApplyValue) => void;
};

export function ExploreFiltersSheet({
  open,
  childrenScope = false,
  onOpenChange,
  values,
  selection,
  baseSelection,
  browsingSummary,
  equipmentScope = false,
  genderTab,
  shortcut,
  brandIndex,
  makeFilterInput,
  countResults,
  onApply,
}: Props) {
  const { t } = useTranslation();
  const { close, handleOpenChange } = useSheetBack(open, onOpenChange);
  const { cities } = useCities();
  const [draft, setDraft] = useState<ExploreFilterValues>(values);
  const [draftSelection, setDraftSelection] = useState<CategorySelection>(() => cloneSelection(selection));
  const [section, setSection] = useState<"sort" | "price" | "city" | "color" | "condition" | null>(null);
  const [showBrands, setShowBrands] = useState(false);
  const [showSizes, setShowSizes] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const categoryNavigation = useSheetBack(showCategories, setShowCategories);

  useEffect(() => {
    if (!open) return;
    setDraft({ ...values, brands: [...values.brands], sizes: [...values.sizes], colors: [...values.colors] });
    setDraftSelection(cloneSelection(selection));
    setSection(null);
    // The applied values are intentionally read only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const patch = (next: Partial<ExploreFilterValues>) => setDraft((prev) => ({ ...prev, ...next }));
  const invalidPrice =
    !!draft.priceMin && !!draft.priceMax && Number(draft.priceMin) > Number(draft.priceMax);
  const draftInput = useMemo(
    () => makeFilterInput(draft, draftSelection),
    [draft, draftSelection, makeFilterInput],
  );
  const countQuery = useQuery({
    queryKey: ["explore-filter-count", draftInput] as const,
    queryFn: () => countResults(draftInput),
    enabled: open && !invalidPrice,
    staleTime: 30_000,
  });
  const count = countQuery.isFetching || countQuery.isError ? undefined : countQuery.data;
  const confirmLabel = invalidPrice
    ? t("search.show_results")
    : count === undefined
      ? t("search.show_results")
      : count === 1
        ? t("search.show_results_one", { n: count })
        : t("search.show_results_many", { n: count });

  const sizeGroups: SizeFilterGroup[] = useMemo(
    () =>
      (equipmentScope ? [] : sizeGroupsFor(genderTab, childrenScope ? kidsShortcut({ subs: [...draftSelection.subcategories] }) ?? shortcut : shortcut, childrenScope ? kidsProductTypes(draftSelection) : selectedSubcategoryLabels(draftSelection))).map((group) => ({
        id: group.id,
        label: t(group.id === "shoes" ? "search.cat_kepuce" : "search.cat_veshje"),
        options: group.options,
      })),
    [genderTab, shortcut, draftSelection, childrenScope, equipmentScope, t],
  );

  const clearDraft = () => {
    setDraft({ brands: [], sizes: [], colors: [], sort: "newest" });
    setDraftSelection(cloneSelection(baseSelection ?? emptySelection()));
    setSection(null);
  };
  const apply = () => {
    if (invalidPrice) return;
    close(() => onApply({ values: draft, selection: draftSelection }));
  };

  const chips = selectionChips(draftSelection);
  const categorySummary = chips.length
    ? chips.map((chip) => tCategory(chip.label, t)).join(", ")
    : browsingSummary || t("search.filter_any");
  const priceSummary = draft.priceMin && draft.priceMax
    ? t("search.price_range", { a: draft.priceMin, b: draft.priceMax })
    : draft.priceMax
      ? t("search.price_up_to", { n: draft.priceMax })
      : draft.priceMin
        ? t("search.price_from", { n: draft.priceMin })
        : t("search.filter_any");
  const sort = draft.sort ?? "newest";
  const sortSummary = t(`search.sort_${sort}`);
  const colorSummary = draft.colors.length
    ? draft.colors.map((color) => tCategory(color, t)).join(", ")
    : t("search.filter_any");
  const conditionSummary = draft.condition ? tCategory(draft.condition, t) : t("search.filter_any");
  const toggleColor = (name: string) =>
    patch({
      colors: draft.colors.includes(name)
        ? draft.colors.filter((color) => color !== name)
        : [...draft.colors, name],
    });

  return (
    <>
      <Sheet open={open && !(childrenScope && showCategories)} onOpenChange={handleOpenChange}>
        <SheetContent
          side="bottom"
          hideClose
          aria-describedby={undefined}
          className="border-0 p-0"
          overlayClassName="bg-black/35"
          overlayStyle={{ zIndex: 100000 }}
          style={{
            top: "auto",
            height: "min(90dvh, 780px)",
            zIndex: 100000,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: SURFACE,
          }}
        >
          <div className="absolute inset-0 flex flex-col">
            <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[color:var(--brand-border-strong)]" />
            <div className="grid shrink-0 grid-cols-[80px_1fr_80px] items-center px-4 pb-2 pt-1">
              <button
                type="button"
                onClick={clearDraft}
                className={`min-h-11 justify-self-start rounded-full px-2 text-[15px] font-semibold ${FOCUS}`}
                style={{ color: PLUM }}
              >
                {t("search.clear")}
              </button>
              <SheetTitle className="text-center text-[20px] font-semibold" style={{ color: INK }}>
                {t("search.filters_title")}
              </SheetTitle>
              <button
                type="button"
                onClick={() => close()}
                aria-label={t("common.close")}
                className={`grid h-10 w-10 shrink-0 place-items-center justify-self-end rounded-full ${FOCUS}`}
                style={{ backgroundColor: "var(--brand-rose-soft)", color: INK }}
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
              <FilterRow
                icon={<ArrowUpDown />}
                label={t("search.sort_by")}
                summary={sortSummary}
                onClick={() => setSection((value) => (value === "sort" ? null : "sort"))}
              />
              {section === "sort" && (
                <div className="flex flex-col gap-1 pb-4">
                  {(["newest", "price_asc", "price_desc"] as ExploreSort[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={sort === option}
                      onClick={() => patch({ sort: option })}
                      className={`flex min-h-11 items-center justify-between rounded-[10px] px-3 text-left text-[15px] ${FOCUS}`}
                      style={{
                        color: sort === option ? PLUM : INK,
                        backgroundColor: sort === option ? "color-mix(in srgb, var(--brand-rose) 8%, var(--brand-surface))" : "transparent",
                        fontWeight: sort === option ? 600 : 400,
                      }}
                    >
                      {t(`search.sort_${option}`)}
                      {sort === option && <Check aria-hidden="true" className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              )}

              <FilterRow
                icon={<LayoutGrid />}
                label={t("search.filter_category")}
                summary={categorySummary}
                onClick={() => setShowCategories(true)}
              />
              <FilterRow
                icon={<Tag />}
                label={t("search.filter_brand")}
                summary={draft.brands.length ? draft.brands.join(", ") : t("search.filter_any")}
                onClick={() => setShowBrands(true)}
              />
              {sizeGroups.length > 0 && (
                <FilterRow
                  icon={<Ruler />}
                  label={t("search.filter_size")}
                  summary={draft.sizes.length ? draft.sizes.join(", ") : t("search.filter_any")}
                  onClick={() => setShowSizes(true)}
                />
              )}

              <FilterRow
                icon={<Euro />}
                label={t("search.filter_price")}
                summary={priceSummary}
                onClick={() => setSection((value) => (value === "price" ? null : "price"))}
              />
              {section === "price" && (
                <div className="pb-4">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                    <PriceField
                      id="explore-price-min"
                      label={t("search.filter_price_from")}
                      value={draft.priceMin ?? ""}
                      onChange={(value) => patch({ priceMin: value })}
                    />
                    <span className="pb-4 text-[16px]" style={{ color: MUTED }}>–</span>
                    <PriceField
                      id="explore-price-max"
                      label={t("search.filter_price_to")}
                      value={draft.priceMax ?? ""}
                      onChange={(value) => patch({ priceMax: value })}
                    />
                  </div>
                  {invalidPrice && (
                    <p role="alert" className="mt-2 text-[13px]" style={{ color: "var(--destructive)" }}>
                      {t("search.price_invalid")}
                    </p>
                  )}
                </div>
              )}

              <FilterRow
                icon={<MapPin />}
                label={t("search.filter_city")}
                summary={draft.city || t("search.filter_any")}
                onClick={() => setSection((value) => (value === "city" ? null : "city"))}
              />
              {section === "city" && (
                <OptionChips
                  label={t("search.filter_city")}
                  options={cities.map((city) => city.name)}
                  value={draft.city}
                  onChange={(city) => patch({ city: draft.city === city ? undefined : city })}
                />
              )}

              <FilterRow
                icon={<Palette />}
                label={t("search.filter_color")}
                summary={colorSummary}
                onClick={() => setSection((value) => (value === "color" ? null : "color"))}
              />
              {section === "color" && (
                <div role="group" aria-label={t("search.filter_color")} className="grid grid-cols-4 gap-x-3 gap-y-4 pb-5 pt-1">
                  {COLOR_OPTIONS.map((option) => {
                    const active = draft.colors.includes(option.name);
                    return (
                      <button
                        key={option.name}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleColor(option.name)}
                        className={`flex min-w-0 flex-col items-center gap-1.5 ${FOCUS}`}
                      >
                        <span
                          className="grid h-11 w-11 place-items-center rounded-full"
                          style={{
                            background: option.inner === "rainbow" ? RAINBOW : option.inner,
                            boxShadow: `${active ? `0 0 0 2px ${PLUM}` : `0 0 0 1px ${BORDER}`}${option.innerRing ? `, inset 0 0 0 1px ${option.innerRing}` : ""}`,
                          }}
                        >
                          {active && <Check aria-hidden="true" className="h-5 w-5 text-white" strokeWidth={3} />}
                        </span>
                        <span className="max-w-full text-center text-[12px] leading-tight" style={{ color: active ? PLUM : INK }}>
                          {tCategory(option.name, t)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <FilterRow
                icon={<Star />}
                label={t("search.filter_condition")}
                summary={conditionSummary}
                onClick={() => setSection((value) => (value === "condition" ? null : "condition"))}
              />
              {section === "condition" && (
                <OptionChips
                  label={t("search.filter_condition")}
                  options={[...CONDITIONS]}
                  value={draft.condition}
                  translate
                  onChange={(condition) => patch({ condition: draft.condition === condition ? undefined : condition })}
                />
              )}
              <div className="h-4" />
            </div>

            <div
              className="shrink-0 px-5 pt-3"
              style={{ borderTop: `1px solid ${BORDER}`, backgroundColor: SURFACE, paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}
            >
              <button
                type="button"
                onClick={apply}
                disabled={invalidPrice}
                className={`h-[52px] w-full rounded-[14px] text-[16px] font-semibold text-white disabled:opacity-50 ${FOCUS}`}
                style={{ backgroundColor: PLUM }}
              >
                {confirmLabel}
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <BrandPickerSheet
        open={showBrands}
        onOpenChange={setShowBrands}
        brands={brandIndex}
        value={draft.brands}
        onApply={(brands) => patch({ brands })}
        countKey={draftInput}
        countResults={(brands) => countResults({ ...draftInput, brands })}
      />
      {sizeGroups.length > 0 && (
        <SizeFilterSheet
          open={showSizes}
          onOpenChange={setShowSizes}
          groups={sizeGroups}
          value={draft.sizes}
          onApply={(sizes) => patch({ sizes })}
          countKey={draftInput}
          countResults={(sizes) => countResults({ ...draftInput, sizes })}
        />
      )}
      {childrenScope ? showCategories && createPortal(
        <CategoryPickerSheet open={showCategories} onOpenChange={categoryNavigation.handleOpenChange} value={draftSelection} onApply={setDraftSelection} gender="Fëmijë" zIndex={100001} preserveGroupContext />,
        document.body,
      ) : <CategoryPickerSheet
        open={showCategories}
        onOpenChange={categoryNavigation.handleOpenChange}
        value={draftSelection}
        initialNodeKey={equipmentScope ? "outdoor" : undefined}
        onApply={setDraftSelection}
        gender={genderTab ?? "Femra"}
        zIndex={100001}
      />}
    </>
  );
}

function FilterRow({ icon, label, summary, onClick }: { icon: React.ReactNode; label: string; summary: string; onClick: () => void }) {
  return (
    <div style={{ borderBottom: `1px solid ${BORDER}` }}>
      <button type="button" onClick={onClick} className={`flex min-h-[58px] w-full items-center gap-3 text-left ${FOCUS}`}>
        <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center [&>svg]:h-5 [&>svg]:w-5 [&>svg]:stroke-[1.8]" style={{ color: PLUM }}>
          {icon}
        </span>
        <span className="shrink-0 text-[16px] font-medium" style={{ color: INK }}>{label}</span>
        <span className="min-w-0 flex-1 truncate text-right text-[14px]" style={{ color: summary === "Të gjitha" || summary === "All" ? MUTED : PLUM }}>
          {summary}
        </span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" style={{ color: INK }} />
      </button>
    </div>
  );
}

function PriceField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <Label htmlFor={id} className="sr-only">{label}</Label>
      <div className="flex h-12 items-center rounded-[12px] border px-3" style={{ borderColor: BORDER }}>
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          value={value}
          placeholder={label}
          aria-label={label}
          onChange={(event) => {
            const next = event.target.value;
            if (next === "" || Number(next) >= 0) onChange(next);
          }}
          className="no-spinner h-auto min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] shadow-none focus-visible:ring-0"
          style={{ color: INK }}
        />
        <span aria-hidden="true" className="ml-1 shrink-0 text-[15px]" style={{ color: INK }}>€</span>
      </div>
    </div>
  );
}

function OptionChips({ label, options, value, onChange, translate = false }: { label: string; options: string[]; value?: string; onChange: (value: string) => void; translate?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 pb-4 pt-1">
      {options.map((option) => {
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={`min-h-10 rounded-full px-3.5 text-[14px] ${FOCUS}`}
            style={{
              color: active ? "white" : INK,
              backgroundColor: active ? PLUM : SURFACE,
              border: `1px solid ${active ? PLUM : BORDER}`,
              fontWeight: active ? 600 : 400,
            }}
          >
            {translate ? tCategory(option, t) : option}
          </button>
        );
      })}
    </div>
  );
}

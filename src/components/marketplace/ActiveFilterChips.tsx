import { X } from "lucide-react";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";
import { brandKey } from "@/lib/listing-search";

export type FilterChip = {
  id: string;
  label: string;
  /** Wording for the "remove this filter" action, e.g. "Hiq madhësinë L". */
  removeLabel: string;
  onRemove: () => void;
  /** Opens the relevant selector when the label itself is tapped. */
  onEdit?: () => void;
  editLabel?: string;
};

export type CommonFilters = {
  size?: string;
  condition?: string;
  city?: string;
  gender?: string;
  priceMin?: string;
  priceMax?: string;
};

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** Chips for the filters /search and the category page share. */
export function buildCommonChips(
  t: Translate,
  brands: string[],
  filters: CommonFilters,
  patch: (next: CommonFilters & { brands?: string[] }) => void,
): FilterChip[] {
  const chips: FilterChip[] = [];
  const generic = (v: string) => t("search.remove_filter", { v });
  for (const brand of brands) {
    chips.push({
      id: `brand:${brandKey(brand)}`,
      label: brand,
      removeLabel: t("search.remove_brand", { v: brand }),
      onRemove: () => patch({ brands: brands.filter((b) => brandKey(b) !== brandKey(brand)) }),
    });
  }
  if (filters.size) {
    const v = filters.size.toUpperCase();
    chips.push({
      id: "size",
      label: v,
      removeLabel: t("search.remove_size", { v }),
      onRemove: () => patch({ size: "" }),
    });
  }
  if (filters.condition) {
    const v = tCategory(filters.condition, t);
    chips.push({ id: "condition", label: v, removeLabel: generic(v), onRemove: () => patch({ condition: "" }) });
  }
  if (filters.city) {
    const v = filters.city;
    chips.push({ id: "city", label: v, removeLabel: generic(v), onRemove: () => patch({ city: "" }) });
  }
  if (filters.gender) {
    const v = tCategory(filters.gender, t);
    chips.push({ id: "gender", label: v, removeLabel: generic(v), onRemove: () => patch({ gender: "" }) });
  }
  if (filters.priceMin || filters.priceMax) {
    const v =
      filters.priceMin && filters.priceMax
        ? t("search.price_range", { a: filters.priceMin, b: filters.priceMax })
        : filters.priceMax
          ? t("search.price_up_to", { n: filters.priceMax })
          : t("search.price_from", { n: filters.priceMin ?? "" });
    chips.push({
      id: "price",
      label: v,
      removeLabel: generic(v),
      onRemove: () => patch({ priceMin: "", priceMax: "" }),
    });
  }
  return chips;
}

export function ActiveFilterChips({
  chips,
  onClearAll,
  className = "",
  showClearAll = true,
}: {
  chips: FilterChip[];
  onClearAll: () => void;
  className?: string;
  showClearAll?: boolean;
}) {
  const { t } = useTranslation();
  if (chips.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={t("search.active_filters_aria")}
      className={`flex flex-wrap items-center gap-2 ${className}`}
    >
      {chips.map((chip) => (
        <div
          key={chip.id}
          className="inline-flex min-h-11 max-w-full items-center rounded-[12px]"
          style={{
            color: "var(--brand-rose)",
            backgroundColor: "color-mix(in srgb, var(--brand-rose) 8%, var(--brand-surface))",
            border: "1px solid color-mix(in srgb, var(--brand-rose) 45%, var(--brand-border))",
          }}
        >
          <button
            type="button"
            onClick={chip.onEdit ?? chip.onRemove}
            aria-label={chip.editLabel ?? chip.label}
            className="min-w-0 rounded-l-[11px] py-2 pl-3 pr-2 text-left text-[14px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
          >
            <span className="break-words">{chip.label}</span>
          </button>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={chip.removeLabel}
            className="grid h-10 w-9 shrink-0 place-items-center rounded-r-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      ))}
      {showClearAll && chips.length > 1 && (
        <button
          type="button"
          onClick={onClearAll}
          className="min-h-9 rounded-full px-2 text-[13px] font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)]"
          style={{ color: "var(--brand-ink-secondary)" }}
        >
          {t("search.clear_all")}
        </button>
      )}
    </div>
  );
}

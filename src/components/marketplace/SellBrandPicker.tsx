import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { supabase } from "@/integrations/supabase/client";
import { Check, ChevronLeft, Plus, Search, X } from "lucide-react";
import { useTranslation } from "@/i18n";
import {
  BRAND_MAX_LENGTH,
  canonicalBrand,
  cleanBrandName,
  isSameBrand,
  resolveBrandInput,
  relevantBrands,
  recentRelevantBrands,
  searchBrands,
  suggestedBrands,
  type CatalogBrand,
} from "@/lib/brand-catalog";

const ROW =
  "brand-row flex min-h-[50px] w-full items-center justify-between gap-3 border-b border-border px-4 text-left text-[15px] font-normal text-foreground";

function letterOf(brand: CatalogBrand): string {
  const first = brand.key.charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "#";
}

/**
 * Brand choice for selling (create + edit): curated catalog, instant local search,
 * custom brands and "no brand". Selecting calls onSelect once; "" means no brand.
 */
export function SellBrandPicker({
  value,
  category,
  subcategory,
  gender,
  onSelect,
  onBack,
}: {
  value: string;
  category?: string | null;
  subcategory?: string | null;
  gender?: string | null;
  onSelect: (brand: string) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const { user } = useCurrentUser();
  const frame = useRef<HTMLDivElement>(null);
  const [visibleHeight, setVisibleHeight] = useState<number>();
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const element = frame.current;
      if (!element) return;
      const top = element.getBoundingClientRect().top;
      setVisibleHeight(Math.max(0, Math.min(element.parentElement?.clientHeight ?? window.innerHeight, (viewport?.height ?? window.innerHeight) - Math.max(0, top))));
    };
    update();
    viewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const [query, setQuery] = useState("");
  const typed = cleanBrandName(query);
  const choice = useMemo(() => resolveBrandInput(typed), [typed]);
  const matches = useMemo(() => searchBrands(typed, category, subcategory, gender), [typed, category, subcategory, gender]);
  const suggestions = useMemo(() => suggestedBrands(category, subcategory, gender), [category, subcategory, gender]);
  const recent = useQuery({
    queryKey: ["selling-recent-brands", user?.id, category, subcategory, gender],
    enabled: !!user,
    gcTime: 0,
    staleTime: 0,
    queryFn: async () => {
      if (!user) return [];
      const rows: { brand: string; category: string; subcategory: string | null; gender: string }[] = [];
      for (let offset = 0; ; ) {
        let request = supabase.from("listings").select("brand,category,subcategory,gender").eq("user_id", user.id).neq("brand", "").order("updated_at", { ascending: false }).order("id").range(offset, offset + 99);
        if (category) request = request.eq("category", category);
        const { data, error } = await request;
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
        const names = recentRelevantBrands(rows, { category, subcategory, gender });
        if (names.length === 5) return names;
        offset += data.length;
      }
      return recentRelevantBrands(rows, { category, subcategory, gender });
    },
  });
  const sections = useMemo(() => {
    const map = new Map<string, CatalogBrand[]>();
    for (const brand of relevantBrands({ category, subcategory, gender })) {
      const letter = letterOf(brand);
      map.set(letter, [...(map.get(letter) ?? []), brand]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [category, subcategory, gender]);
  const current = cleanBrandName(value);
  const currentIsCustom = current !== "" && !canonicalBrand(current);
  const selected = (name: string) => isSameBrand(name, current);
  const check = <Check size={19} className="shrink-0 text-primary" aria-hidden="true" />;

  const brandRow = (brand: CatalogBrand) => (
    <button key={brand.key} type="button" aria-pressed={selected(brand.name)} onClick={() => onSelect(brand.name)} className={ROW}>
      <span className="min-w-0 truncate">{brand.name}</span>
      {selected(brand.name) && check}
    </button>
  );
  const noBrandRow = (
    <button type="button" aria-pressed={current === ""} onClick={() => onSelect("")} className={ROW}>
      <span>{t("brand_picker.none")}</span>
      {current === "" && check}
    </button>
  );

  return (
    <div ref={frame} className="flex h-full min-h-0 flex-col bg-background text-foreground" style={{ maxHeight: visibleHeight }} data-brand-picker>
      <div className="type-nav-header shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label={t("common.back")}
          className="grid size-11 place-items-center rounded-full border border-border/40 bg-background/70 backdrop-blur-xl transition-transform duration-150 active:scale-90"
        >
          <ChevronLeft size={24} strokeWidth={1.8} />
        </button>
        <h2 className="type-nav-title">{t("brand_picker.title")}</h2>
        <span />
      </div>

      <div className="mx-4 mb-2 mt-2.5 flex h-11 shrink-0 items-center gap-2 rounded-[24px] bg-muted pl-3.5 pr-1">
        <Search size={19} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          type="text"
          inputMode="text"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={t("brand_picker.search")}
          placeholder={t("brand_picker.search")}
          maxLength={BRAND_MAX_LENGTH}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
        />
        {query && (
          <button
            type="button"
            aria-label={t("brand_picker.clear")}
            onClick={() => setQuery("")}
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground"
          >
            <X size={17} />
          </button>
        )}
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)", WebkitOverflowScrolling: "touch" }}
      >
        {typed === "" ? (
          <>
            {noBrandRow}
            {currentIsCustom && (
              <button type="button" aria-pressed onClick={() => onSelect(current)} className={ROW}>
                <span className="min-w-0 truncate">{current}</span>
                {check}
              </button>
            )}
            {!!recent.data?.length && (
              <section aria-label={t("brand_picker.recent")}>
                <h3 className="m-0 px-4 pb-2 pt-5 text-[13px] font-semibold text-muted-foreground">{t("brand_picker.recent")}</h3>
                {recent.data.map((name) => <button key={name} type="button" aria-pressed={selected(name)} onClick={() => onSelect(name)} className={ROW}><span className="min-w-0 truncate">{name}</span>{selected(name) && check}</button>)}
              </section>
            )}
            <h3 className="m-0 px-4 pb-2 pt-5 text-[13px] font-semibold text-muted-foreground">{t("brand_picker.suggested")}</h3>
            <div className="flex flex-wrap gap-2 px-4 pb-2">
              {suggestions.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={selected(name)}
                  onClick={() => onSelect(name)}
                  className={`brand-chip h-9 rounded-full border px-3.5 ${
                    selected(name) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            <h3 className="m-0 px-4 pb-1 pt-5 text-[13px] font-semibold text-muted-foreground">{t("brand_picker.all")}</h3>
            {sections.map(([letter, brands]) => (
              <section key={letter} aria-label={letter}>
                <p className="m-0 bg-background px-4 pb-1 pt-4 text-xs font-semibold text-muted-foreground">{letter}</p>
                {brands.map(brandRow)}
              </section>
            ))}
          </>
        ) : (
          <>
            {choice.kind === "custom" && (
              <button type="button" data-add-brand onClick={() => onSelect(choice.name)} className={`${ROW} brand-add text-primary`}>
                <span className="flex min-w-0 items-center gap-2">
                  <Plus size={18} className="shrink-0" aria-hidden="true" />
                  <span className="min-w-0 truncate">{t("brand_picker.add", { brand: choice.name })}</span>
                </span>
              </button>
            )}
            {choice.kind === "none" && noBrandRow}
            {matches.map(brandRow)}
            {choice.kind === "invalid" && (
              <p role="status" className="m-0 px-4 py-4 text-sm text-muted-foreground">
                {t("brand_picker.invalid")}
              </p>
            )}
            {matches.length === 0 && choice.kind === "custom" && (
              <p role="status" className="m-0 px-4 py-4 text-sm text-muted-foreground">
                {t("brand_picker.empty")}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

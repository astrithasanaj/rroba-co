import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, Search as SearchIcon, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useTranslation } from "@/i18n";
import { brandKey, fold, toggleBrand, type BrandEntry } from "@/lib/listing-search";

const INK = "var(--brand-ink)";
const MUTED = "var(--brand-ink-secondary)";
const BORDER = "var(--brand-border)";
const PLUM = "var(--brand-rose)";
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2";

/** Height and offset of the part of the screen the keyboard leaves visible. */
function useVisibleArea(active: boolean) {
  const [area, setArea] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    if (!active) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setArea({ height: vv.height, top: vv.offsetTop });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return area;
}

export function BrandPickerSheet({
  open,
  onOpenChange,
  brands,
  value,
  onApply,
  countResults,
  countKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Brands that have available listings. */
  brands: BrandEntry[];
  /** Selected brand names. */
  value: string[];
  onApply: (next: string[]) => void;
  /** Exact number of listings for a draft selection, with the other filters kept. */
  countResults: (draft: string[]) => Promise<number>;
  /** Identifies the other filters, so counts are cached per filter set. */
  countKey: unknown;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string[]>(value);
  const [text, setText] = useState("");
  const area = useVisibleArea(open);
  const keyboardOpen = !!area && window.innerHeight - area.height > 120;

  // Start every opening from the applied selection; closing without confirming discards the draft.
  useEffect(() => {
    if (open) {
      setDraft(value);
      setText("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const draftKeys = useMemo(() => new Set(draft.map(brandKey)), [draft]);

  const rows = useMemo(() => {
    const known = new Set(brands.map((b) => b.key));
    // A selected brand stays listed even if its last listing just sold.
    const extra = draft
      .filter((name) => !known.has(brandKey(name)))
      .map((name) => ({ key: brandKey(name), name }));
    const all = [...brands.map((b) => ({ key: b.key, name: b.name })), ...extra];
    const needle = fold(text.trim());
    return all
      .filter((b) => !needle || fold(b.key).includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [brands, draft, text]);

  const sortedDraft = useMemo(() => [...draft.map(brandKey)].sort(), [draft]);
  const countQuery = useQuery({
    queryKey: ["brand-picker-count", countKey, sortedDraft] as const,
    queryFn: () => countResults(draft),
    enabled: open,
    staleTime: 30_000,
  });
  const count = countQuery.isFetching || countQuery.isError ? undefined : countQuery.data;
  const confirmLabel =
    count === undefined
      ? t("search.show_results")
      : count === 1
        ? t("search.show_results_one", { n: count })
        : t("search.show_results_many", { n: count });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        aria-describedby={undefined}
        className="border-0 p-0"
        style={{ backgroundColor: "var(--brand-surface)" }}
      >
        <div
          className="absolute inset-x-0 flex flex-col"
          style={{ top: area?.top ?? 0, height: area ? area.height : "100%" }}
        >
          <div
            className="flex shrink-0 items-center gap-3 px-5 pb-3"
            style={{ paddingTop: "max(env(safe-area-inset-top), 20px)" }}
          >
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label={t("common.back")}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform duration-150 active:scale-[0.97] ${FOCUS}`}
            >
              <ChevronLeft size={24} strokeWidth={1.8} aria-hidden="true" style={{ color: INK }} />
            </button>
            <SheetTitle className="min-w-0 flex-1 text-[22px] font-bold leading-tight" style={{ color: INK }}>
              {t("search.filter_brand")}
            </SheetTitle>
            {draft.length > 0 && (
              <button
                type="button"
                onClick={() => setDraft([])}
                className={`min-h-11 shrink-0 rounded-full px-3 text-[15px] font-semibold ${FOCUS}`}
                style={{ color: PLUM }}
              >
                {t("search.clear")}
              </button>
            )}
          </div>

          <div className="shrink-0 px-5 pb-3">
            <label
              className="flex h-12 items-center gap-3 rounded-[14px] px-4"
              style={{ border: `1px solid ${BORDER}`, backgroundColor: "var(--brand-surface)" }}
            >
              <SearchIcon aria-hidden="true" className="h-5 w-5 shrink-0" style={{ color: MUTED }} />
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("search.brand_search_ph")}
                aria-label={t("search.brand_search_ph")}
                autoComplete="off"
                enterKeyHint="search"
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none"
                style={{ color: INK }}
              />
              {text && (
                <button
                  type="button"
                  onClick={() => setText("")}
                  aria-label={t("search.clear_search")}
                  className={`-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full ${FOCUS}`}
                >
                  <X aria-hidden="true" className="h-5 w-5" style={{ color: MUTED }} />
                </button>
              )}
            </label>
          </div>

          {draft.length > 0 && (
            <div
              role="group"
              aria-label={t("search.selected_brands_aria")}
              className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-5 pb-3"
            >
              {draft.map((name) => (
                <button
                  key={brandKey(name)}
                  type="button"
                  onClick={() => setDraft((prev) => toggleBrand(prev, name))}
                  aria-label={t("search.remove_brand", { v: name })}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full py-1.5 pl-3.5 pr-2.5 text-[14px] font-semibold text-white ${FOCUS}`}
                  style={{ backgroundColor: PLUM }}
                >
                  <span className="whitespace-nowrap">{name}</span>
                  <X aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
            {rows.length === 0 ? (
              <p role="status" className="py-10 text-center text-[15px]" style={{ color: MUTED }}>
                {t("search.no_brands")}
              </p>
            ) : (
              <ul>
                {rows.map((b) => {
                  const selected = draftKeys.has(b.key);
                  return (
                    <li key={b.key} style={{ borderBottom: `1px solid ${BORDER}` }}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={selected}
                        onClick={() => setDraft((prev) => toggleBrand(prev, b.name))}
                        className={`flex min-h-[52px] w-full items-center gap-3 py-2 text-left ${FOCUS}`}
                      >
                        <span
                          className="min-w-0 flex-1 break-words text-[16px]"
                          style={{ color: INK, fontWeight: selected ? 600 : 400 }}
                        >
                          {b.name}
                        </span>
                        <span
                          aria-hidden="true"
                          className="grid h-6 w-6 shrink-0 place-items-center rounded-full"
                          style={{
                            backgroundColor: selected ? PLUM : "transparent",
                            border: selected ? "none" : `1.5px solid var(--brand-border-strong)`,
                          }}
                        >
                          {selected && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div
            className="shrink-0 px-5 pt-3"
            style={{
              borderTop: `1px solid ${BORDER}`,
              backgroundColor: "var(--brand-surface)",
              // The app's bottom bar stays above sheets; clear it unless the keyboard hides it.
              paddingBottom: keyboardOpen ? 12 : "calc(92px + env(safe-area-inset-bottom))",
            }}
          >
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onOpenChange(false);
              }}
              className={`h-[52px] w-full rounded-full text-[16px] font-semibold text-white transition-colors active:bg-[color:var(--brand-rose-ink)] ${FOCUS}`}
              style={{ backgroundColor: PLUM }}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

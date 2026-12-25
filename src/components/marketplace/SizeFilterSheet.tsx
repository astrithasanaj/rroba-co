import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useTranslation } from "@/i18n";
import { useQuery } from "@tanstack/react-query";
import { useSheetBack } from "@/components/marketplace/useSheetBack";

const INK = "var(--brand-ink)";
const MUTED = "var(--brand-ink-secondary)";
const BORDER = "var(--brand-border)";
const PLUM = "var(--brand-rose)";
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2";

export type SizeFilterGroup = { id: string; label: string; options: string[] };

/** Multi-select size filter. Each group is one size system; they are never mixed. */
export function SizeFilterSheet({
  open,
  onOpenChange,
  groups,
  value,
  onApply,
  countResults,
  countKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: SizeFilterGroup[];
  value: string[];
  onApply: (next: string[]) => void;
  /** Optional exact count for the draft, used where the reference shows one. */
  countResults?: (draft: string[]) => Promise<number>;
  countKey?: unknown;
}) {
  const { t } = useTranslation();
  const { close, handleOpenChange } = useSheetBack(open, onOpenChange);
  const [draft, setDraft] = useState<string[]>(value);

  // Every opening starts from the applied sizes; closing without confirming discards the draft.
  useEffect(() => {
    if (open) setDraft(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggle = (size: string) =>
    setDraft((prev) => (prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]));
  const sortedDraft = [...draft].sort();
  const countQuery = useQuery({
    queryKey: ["size-picker-count", countKey, sortedDraft] as const,
    queryFn: () => countResults!(draft),
    enabled: open && !!countResults,
    staleTime: 30_000,
  });
  const count = countQuery.isFetching || countQuery.isError ? undefined : countQuery.data;
  const confirmLabel = count === undefined
    ? t("search.show_results")
    : count === 1
      ? t("search.show_results_one", { n: count })
      : t("search.show_results_many", { n: count });

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        aria-describedby={undefined}
        className="border-0 p-0"
        overlayClassName="bg-black/35"
        overlayStyle={{ zIndex: 100000 }}
        style={{
          top: "auto",
          height: "min(86dvh, 740px)",
          zIndex: 100000,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          backgroundColor: "var(--brand-surface)",
        }}
      >
        <div className="absolute inset-0 flex flex-col">
          <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[color:var(--brand-border-strong)]" />
          <div className="grid shrink-0 grid-cols-[80px_1fr_80px] items-center px-4 pb-2 pt-1">
            <button
              type="button"
              onClick={() => setDraft([])}
              className={`min-h-11 justify-self-start rounded-full px-2 text-[15px] font-semibold ${FOCUS}`}
              style={{ color: PLUM }}
            >
              {t("search.clear")}
            </button>
            <SheetTitle className="text-center text-[20px] font-semibold" style={{ color: INK }}>
              {t("search.filter_size")}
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

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
            {groups.map((group) => (
              <section key={group.id} className="pt-2 pb-4" aria-label={group.label}>
                {groups.length > 1 && (
                  <h3 className="pb-2.5 text-[15px] font-semibold" style={{ color: MUTED }}>
                    {group.label}
                  </h3>
                )}
                <div className="grid grid-cols-4 gap-2">
                  {group.options.map((size) => {
                    const active = draft.includes(size);
                    return (
                      <button
                        key={size}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggle(size)}
                        className={`min-h-12 rounded-[12px] px-1 text-[15px] leading-tight transition-colors ${FOCUS}`}
                        style={{
                          fontWeight: active ? 600 : 500,
                          color: active ? "#ffffff" : INK,
                          backgroundColor: active ? PLUM : "var(--brand-surface)",
                          border: `1px solid ${active ? PLUM : BORDER}`,
                        }}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <div
            className="shrink-0 px-5 pt-3"
            style={{
              borderTop: `1px solid ${BORDER}`,
              backgroundColor: "var(--brand-surface)",
              // The app's bottom bar stays above sheets; keep the button clear of it.
              paddingBottom: "calc(16px + env(safe-area-inset-bottom))",
            }}
          >
            <button
              type="button"
              onClick={() => {
                close(() => onApply(draft));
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

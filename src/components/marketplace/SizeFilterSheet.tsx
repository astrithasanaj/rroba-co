import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useTranslation } from "@/i18n";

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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: SizeFilterGroup[];
  value: string[];
  onApply: (next: string[]) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string[]>(value);

  // Every opening starts from the applied sizes; closing without confirming discards the draft.
  useEffect(() => {
    if (open) setDraft(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggle = (size: string) =>
    setDraft((prev) => (prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        aria-describedby={undefined}
        className="border-0 p-0"
        style={{ backgroundColor: "var(--brand-surface)" }}
      >
        <div className="absolute inset-0 flex flex-col">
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
            <SheetTitle
              className="min-w-0 flex-1 text-[22px] font-bold leading-tight"
              style={{ color: INK }}
            >
              {t("search.filter_size")}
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
              paddingBottom: "calc(92px + env(safe-area-inset-bottom))",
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
              {t("search.show_results")}
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { Check, Search, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useTranslation } from "@/i18n";
import { createValueLabel } from "./createLabels";
import { sizeOptions, type SizeKind } from "@/components/marketplace/SizePickerSheet";
import { COLOR_OPTIONS } from "@/components/marketplace/ColorPickerSheet";
import { useCities, COUNTRY_ORDER } from "@/hooks/useCities";
import { foldSellText } from "@/lib/sell-categories";
export function CreateSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="bottom"
        hideClose
        overlayClassName="bg-foreground/35"
        overlayStyle={{ zIndex: 100000 }}
        className="create-listing-sheet left-1/2 flex max-w-[480px] -translate-x-1/2 flex-col gap-0 rounded-t-[24px] border-0 p-0 shadow-none data-[state=open]:duration-150"
        style={{
          zIndex: 100001,
          top: "auto",
          width: "100%",
          right: "auto",
          height: "min(82dvh, 720px)",
        }}
        aria-describedby={undefined}
      >
        <div className="mx-auto mb-2 mt-3 h-1 w-9 rounded-full bg-border" />
        <div className="grid grid-cols-[44px_1fr_44px] items-center px-4 pb-3">
          <span />
          <SheetTitle className="text-center text-lg font-semibold">{title}</SheetTitle>
          <button
            aria-label={t("common.close")}
            onClick={onClose}
            className="grid size-11 place-items-center rounded-full bg-muted"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  );
}
export function ColorSwatch({ name }: { name: string }) {
  const opt = COLOR_OPTIONS.find((c) => c.name === name);
  if (!opt) return null;
  return (
    <span
      className="inline-block size-5 shrink-0 rounded-full border border-border"
      style={{
        background:
          opt.inner === "rainbow"
            ? "conic-gradient(#b33830,#c39338,#ffe93b,#4ade80,#22d3ee,#6366f1,#d946ef,#b33830)"
            : opt.inner,
      }}
    />
  );
}
export function CreateAttributeSheet({
  kind,
  onClose,
  brand,
  onBrand,
  size,
  onSize,
  sizeKind,
  colors,
  onColors,
  cityId,
  onCity,
}: {
  kind: "brand" | "size" | "color" | "city";
  onClose: () => void;
  brand: string;
  onBrand: (v: string) => void;
  size: string;
  onSize: (v: string) => void;
  sizeKind: SizeKind;
  colors: string[];
  onColors: (v: string[]) => void;
  cityId: string | null;
  onCity: (id: string, name: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(kind === "brand" ? brand : "");
  const [draftColors, setDraftColors] = useState(colors);
  const { cities, loading, error } = useCities();
  const [visibleHeight, setVisibleHeight] = useState<number>();
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setVisibleHeight(vv.height);
    update();
    vv.addEventListener("resize", update);
    return () => vv.removeEventListener("resize", update);
  }, []);
  const title = t(`create.${kind}`);
  return (
    <CreateSheet title={title} onClose={onClose}>
      <div
        className="flex min-h-0 flex-1 flex-col"
        style={visibleHeight ? { maxHeight: Math.max(180, visibleHeight - 100) } : undefined}
      >
        {(kind === "brand" || kind === "city") && (
          <div className="mx-4 mb-4 flex h-12 shrink-0 items-center gap-2 rounded-full bg-muted px-3">
            <Search size={20} />
            <input
              autoFocus
              aria-label={t(`create.search_${kind}`)}
              placeholder={t(`create.search_${kind}`)}
              maxLength={kind === "brand" ? 60 : undefined}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-base outline-none"
            />
            {query && (
              <button
                aria-label={t("create.clear_search")}
                onClick={() => setQuery("")}
                className="grid size-11 place-items-center"
              >
                <X size={17} />
              </button>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {kind === "brand" && (
            <>
              <p className="mb-4 text-sm text-muted-foreground">{t("create.brand_help")}</p>
              <button
                onClick={() => {
                  onBrand(query.trim());
                  onClose();
                }}
                className="flex min-h-14 w-full items-center justify-between border-b border-border text-base"
              >
                <span>
                  {query.trim()
                    ? t("create.use_brand", { brand: query.trim() })
                    : t("create.no_brand")}
                </span>
                <Check size={20} className="text-primary" />
              </button>
              {query.trim() && (
                <button
                  onClick={() => {
                    onBrand("");
                    onClose();
                  }}
                  className="min-h-14 text-base text-muted-foreground"
                >
                  {t("create.no_brand")}
                </button>
              )}
            </>
          )}
          {kind === "size" && (
            <div className="grid grid-cols-4 gap-2">
              {sizeOptions(sizeKind).map((value) => (
                <button
                  key={value}
                  aria-pressed={size === value}
                  onClick={() => {
                    onSize(value);
                    onClose();
                  }}
                  className={`min-h-12 rounded-xl border px-1 py-3 text-sm font-medium ${size === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"}`}
                >
                  {createValueLabel(value, t)}
                </button>
              ))}
            </div>
          )}
          {kind === "color" && (
            <>
              <p className="mb-3 text-sm text-muted-foreground">{t("create.two_colors")}</p>
              <div className="grid grid-cols-3 gap-2">
                {COLOR_OPTIONS.map((opt) => {
                  const active = draftColors.includes(opt.name);
                  return (
                    <button
                      key={opt.name}
                      aria-pressed={active}
                      onClick={() =>
                        setDraftColors((prev) =>
                          prev.includes(opt.name)
                            ? prev.filter((v) => v !== opt.name)
                            : [...prev.slice(prev.length >= 2 ? 1 : 0), opt.name],
                        )
                      }
                      className={`flex min-h-[78px] flex-col items-center justify-center gap-2 rounded-xl border p-2 text-[13px] ${active ? "border-primary bg-primary/5" : "border-border"}`}
                    >
                      <ColorSwatch name={opt.name} />
                      <span>{createValueLabel(opt.name, t)}</span>
                      {active && <Check size={14} className="text-primary" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {kind === "city" && (
            <>
              {loading && <p>{t("create.loading")}</p>}
              {error && (
                <p role="alert" className="text-destructive">
                  {t("common.retry")}
                </p>
              )}
              {COUNTRY_ORDER.map((code) => {
                const rows = cities.filter(
                  (c) =>
                    c.country_code === code && foldSellText(c.name).includes(foldSellText(query)),
                );
                return rows.length ? (
                  <section key={code}>
                    <h3 className="py-2 text-sm font-semibold text-muted-foreground">
                      {t(`create.country_${code}`)}
                    </h3>
                    {rows.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          onCity(c.id, c.name);
                          onClose();
                        }}
                        className="flex min-h-12 w-full items-center justify-between border-b border-border text-left text-base"
                      >
                        <span>{c.name}</span>
                        {cityId === c.id && <Check size={18} className="text-primary" />}
                      </button>
                    ))}
                  </section>
                ) : null;
              })}
            </>
          )}
        </div>
        {kind === "color" && (
          <div
            className="shrink-0 px-4 pt-3"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 12px)" }}
          >
            <button
              onClick={() => {
                onColors(draftColors);
                onClose();
              }}
              className="h-13 w-full rounded-[14px] bg-primary text-primary-foreground"
            >
              {t("create.confirm")}
            </button>
          </div>
        )}
      </div>
    </CreateSheet>
  );
}

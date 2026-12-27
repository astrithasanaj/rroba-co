import type { ReactNode } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Images, Lightbulb, Pencil, Plus, X } from "lucide-react";
import { useTranslation } from "@/i18n";
import guideMain from "@/assets/sell-guide-main.webp.asset.json";
import guideDetail from "@/assets/sell-guide-detail.webp.asset.json";
import guideLabel from "@/assets/sell-guide-label.webp.asset.json";
import guideBack from "@/assets/sell-guide-back.webp.asset.json";
import type { PendingImage } from "./photo-editing";
export type { PendingImage } from "./photo-editing";
export const inputClass =
  "w-full rounded-xl border border-border bg-background px-4 text-base text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
export function CreateHeader({
  step,
  onBack,
  onClose,
}: {
  step: number;
  onBack: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <header
      className="flex shrink-0 items-center gap-2 px-4 pb-3"
      style={{ paddingTop: 10 }}
    >
      {step > 1 && (
        <button
          aria-label={t("common.back")}
          onClick={onBack}
          className="grid size-11 shrink-0 place-items-center"
        >
          <ChevronLeft size={24} />
        </button>
      )}
      <span className="shrink-0 text-sm font-semibold text-primary">
        {t("create.step", { step })}
      </span>
      <div
        role="progressbar"
        aria-label={t("create.progress")}
        aria-valuenow={step}
        aria-valuemin={0}
        aria-valuemax={3}
        className="mx-2 h-1 flex-1 overflow-hidden rounded-full bg-border"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-150"
          style={{ width: `${(step / 3) * 100}%` }}
        />
      </div>
      <button
        aria-label={t("common.close")}
        onClick={onClose}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-muted"
      >
        <X size={22} />
      </button>
    </header>
  );
}
export function CreateAction({
  children,
  onClick,
  disabled = false,
  busy = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <footer
      className="shrink-0 border-t border-border/50 bg-background px-4 pt-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
    >
      <button
        onClick={onClick}
        disabled={disabled || busy}
        aria-busy={busy}
        className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[14px] bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50"
      >
        {children}
        {!busy && <ArrowRight size={21} />}
      </button>
    </footer>
  );
}
export function PhotoStrip({
  images,
  onAdd,
  onRemove,
  onEdit,
}: {
  images: PendingImage[];
  onAdd: () => void;
  onRemove: (i: number) => void;
  onEdit: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto py-2" aria-label={t("create.photos")}>
      {images.map((image, i) => (
        <div
          key={image.id}
          className="relative h-[105px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-muted"
        >
          <img
            src={image.previewUrl}
            alt={t("create.photo_number", { number: i + 1 })}
            width={84}
            height={105}
            className="size-full bg-background object-contain object-center"
          />
          <button
            aria-label={t("create.photo_edit_number", { number: i + 1 })}
            onClick={() => onEdit(image.id)}
            className="absolute inset-0"
          >
            <span className="absolute right-[5px] top-[5px] grid size-6 place-items-center rounded-full bg-black/48 text-white"><Pencil size={13} aria-hidden /></span>
          </button>
          <span className={`pointer-events-none absolute left-1 top-1 rounded-md px-1.5 text-[13px] font-semibold text-white ${i === 0 ? "bg-primary" : "bg-black/48"}`}>
            {i + 1}
          </span>
          <button
            aria-label={t("create.remove_photo", { number: i + 1 })}
            onClick={() => onRemove(i)}
            className="absolute bottom-0 right-0 grid size-11 place-items-center"
          >
            <span className="grid size-6 place-items-center rounded-full bg-background/90">
              <X size={15} />
            </span>
          </button>
        </div>
      ))}
      {images.length < 8 && (
        <button
          aria-label={t("create.add_photo")}
          onClick={onAdd}
          className="grid h-[105px] w-[84px] shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"
        >
          <Plus size={27} />
        </button>
      )}
    </div>
  );
}
export function PhotoGuide() {
  const { t } = useTranslation();
  return (
    <section data-photo-guide className="mt-6">
      <h2 className="mb-3 text-lg font-semibold">{t("create.guide")}</h2>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {[guideMain, guideDetail, guideLabel, guideBack].map((asset, i) => (
          <figure key={asset.url}>
            <img
              src={asset.url}
              alt={t(`create.guide_${i}`)}
              width={400}
              height={400}
              loading={i > 1 ? "lazy" : undefined}
              fetchPriority={i === 0 ? "high" : undefined}
              className="aspect-square w-full rounded-xl object-cover"
            />
            <figcaption className="mt-1.5 text-sm">{t(`create.guide_${i}`)}</figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
        <Lightbulb size={21} className="shrink-0 text-primary" />
        {t("create.photo_tip")}
      </p>
    </section>
  );
}
export function SelectionRow({
  label,
  value,
  onClick,
  swatch,
}: {
  label: string;
  value: string;
  onClick: () => void;
  swatch?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex min-h-[54px] w-full items-center gap-2 border-b border-border py-3 text-left text-base"
    >
      <span className="shrink-0 font-medium">{label}</span>
      <span
        className={`ml-auto flex min-w-0 items-center justify-end gap-2 text-right ${value ? "text-foreground" : "text-muted-foreground"}`}
      >
        {swatch}
        <span className="break-words">{value || t("create.select")}</span>
      </span>
      <ChevronRight size={19} className="shrink-0 text-muted-foreground" />
    </button>
  );
}
export function InlineError({ show, text }: { show: boolean; text: string }) {
  return show ? (
    <p role="alert" className="mt-1 text-sm text-destructive">
      {text}
    </p>
  ) : null;
}
export { Images };

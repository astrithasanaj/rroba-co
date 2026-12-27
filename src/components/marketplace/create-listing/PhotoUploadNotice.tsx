import { CircleAlert, X } from "lucide-react";
import { useTranslation } from "@/i18n";
import { failureCount, LISTING_PHOTO_LIMITS, type PhotoFailures } from "./photo-management";
import "./photo-management.css";

export function PhotoUploadNotice({ failures, onDismiss }: { failures: PhotoFailures; onDismiss: () => void }) {
  const { t } = useTranslation();
  const count = failureCount(failures);
  if (!count) return null;
  return <div role="alert" className="photo-upload-notice">
    <CircleAlert size={20} strokeWidth={1.7} aria-hidden />
    <div className="min-w-0 flex-1">
      <p className="photo-upload-notice-title">{t(count === 1 ? "create.photo_rejected_one" : "create.photo_rejected_many", { count })}</p>
      <p className="photo-upload-notice-description">{Object.keys(failures).filter(reason => failures[reason as keyof PhotoFailures]).map(reason => t(`create.photo_error_${reason}`, { limit: LISTING_PHOTO_LIMITS.bytes / 1024 / 1024, max: LISTING_PHOTO_LIMITS.count })).join(" ")}</p>
    </div>
    <button type="button" aria-label={t("create.dismiss_photo_error")} onClick={onDismiss} className="photo-upload-dismiss"><X size={18} aria-hidden /></button>
  </div>;
}
export function PhotoInstructions({ count }: { count: number }) {
  const { t } = useTranslation();
  if (!count) return null;
  return <div className="photo-management-instructions mt-2 text-left text-[13px] font-normal leading-[18px] text-muted-foreground">
    <p>{t(count === 1 ? "create.photo_tap" : "create.photo_reorder")}</p>
    <p className="mt-1">{t("create.photo_first_main")}</p>
  </div>;
}

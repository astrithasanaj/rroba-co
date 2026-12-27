import { useTranslation } from "@/i18n";

/**
 * Diagonal sold marker for the upper-right corner of a product photo.
 * The parent must be `position: relative` with `overflow: hidden`; the ribbon
 * scales with the photo width and never receives pointer events.
 */
export function SoldRibbon() {
  const { t } = useTranslation();
  return (
    <span className="sold-ribbon" data-sold-ribbon aria-label={t("profile.sold_ribbon")}>
      <span className="sold-ribbon-band" aria-hidden="true">
        {t("profile.sold_ribbon")}
      </span>
    </span>
  );
}

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";
import { HOME_CATEGORIES } from "@/lib/categories";
import { SHORTCUTS, shortcutsForTab, type ShortcutId } from "@/lib/explore-shortcuts";
import type { GenderTab } from "@/lib/listing-search";
import catMode from "@/assets/cat-mode.jpg";
import catOutdoor from "@/assets/sports-bicycle.jpg.asset.json";
import catInterior from "@/assets/cat-interior.jpg";
import catFemije from "@/assets/cat-femije.jpg";
import catArt from "@/assets/cat-art.jpg";
import catElektronik from "@/assets/cat-elektronik.jpg";
import catHobi from "@/assets/cat-hobi.jpg";
import veshjeFemra from "@/assets/explore-veshje-femra.webp.asset.json";
import kepuceFemra from "@/assets/explore-kepuce-femra.webp.asset.json";
import cantaFemra from "@/assets/explore-canta-femra.webp.asset.json";
import aksesoreFemra from "@/assets/explore-aksesore-femra.webp.asset.json";
import sportFemra from "@/assets/explore-sport-femra.webp.asset.json";
import teTjera from "@/assets/explore-te-tjera.webp.asset.json";
import veshjeMeshkuj from "@/assets/explore-veshje-meshkuj.webp.asset.json";
import kepuceMeshkuj from "@/assets/explore-kepuce-meshkuj.webp.asset.json";
import cantaMeshkuj from "@/assets/explore-canta-meshkuj.webp.asset.json";
import aksesoreMeshkuj from "@/assets/explore-aksesore-meshkuj.webp.asset.json";
import sportMeshkuj from "@/assets/explore-sport-meshkuj.webp.asset.json";
import vajzaPhoto from "@/assets/explore-vajza.webp.asset.json";
import djemPhoto from "@/assets/explore-djem.webp.asset.json";
import bebePhoto from "@/assets/explore-bebe.webp.asset.json";

const INK = "var(--brand-ink)";
const PLUM = "var(--brand-rose)";
const PHOTO_BG = "#EDE4D8";
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-2";

export const EXPLORE_MAIN_IMAGES: Record<string, string> = {
  mode: catMode,
  outdoor: catOutdoor.url,
  interior: catInterior,
  femije: catFemije,
  art: catArt,
  elektronik: catElektronik,
  hobi: catHobi,
};

export const SHORTCUT_IMAGES: Record<GenderTab, Partial<Record<ShortcutId, string>>> = {
  Femra: {
    veshje: veshjeFemra.url,
    kepuce: kepuceFemra.url,
    canta: cantaFemra.url,
    aksesore: aksesoreFemra.url,
    sport: sportFemra.url,
    tjera: teTjera.url,
  },
  Meshkuj: {
    veshje: veshjeMeshkuj.url,
    kepuce: kepuceMeshkuj.url,
    canta: cantaMeshkuj.url,
    aksesore: aksesoreMeshkuj.url,
    sport: sportMeshkuj.url,
    tjera: teTjera.url,
  },
  Fëmijë: { vajza: vajzaPhoto.url, djem: djemPhoto.url, bebe: bebePhoto.url },
};

let rememberedMainScroll = 0;

/** Illustration 03: all seven Rroba categories in one independent horizontal row. */
export function MainCategoryCarousel({ onPick }: { onPick: (key: string) => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (rememberedMainScroll > 0) element.scrollLeft = rememberedMainScroll;
    const onScroll = () => {
      rememberedMainScroll = element.scrollLeft;
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav aria-label={t("search.categories_aria")} className="mt-4">
      <div ref={ref} className="category-scroll !gap-2.5 !px-[14px]">
        {HOME_CATEGORIES.map(({ key, label }, index) => (
          <button
            key={key}
            type="button"
            onClick={() => onPick(key)}
            aria-label={tCategory(label, t)}
            className={`shrink-0 text-center ${FOCUS}`}
            style={{ flex: "0 0 clamp(88px, 23.5vw, 104px)" }}
          >
            <span className="block aspect-square w-full overflow-hidden rounded-[14px]" style={{ backgroundColor: PHOTO_BG }}>
              <img
                src={EXPLORE_MAIN_IMAGES[key]}
                alt=""
                width={208}
                height={208}
                loading={index < 4 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </span>
            <span className="type-category-label mt-2 block min-h-[34px] text-center text-[13px] font-medium leading-[1.25]" style={{ color: INK }}>
              {tCategory(label, t)}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
}

/** Illustrations 04–06: photographic fashion and children's shortcuts. */
export function ShortcutCarousel({
  tab,
  selected,
  onPick,
}: {
  tab: GenderTab;
  selected: ShortcutId | undefined;
  onPick: (id: ShortcutId) => void;
}) {
  const { t } = useTranslation();
  const images = SHORTCUT_IMAGES[tab];
  const ids = shortcutsForTab(tab);
  const children = tab === "Fëmijë";

  return (
    <div
      role="group"
      aria-label={t("search.categories_aria")}
      className={children ? "mt-4 grid grid-cols-3 gap-2.5 px-[14px]" : "category-scroll mt-4 !gap-2.5 !px-[14px]"}
    >
      {ids.map((id, index) => {
        const active = selected === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(id)}
            className={`${children ? "min-w-0" : "shrink-0"} text-center ${FOCUS}`}
            style={children ? undefined : { flex: "0 0 clamp(72px, 19.5vw, 88px)" }}
          >
            <span
              className="block aspect-square w-full overflow-hidden rounded-[14px]"
              style={{
                backgroundColor: PHOTO_BG,
                outline: active ? `2px solid ${PLUM}` : "none",
                outlineOffset: 2,
              }}
            >
              <img
                src={images[id]}
                alt=""
                width={240}
                height={240}
                loading={index < 4 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </span>
            <span
              className="type-category-label mt-2 block truncate text-center text-[13px] font-medium leading-tight"
              style={{ color: active ? PLUM : INK, fontWeight: active ? 600 : 500 }}
            >
              {t(SHORTCUTS[id].labelKey)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export type SubcategoryTab = { key: string; label: string };

/** Illustrations 07–08: text-only subcategory navigation; swiping never selects. */
export function SubcategoryTabs({
  options,
  active,
  onSelect,
}: {
  options: SubcategoryTab[];
  active: string;
  onSelect: (key: string) => void;
}) {
  const { t } = useTranslation();
  const refs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    refs.current.get(active)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [active]);

  return (
    <div className="no-scrollbar mt-3 flex overflow-x-auto px-[14px]" role="tablist" aria-label={t("search.refine_aria")} style={{ borderBottom: "1px solid var(--brand-border)" }}>
      <button
        type="button"
        role="tab"
        aria-selected={active === ""}
        onClick={() => onSelect("")}
        className={`relative mr-6 flex h-11 shrink-0 items-center whitespace-nowrap text-[15px] ${FOCUS}`}
        style={{ color: active === "" ? PLUM : "var(--brand-ink-secondary)", fontWeight: active === "" ? 600 : 400 }}
      >
        {t("search.all")}
        {active === "" && <ActiveUnderline />}
      </button>
      {options.map((option) => {
        const selected = active === option.key;
        return (
          <button
            key={option.key}
            ref={(element) => {
              if (element) refs.current.set(option.key, element);
              else refs.current.delete(option.key);
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onSelect(option.key)}
            className={`relative mr-6 flex h-11 shrink-0 items-center whitespace-nowrap text-[15px] ${FOCUS}`}
            style={{ color: selected ? PLUM : "var(--brand-ink-secondary)", fontWeight: selected ? 600 : 400 }}
          >
            {tCategory(option.label, t)}
            {selected && <ActiveUnderline />}
          </button>
        );
      })}
    </div>
  );
}

function ActiveUnderline() {
  return <span aria-hidden="true" className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full" style={{ backgroundColor: PLUM }} />;
}

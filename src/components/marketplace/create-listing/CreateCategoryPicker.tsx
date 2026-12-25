import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "@/i18n";
import { createValueLabel } from "./createLabels";
import {
  SELL_MAIN_CATEGORIES,
  getSellSubcategories,
  searchSellCategories,
  sellAudiences,
  sellGroups,
  type SellSelection,
} from "@/lib/sell-categories";
import mode from "@/assets/cat-mode.jpg";
import outdoor from "@/assets/cat-outdoor.jpg";
import interior from "@/assets/cat-interior.jpg";
import kids from "@/assets/cat-femije.jpg";
import art from "@/assets/cat-art.jpg";
import electronics from "@/assets/cat-elektronik.jpg";
import hobby from "@/assets/cat-hobi.jpg";
const PHOTOS: Record<string, string> = {
  mode,
  outdoor,
  interior,
  femije: kids,
  art,
  elektronik: electronics,
  hobi: hobby,
};
export function CreateCategoryPicker({
  path,
  onDeeper,
  onBack,
  onPick,
}: {
  path: string[];
  onDeeper: (path: string[]) => void;
  onBack: () => void;
  onPick: (selection: SellSelection) => void;
}) {
  const { t } = useTranslation();
  const label = (value: string) => createValueLabel(value, t);
  const [query, setQuery] = useState("");
  const [mainKey, gender, group] = path;
  const node = SELL_MAIN_CATEGORIES.find((n) => n.key === mainKey);
  const audienceOptions = node ? sellAudiences(node.key) : [];
  const needsAudience = audienceOptions.length > 0 && !gender;
  const category = node ? (node.key === "mode" ? group : node.categories[0]) : undefined;
  const rows = !node
    ? SELL_MAIN_CATEGORIES.map((n) => ({ name: n.label, key: n.key }))
    : needsAudience
      ? audienceOptions.map((name) => ({ name, key: name }))
      : node.key === "mode" && !group
        ? sellGroups(node.key).map((name) => ({ name, key: name }))
        : getSellSubcategories(category ?? "", gender ?? "").map((name) => ({ name, key: name }));
  const matches = query.trim() ? searchSellCategories(query, label) : [];
  const heading = !node ? t("create.choose_category") : label(group || gender || node.label);
  function choose(value: string) {
    if (!node) {
      onDeeper([value]);
      return;
    }
    if (needsAudience) {
      onDeeper([node.key, value]);
      return;
    }
    if (node.key === "mode" && !group) {
      onDeeper([node.key, gender ?? "", value]);
      return;
    }
    onPick({
      mainKey: node.key,
      category: category ?? "",
      gender: gender ?? "",
      subcategory: value,
    });
  }
  return (
    <div className="create-listing-category flex h-full flex-col bg-background">
      <header
        className="grid grid-cols-[44px_1fr_44px] items-center px-4 pb-3"
        style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 10px)" }}
      >
        <button
          aria-label={t("common.back")}
          onClick={() => {
            if (query) {
              setQuery("");
            } else onBack();
          }}
          className="grid size-11 place-items-center"
        >
          <ChevronLeft size={24} />
        </button>
        <span className="text-center text-base font-semibold text-primary">
          {t("create.title")}
        </span>
      </header>
      <div className="px-4">
        <h1 className="mb-5 text-[28px] font-bold leading-tight">{heading}</h1>
        <div className="flex h-[48px] items-center gap-2 rounded-full bg-muted px-4">
          <Search size={20} className="shrink-0 text-muted-foreground" />
          <input
            aria-label={t("create.search_category")}
            placeholder={t("create.search_category")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-base outline-none"
          />
          {query && (
            <button
              aria-label={t("create.clear_search")}
              onClick={() => setQuery("")}
              className="grid size-11 shrink-0 place-items-center"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 flex-1 overflow-y-auto px-4 pb-6">
        {query.trim()
          ? matches.map((item) => {
              const parent = SELL_MAIN_CATEGORIES.find((n) => n.key === item.mainKey);
              const pathLabels = [
                parent?.label ?? "",
                item.gender,
                ...(item.mainKey === "mode" ? [item.category] : []),
              ]
                .filter(Boolean)
                .map(label);
              return (
                <button
                  key={[item.mainKey, item.gender, item.category, item.subcategory].join("::")}
                  onClick={() => onPick(item)}
                  className="flex min-h-[78px] w-full items-center gap-3 border-b border-border py-3 text-left"
                >
                  <img
                    src={PHOTOS[item.mainKey]}
                    alt=""
                    width={52}
                    height={52}
                    className="size-[52px] shrink-0 rounded-full object-cover"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold">{label(item.subcategory)}</span>
                    <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">
                      {pathLabels.join(" › ")}
                    </span>
                  </span>
                  <ChevronRight size={20} className="shrink-0 text-muted-foreground" />
                </button>
              );
            })
          : rows.map((row) => (
              <button
                key={row.key}
                onClick={() => choose(row.key)}
                className="flex min-h-[72px] w-full items-center gap-3 border-b border-border py-2 text-left"
              >
                {!node && (
                  <img
                    src={PHOTOS[row.key]}
                    alt=""
                    width={52}
                    height={52}
                    className="size-[52px] shrink-0 rounded-full object-cover"
                  />
                )}
                <span className="min-w-0 flex-1 text-base font-semibold">{label(row.name)}</span>
                <ChevronRight size={20} className="shrink-0 text-muted-foreground" />
              </button>
            ))}
        {query.trim() && matches.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("create.no_categories")}
          </p>
        )}
      </div>
    </div>
  );
}

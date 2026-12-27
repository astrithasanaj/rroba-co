import { SPORTS_EQUIPMENT_TYPES } from "./category-taxonomy";

// Existing /sell publication subcategories; moved unchanged, not a new taxonomy.
export function getSellSubcategories(category: string, gender: string): string[] {
  switch (category) {
    case "Veshje":
      if (gender === "Femra")
        return [
          "Bluza",
          "Fustane",
          "T-shirt",
          "Këmisha",
          "Pantallona",
          "Funde",
          "Xhaketa",
          "Pallto",
          "Triko",
          "Shorte",
          "Kostume banje",
          "Pizhame",
          "Veshje sportive",
        ];
      if (gender === "Meshkuj")
        return [
          "Bluza",
          "T-shirt",
          "Këmisha",
          "Pantallona",
          "Xhaketa",
          "Pallto",
          "Triko",
          "Shorte",
          "Kostume banje",
          "Pizhame",
          "Veshje sportive",
        ];
      return ["Bluza", "T-shirt", "Pantallona", "Xhaketa", "Triko", "Shorte", "Pizhame", "Veshje sportive"];
    case "Këpucë":
      if (gender === "Femra")
        return ["Të përditshme", "Sportet", "Me taka", "Sandale", "Çizme", "Të tjera"];
      if (gender === "Meshkuj")
        return ["Të përditshme", "Sportet", "Elegante", "Sandale", "Çizme", "Të tjera"];
      return ["Të përditshme", "Sportet", "Sandale", "Çizme", "Të tjera"];
    case "Çanta":
      return ["Çanta dore", "Çanta shpine", "Portofol", "Çanta udhëtimi", "Të tjera"];
    case "Aksesorë":
      return ["Kapele", "Shall & doreza", "Rripa", "Syze", "Bizhuteri", "Ora", "Të tjera"];
    case "Fëmijë & bebe":
      return ["Veshje", "Këpucë", "Lodra", "Karrocë", "Aksesorë bebeje", "Të tjera"];
    case "Outdoor & sport":
      return [...SPORTS_EQUIPMENT_TYPES];
    case "Art & dizajn":
      return ["Pikturë", "Print & poster", "Fotografi", "Skulpturë", "Dekor", "Të tjera"];
    case "Elektronikë & zë":
      return ["Telefona", "Kompjuterë", "Audio", "Kamera", "Aksesorë", "Të tjera"];
    case "Interier & mobilie":
      return ["Mobilje", "Dekor", "Ndriçim", "Kuzhinë", "Tekstil", "Të tjera"];
    case "Hobi":
      return [
        "Libra",
        "Muzikë & instrumente",
        "Lojra tavoline & kartela",
        "Koleksione",
        "Foto & kamera",
        "Krijime me duar",
        "Kafshë shtëpiake",
        "Bileta koncerti & ngjarje",
        "Të tjera",
      ];
    default:
      return [];
  }
}

import { CATEGORY_TAXONOMY } from "./category-taxonomy";
import { HOME_CATEGORIES } from "./categories";

export type SellSelection = {
  mainKey: string;
  category: string;
  gender: string;
  subcategory: string;
};
export const SELL_MAIN_CATEGORIES = HOME_CATEGORIES.map(
  (home) => CATEGORY_TAXONOMY.find((node) => node.key === home.key)!,
).filter(Boolean);
export const sellAudiences = (key: string) =>
  key === "mode"
    ? ["Femra", "Meshkuj", "Uniseks"]
    : key === "femije"
      ? ["Vajza", "Djem", "Të dyja"]
      : [];
export function sellGroups(key: string): string[] {
  const node = CATEGORY_TAXONOMY.find((n) => n.key === key);
  if (!node) return [];
  // Only groups with an existing /sell stored-category mapping are publishable.
  return key === "mode"
    ? node.groups.filter((g) => node.categories.includes(g.label)).map((g) => g.label)
    : [];
}
export function foldSellText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}
export function sellLeafSelections(): SellSelection[] {
  return SELL_MAIN_CATEGORIES.flatMap((node) => {
    const audiences = sellAudiences(node.key);
    return (audiences.length ? audiences : [""]).flatMap((gender) =>
      (node.key === "mode" ? sellGroups(node.key) : node.categories).flatMap((category) =>
        getSellSubcategories(category, gender).map((subcategory) => ({
          mainKey: node.key,
          category,
          gender,
          subcategory,
        })),
      ),
    );
  });
}
export function searchSellCategories(
  query: string,
  translate: (label: string) => string,
): SellSelection[] {
  const needle = foldSellText(query);
  if (!needle) return [];
  return sellLeafSelections().filter((item) => {
    const main = SELL_MAIN_CATEGORIES.find((node) => node.key === item.mainKey)?.label ?? "";
    return foldSellText(
      [main, item.gender, item.category, item.subcategory].map(translate).join(" "),
    ).includes(needle);
  });
}

// Category shortcuts shown as photos on /search (Eksploro).
// They are views over CATEGORY_TAXONOMY and the values sell.tsx stores —
// no new categories and no renamed database values.

import {
  CATEGORY_TAXONOMY,
  GENDER_SPECIFIC_CATEGORIES,
  type CategoryNode,
} from "@/lib/category-taxonomy";
import { BABY_SIZES, type GenderTab } from "@/lib/listing-search";
import { sizeOptions, type SizeKind } from "@/components/marketplace/SizePickerSheet";

export const SHORTCUT_IDS = [
  "veshje",
  "kepuce",
  "canta",
  "aksesore",
  "sport",
  "tjera",
  "vajza",
  "djem",
  "bebe",
] as const;
export type ShortcutId = (typeof SHORTCUT_IDS)[number];

export function isShortcutId(value: unknown): value is ShortcutId {
  return typeof value === "string" && (SHORTCUT_IDS as readonly string[]).includes(value);
}

const KIDS_KEY = "femije";
const SPORT_KEY = "outdoor";
const FASHION_KEY = "mode";

/** Categories without a gender that are not sport: Interier, Art, Elektronikë, Hobi, … */
export const OTHER_NODES: CategoryNode[] = CATEGORY_TAXONOMY.filter(
  (node) =>
    node.key !== KIDS_KEY &&
    node.key !== SPORT_KEY &&
    !node.categories.some((c) => GENDER_SPECIFIC_CATEGORIES.includes(c)),
);

export type Shortcut = {
  id: ShortcutId;
  /** Translation key of the label under the photo. */
  labelKey: string;
  /** listings.category values this shortcut covers. */
  categories: string[];
  /** listings.gender values (children's listings store Vajza / Djem / Të dyja). */
  genders?: string[];
  /** Baby sizes and baby-only product types within the children's category. */
  babyOnly?: boolean;
  /** Taxonomy node and group whose entries refine the shortcut. */
  node?: string;
  group?: string;
};

const fashion = (id: ShortcutId, category: string): Shortcut => ({
  id,
  labelKey: `search.cat_${id}`,
  categories: [category],
  node: FASHION_KEY,
  group: category,
});

const KIDS_CATEGORY = CATEGORY_TAXONOMY.find((n) => n.key === KIDS_KEY)?.categories ?? [];

export const SHORTCUTS: Record<ShortcutId, Shortcut> = {
  veshje: fashion("veshje", "Veshje"),
  kepuce: fashion("kepuce", "Këpucë"),
  canta: fashion("canta", "Çanta"),
  aksesore: fashion("aksesore", "Aksesorë"),
  sport: {
    id: "sport",
    labelKey: "search.cat_sport",
    categories: ["Veshje", "Këpucë"],
    node: FASHION_KEY,
  },
  tjera: {
    id: "tjera",
    labelKey: "search.cat_tjera",
    categories: OTHER_NODES.flatMap((n) => n.categories),
  },
  vajza: {
    id: "vajza",
    labelKey: "search.cat_vajza",
    categories: KIDS_CATEGORY,
    genders: ["Vajza", "Të dyja"],
    node: KIDS_KEY,
    group: "Vajza",
  },
  djem: {
    id: "djem",
    labelKey: "search.cat_djem",
    categories: KIDS_CATEGORY,
    genders: ["Djem", "Të dyja"],
    node: KIDS_KEY,
    group: "Djem",
  },
  bebe: {
    id: "bebe",
    labelKey: "search.cat_bebe",
    categories: KIDS_CATEGORY,
    babyOnly: true,
    node: KIDS_KEY,
    group: "Bebe",
  },
};

const ADULT: ShortcutId[] = ["veshje", "kepuce", "canta", "aksesore", "sport", "tjera"];
const KIDS: ShortcutId[] = ["vajza", "djem", "bebe"];

export function shortcutsForTab(tab: GenderTab): ShortcutId[] {
  return tab === "Fëmijë" ? KIDS : ADULT;
}

/** The shortcut, only when it belongs to the tab (a stale link falls back to none). */
export function activeShortcut(tab: GenderTab, id: ShortcutId | undefined): Shortcut | null {
  return id && shortcutsForTab(tab).includes(id) ? SHORTCUTS[id] : null;
}

export type RefineOption = {
  /** `nodeKey` for a whole category, `nodeKey::label` for a product type. */
  key: string;
  label: string;
  kind: "category" | "subcategory";
};

/**
 * The narrower choices offered under a selected shortcut. "Të tjera" first
 * offers its categories; once exactly one is chosen, that category's types follow it.
 */
export function refineOptions(shortcut: Shortcut, selectedNodeKeys: string[]): RefineOption[] {
  const leaves = (node: CategoryNode, group?: string): RefineOption[] => {
    const labels = group
      ? (node.groups.find((g) => g.label === group)?.children ?? [])
      : node.groups.map((g) => g.label);
    return labels.map((label) => ({ key: `${node.key}::${label}`, label, kind: "subcategory" }));
  };
  if (shortcut.id === "sport") return [
    { key: "mode::Veshje sportive", label: "Veshje sportive", kind: "subcategory" },
    { key: "mode::Sportet", label: "Këpucë sportive", kind: "subcategory" },
  ];
  if (shortcut.node) {
    const node = CATEGORY_TAXONOMY.find((n) => n.key === shortcut.node);
    return node ? leaves(node, shortcut.group) : [];
  }
  const chosen = OTHER_NODES.filter((n) => selectedNodeKeys.includes(n.key));
  const only = chosen.length === 1 ? chosen[0] : undefined;
  if (only) {
    return [{ key: only.key, label: only.label, kind: "category" }, ...leaves(only)];
  }
  return OTHER_NODES.map((n) => ({ key: n.key, label: n.label, kind: "category" }));
}

export type SizeGroup = { id: "clothing" | "shoes"; options: string[] };

const CLOTHING_TYPES = new Set(["Veshje", "Veshje sportive"]);
const SHOE_TYPES = new Set(["Këpucë", "Këpucë sportive", "Sportet"]);

/**
 * Size systems that make sense for what is selected. Clothing and shoe sizes
 * are separate groups and never merged; an empty result means size does not apply.
 */
export function sizeGroupsFor(
  tab: GenderTab | null,
  shortcut: Shortcut | null,
  subcategoryLabels: string[],
): SizeGroup[] {
  if (!tab) return [];
  const suffix = tab === "Fëmijë" ? "kids" : tab === "Meshkuj" ? "meshkuj" : "femra";
  const clothing: SizeGroup = {
    id: "clothing",
    options: sizeOptions(`clothing-${suffix}` as SizeKind),
  };
  const shoes: SizeGroup = { id: "shoes", options: sizeOptions(`shoes-${suffix}` as SizeKind) };

  if (shortcut?.babyOnly) {
    const baby = new Set(BABY_SIZES);
    clothing.options = clothing.options.filter((s) => baby.has(s));
    shoes.options = shoes.options.filter((s) => baby.has(s));
  }

  const id = shortcut?.id;
  if (id === "veshje") return [clothing];
  if (id === "kepuce") return [shoes];
  if (id === "canta" || id === "aksesore" || id === "tjera") return [];

  // Sport, the children's tab and "everything": both systems, narrowed by the chosen type.
  const narrows = id === "sport" || tab === "Fëmijë";
  if (narrows && subcategoryLabels.length > 0) {
    const out: SizeGroup[] = [];
    if (subcategoryLabels.some((l) => CLOTHING_TYPES.has(l))) out.push(clothing);
    if (subcategoryLabels.some((l) => SHOE_TYPES.has(l))) out.push(shoes);
    return out;
  }
  return [clothing, shoes];
}

/** Sizes that still exist in the given groups — used when the selection changes. */
export function keepCompatibleSizes(sizes: string[], groups: SizeGroup[]): string[] {
  const allowed = new Set(groups.flatMap((g) => g.options));
  return sizes.filter((s) => allowed.has(s));
}

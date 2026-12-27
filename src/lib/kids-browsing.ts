import { CATEGORY_TAXONOMY, type CategorySelection } from "@/lib/category-taxonomy";
import { SHORTCUTS, keepCompatibleSizes, sizeGroupsFor, type Shortcut, type ShortcutId } from "@/lib/explore-shortcuts";
import type { ListingFilterInput } from "@/lib/listing-search";

export const KIDS_NODE = CATEGORY_TAXONOMY.find(node => node.key === "femije")!;
export const KIDS_SHORTCUTS = ["vajza", "djem", "bebe"] as const;
export type KidsBrowseSearch = { cats?: string[]; subs?: string[]; category?: string; sc?: ShortcutId };

export function isKidsBrowse(search: KidsBrowseSearch): boolean {
  return !!search.cats?.includes(KIDS_NODE.key) || KIDS_NODE.categories.includes(search.category ?? "") ||
    !!search.subs?.some(key => key.startsWith("femije::")) ||
    !!search.sc && (KIDS_SHORTCUTS as readonly string[]).includes(search.sc);
}

export function kidsShortcut(search: KidsBrowseSearch): Shortcut | null {
  const group = search.subs?.map(key => key.split("::")[1]).find(label => KIDS_NODE.groups.some(item => item.label === label));
  const id = KIDS_SHORTCUTS.find(id => SHORTCUTS[id].group === group) ?? KIDS_SHORTCUTS.find(id => id === search.sc);
  return id ? SHORTCUTS[id] : null;
}

export function kidsSelection(subs: string[] = []): CategorySelection {
  const allowed = new Set(KIDS_NODE.groups.flatMap(group => [group.label, ...(group.children ?? [])]));
  return { categories: new Set([KIDS_NODE.key]), subcategories: new Set(subs.filter(key => key.startsWith("femije::") && allowed.has(key.slice(8)))) };
}

export function kidsProductTypes(selection: CategorySelection): string[] {
  const groups = new Set(KIDS_NODE.groups.map(group => group.label));
  return [...selection.subcategories].map(key => key.slice(8)).filter(label => !groups.has(label));
}

/** Immutable category scope; neither drafts nor stale adult URL parameters can widen it. */
export function kidsFilterInput(values: ListingFilterInput, selection: CategorySelection, fallback: Shortcut | null): ListingFilterInput {
  const shortcut = kidsShortcut({ subs: [...selection.subcategories] }) ?? fallback;
  const subcategories = kidsProductTypes(selection);
  const groups = sizeGroupsFor("Fëmijë", shortcut, subcategories);
  const input: ListingFilterInput = {
    ...values,
    categories: [...KIDS_NODE.categories],
    subcategories,
    subcategoryTitleFallback: false,
    genderTab: "Fëmijë",
    gender: undefined,
    genders: shortcut?.genders,
    babyOnly: shortcut?.babyOnly ?? false,
    size: undefined,
    sizes: keepCompatibleSizes(values.sizes ?? (values.size ? [values.size] : []), groups),
  };
  return input;
}

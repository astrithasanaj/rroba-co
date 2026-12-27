import { applyListingAvailability } from "@/lib/listing-availability";
import { canonicalBrand, brandSearchTerms, brandMatchKey, BRAND_CATALOG } from "@/lib/brand-catalog";
// Shared listing search + brand logic for /search and /category/$slug/$gender.
// Pure helpers are unit-tested in src/test/listing-search.test.ts.

import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_TAXONOMY, GENDER_SPECIFIC_CATEGORIES, SPORTS_EQUIPMENT_CATEGORY, SPORTS_EQUIPMENT_TYPES } from "@/lib/category-taxonomy";

/* ------------------------------------------------------------------ */
/* Brand normalization                                                 */
/* ------------------------------------------------------------------ */

/** Trimmed brand with inner whitespace collapsed — the display form. */
export function cleanBrand(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ");
}

/** Case-insensitive identity of a brand: "ZARA", " Zara " and "zara" share one key. */
export function brandKey(raw: string | null | undefined): string {
  return fold(canonicalBrand(raw) ?? cleanBrand(raw));
}

/** Lowercased, with Albanian diacritics folded (ë→e, ç→c) for typing without them. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const PLACEHOLDER_BRANDS = new Set(["-", "—", "n/a", "pa markë", "pa marke", "no brand"]);

export type BrandEntry = {
  /** Normalized identity. */
  key: string;
  /** Display spelling (most used; a capitalised spelling wins ties). */
  name: string;
  /** Active listings carrying this brand. */
  count: number;
  /** Exact stored spellings, used to match rows with stray whitespace. */
  variants: string[];
  /** Active listings per listings.gender value. */
  genders: Record<string, number>;
  /** Active listings in the children's category. */
  kids: number;
};

export type BrandRow = { brand: string | null; gender?: string | null; category?: string | null };

const KIDS_CATEGORY = "Fëmijë & bebe";

/** Fashion listed for everyone (sell.tsx stores "Uniseks") belongs under both adult tabs. */
const UNISEX_FASHION = "Uniseks";

/** Sizes sell.tsx offers that only fit babies: clothing up to 2 years, shoes up to 22. */
export const BABY_SIZES: readonly string[] = [
  "0-3 muj", "3-6 muj", "6-12 muj", "1-2 vjeç",
  "16", "17", "18", "19", "20", "21", "22",
];
/** Children's product types that are for babies whatever the size. */
export const BABY_SUBCATEGORIES: readonly string[] = ["Karrocë", "Aksesorë bebeje"];

function spellingRank(name: string): number {
  if (name !== name.toLowerCase() && name !== name.toUpperCase()) return 2; // Zara
  if (name === name.toUpperCase() && name !== name.toLowerCase()) return 1; // ZARA
  return 0; // zara
}

export function buildBrandIndex(rows: BrandRow[]): BrandEntry[] {
  const map = new Map<
    string,
    { spellings: Map<string, number>; variants: Set<string>; entry: BrandEntry }
  >();
  for (const row of rows) {
    const key = brandKey(row.brand);
    if (!key || PLACEHOLDER_BRANDS.has(key)) continue;
    let slot = map.get(key);
    if (!slot) {
      slot = {
        spellings: new Map(),
        variants: new Set(),
        entry: { key, name: "", count: 0, variants: [], genders: {}, kids: 0 },
      };
      map.set(key, slot);
    }
    const clean = cleanBrand(row.brand);
    slot.spellings.set(clean, (slot.spellings.get(clean) ?? 0) + 1);
    slot.variants.add(row.brand ?? "");
    slot.entry.count += 1;
    if (row.gender) slot.entry.genders[row.gender] = (slot.entry.genders[row.gender] ?? 0) + 1;
    if (row.category === KIDS_CATEGORY) slot.entry.kids += 1;
  }
  const out: BrandEntry[] = [];
  for (const slot of map.values()) {
    let best = "";
    let bestCount = -1;
    for (const [spelling, n] of slot.spellings) {
      if (n > bestCount || (n === bestCount && spellingRank(spelling) > spellingRank(best))) {
        best = spelling;
        bestCount = n;
      }
    }
    slot.entry.name = canonicalBrand(best) ?? best;
    slot.entry.variants = [...slot.variants];
    out.push(slot.entry);
  }
  return out.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export type GenderTab = "Femra" | "Meshkuj" | "Fëmijë";

/** Brands with the most available listings for the chosen gender tab. */
export function topBrands(
  index: BrandEntry[],
  genderTab: GenderTab | null,
  selected: string[],
  limit = 4,
): BrandEntry[] {
  const countFor = (b: BrandEntry) =>
    genderTab === "Fëmijë" ? b.kids : genderTab ? (b.genders[genderTab] ?? 0) : b.count;
  const selectedKeys = new Set(selected.map(brandKey));
  const ranked = index
    .filter((b) => countFor(b) > 0 || selectedKeys.has(b.key))
    .sort(
      (a, b) =>
        Number(selectedKeys.has(b.key)) - Number(selectedKeys.has(a.key)) ||
        countFor(b) - countFor(a) ||
        a.name.localeCompare(b.name),
    );
  return ranked.slice(0, limit);
}

export type BrandSuggestion = { brand: BrandEntry; rest: string };

/**
 * Brands the typed text points at, plus the text left once the brand words
 * are taken out ("xhaketa za" → Zara, rest "xhaketa").
 */
export function suggestBrands(
  index: BrandEntry[],
  text: string,
  selected: string[],
  limit = 3,
): BrandSuggestion[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const full = fold(words.join(" "));
  const selectedKeys = new Set(selected.map(brandKey));
  const scored: { s: BrandSuggestion; score: number }[] = [];
  for (const brand of index) {
    if (selectedKeys.has(brand.key)) continue;
    const key = fold(brand.key);
    const brandWords = key.split(" ");
    const aliasMatch = brandSearchTerms(brand.name).some(term => brandMatchKey(term) === brandMatchKey(full));
    let score = -1;
    let rest = "";
    if (key === full || aliasMatch) score = 3;
    else if (full.length >= 2 && key.startsWith(full)) score = 2;
    else {
      const kept = words.filter((w) => {
        const f = fold(w);
        return !(f.length >= 2 && brandWords.some((bw) => bw.startsWith(f)));
      });
      if (kept.length < words.length) {
        score = 1;
        rest = kept.join(" ");
      }
    }
    if (score >= 0) scored.push({ s: { brand, rest }, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.s.brand.count - a.s.brand.count)
    .slice(0, limit)
    .map((x) => x.s);
}

/**
 * Paged light reads (three short columns, no images) feed the shortcuts,
 * picker and suggestions without losing brands beyond the first API page.
 */
export const brandIndexQueryOptions = queryOptions({
  queryKey: ["brand-index"] as const,
  staleTime: 5 * 60_000,
  refetchOnMount: "always",
  queryFn: async (): Promise<BrandEntry[]> => {
    const rows: BrandRow[] = [];
    for (let offset = 0; ; ) {
      const { data, error } = await applyListingAvailability(supabase
        .from("marketplace_listings")
        .select("brand,gender,category"))
        .neq("brand", "")
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 499);
      if (error) throw error;
      if (!data?.length) break;
      rows.push(...data);
      offset += data.length;
    }
    return buildBrandIndex(rows);
  },
});

/* ------------------------------------------------------------------ */
/* Free-text search                                                    */
/* ------------------------------------------------------------------ */

const LETTER_SIZES = new Set(["xxs", "xs", "s", "m", "l", "xl", "xxl", "xxxl", "3xl", "4xl"]);
const NUMBER_SIZE = /^\d{2}([.,]5)?\+?$/;
const MAX_TOKENS = 6;

export type SearchToken = { text: string; kind: "size" | "number" | "text" };

/** Splits the typed text into whole words; only complete words can be sizes. */
export function parseSearchText(text: string): SearchToken[] {
  return text
    .split(/[\s,]+/)
    .map((w) => w.replace(/[%*\\"()]/g, ""))
    .filter((w) => w.length > 0)
    .slice(0, MAX_TOKENS)
    .map((w): SearchToken => {
      if (LETTER_SIZES.has(w.toLowerCase())) return { text: w, kind: "size" };
      if (NUMBER_SIZE.test(w)) return { text: w, kind: "number" };
      return { text: w, kind: "text" };
    });
}

type Vocab = { folded: string[]; categories: string[]; subcategories: string[] };

const VOCAB: Vocab[] = (() => {
  const out: Vocab[] = [];
  const skip = new Set(["Të tjera"]);
  for (const node of CATEGORY_TAXONOMY) {
    out.push({ folded: fold(node.label).split(/[\s&/]+/), categories: node.categories, subcategories: [] });
    for (const category of node.categories) {
      out.push({ folded: fold(category).split(/[\s&/]+/), categories: [category], subcategories: [] });
    }
    for (const group of node.groups) {
      for (const label of [group.label, ...(group.children ?? [])]) {
        if (skip.has(label)) continue;
        out.push({ folded: fold(label).split(/[\s&/]+/), categories: [], subcategories: [label] });
      }
    }
  }
  return out;
})();

/** Known category / product-type names a word refers to, with or without ë and ç. */
export function vocabularyMatches(word: string): { categories: string[]; subcategories: string[] } {
  const f = fold(word);
  const categories = new Set<string>();
  const subcategories = new Set<string>();
  if (f.length >= 3) {
    for (const v of VOCAB) {
      if (!v.folded.some((part) => part.startsWith(f))) continue;
      v.categories.forEach((c) => categories.add(c));
      v.subcategories.forEach((s) => subcategories.add(s));
    }
  }
  return { categories: [...categories], subcategories: [...subcategories] };
}

const quote = (value: string) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const quoteList = (values: string[]) => values.map(quote).join(",");
/** Exact, case-insensitive match: LIKE wildcards in the value are escaped. */
const exactPattern = (value: string) => value.replace(/[\\%_]/g, (m) => `\\${m}`).replace(/\*/g, "_");

/** The alternatives (OR) one typed word may match. Words are combined with AND. */
export function tokenClauses(token: SearchToken): string[] {
  if (token.kind === "size") {
    return [`size.ilike.${quote(token.text)}`, `brand.ilike.${quote(token.text)}`];
  }
  const clauses: string[] = [];
  const contains = quote(`%${token.text}%`);
  for (const col of ["title", "description", "brand", "category", "subcategory"]) {
    clauses.push(`${col}.ilike.${contains}`);
  }
  // Canonical spellings and whole alias words work without rewriting stored data.
  // Whole-word matching avoids treating ordinary partial product words as brands.
  const canonical = canonicalBrand(token.text);
  const aliasNames = BRAND_CATALOG.filter(b => b.name === canonical || brandSearchTerms(b.name).some(term => term.split(/\s+/).some(word => brandMatchKey(word) === brandMatchKey(token.text)))).map(b => b.name);
  for (const name of new Set(aliasNames)) clauses.push(`brand.ilike.${quote(exactPattern(name))}`);
  const folded = fold(token.text);
  if (folded !== token.text.toLowerCase()) {
    const foldedContains = quote(`%${folded}%`);
    for (const col of ["title", "description", "brand"]) clauses.push(`${col}.ilike.${foldedContains}`);
  }
  const vocab = vocabularyMatches(token.text);
  if (vocab.categories.length > 0) clauses.push(`category.in.(${quoteList(vocab.categories)})`);
  if (vocab.subcategories.length > 0) clauses.push(`subcategory.in.(${quoteList(vocab.subcategories)})`);
  if (token.kind === "number") clauses.push(`size.ilike.${quote(token.text)}`);
  return clauses;
}

/** Selected brands are alternatives (Zara OR Mango), matched on the brand field only. */
export function brandClauses(brands: string[], index: BrandEntry[] = []): string[] {
  const clauses: string[] = [];
  const seen = new Set<string>();
  for (const brand of brands) {
    const key = brandKey(brand);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    clauses.push(`brand.ilike.${quote(exactPattern(cleanBrand(brand)))}`);
    const variants = (index.find((b) => b.key === key)?.variants ?? []).filter(
      (v) => v.toLowerCase() !== key,
    );
    if (variants.length > 0) clauses.push(`brand.in.(${quoteList(variants)})`);
  }
  return clauses;
}

/** Selected sizes are alternatives, each matched exactly (case-insensitive). */
export function sizeClauses(sizes: string[]): string[] {
  const seen = new Set<string>();
  const clauses: string[] = [];
  for (const raw of sizes) {
    const size = raw.trim();
    const key = size.toLowerCase();
    if (!size || seen.has(key)) continue;
    seen.add(key);
    clauses.push(`size.ilike.${quote(exactPattern(size))}`);
  }
  return clauses;
}

/** Selected colors are alternatives; a listing may store two colors comma-separated. */
export function colorClauses(colors: string[]): string[] {
  const seen = new Set<string>();
  const clauses: string[] = [];
  for (const raw of colors) {
    const color = raw.trim();
    const key = color.toLowerCase();
    if (!color || seen.has(key)) continue;
    seen.add(key);
    clauses.push(`color.ilike.${quote(`%${color.replace(/[%*\\"()]/g, "")}%`)}`);
  }
  return clauses;
}

/** Femra / Meshkuj tab: that gender or unisex fashion, plus every category that has no gender. */
export function genderTabClauses(tab: "Femra" | "Meshkuj"): string[] {
  return [
    `gender.in.(${quoteList([tab, UNISEX_FASHION])})`,
    `category.not.in.(${quoteList([...GENDER_SPECIFIC_CATEGORIES])})`,
  ];
}

/* ------------------------------------------------------------------ */
/* Applying filters to a listings query                                */
/* ------------------------------------------------------------------ */

export type ListingFilterInput = {
  q?: string;
  brands?: string[];
  brandIndex?: BrandEntry[];
  categories?: string[];
  subcategories?: string[];
  /** Search also accepts the product type in the title, for listings saved before subcategories. */
  subcategoryTitleFallback?: boolean;
  equipmentOnly?: boolean;
  size?: string;
  /** Several sizes are alternatives (38 OR 39). */
  sizes?: string[];
  /** Color names stored by the sell form; several colors are alternatives. */
  colors?: string[];
  condition?: string;
  city?: string;
  gender?: string;
  /** Stored listings.gender values that are alternatives (Vajza OR Të dyja). */
  genders?: string[];
  /** Only baby sizes or baby-only product types. */
  babyOnly?: boolean;
  genderTab?: GenderTab | null;
  /**
   * Lets categories without a gender (electronics, furniture, sport, …) through the
   * Femra / Meshkuj tab. Set when the customer searched or picked a category or brand.
   */
  neutralPassesGenderTab?: boolean;
  priceMin?: string;
  priceMax?: string;
};

/**
 * Adds every selected condition to a `listings` query. All conditions are
 * applied in the database, before any limit, and combined with AND.
 */
export function applyListingFilters<T>(query: T, f: ListingFilterInput): T {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = query as any;
  for (const token of parseSearchText(f.q ?? "")) q = q.or(tokenClauses(token).join(","));
  const brands = brandClauses(f.brands ?? [], f.brandIndex);
  if (brands.length > 0) q = q.or(brands.join(","));
  if (f.categories && f.categories.length > 0) q = q.in("category", f.categories);
  // Exclude legacy apparel only within the equipment category; mixed-category
  // discovery keeps every existing clothing/footwear path unchanged.
  if (f.equipmentOnly || f.categories?.includes(SPORTS_EQUIPMENT_CATEGORY)) {
    const equipment = `or(subcategory.is.null,subcategory.in.(${quoteList(SPORTS_EQUIPMENT_TYPES)}))`;
    const apparelTerms = ["veshje", "këpuc", "kepuc", "xhaketa", "tracksuit", "t-shirt", "shorte", "leggings", "legins", "running shoes", "football boots", "sports jacket", "training clothing", "sports shorts"];
    const excludes = apparelTerms.map(term => `title.not.ilike.${quote(`%${term}%`)}`).join(",");
    q = q.or(`category.neq.${quote(SPORTS_EQUIPMENT_CATEGORY)},and(${equipment},${excludes})`);
  }
  if (f.subcategories && f.subcategories.length > 0) {
    if (f.subcategoryTitleFallback) {
      q = q.or(
        [
          `subcategory.in.(${quoteList(f.subcategories)})`,
          ...f.subcategories.map((s) => `title.ilike.${quote(`%${s.replace(/[%*\\"()]/g, "")}%`)}`),
        ].join(","),
      );
    } else {
      q = q.in("subcategory", f.subcategories);
    }
  }
  if (f.size) q = q.ilike("size", exactPattern(f.size.trim()));
  const sizes = sizeClauses(f.sizes ?? []);
  if (sizes.length > 0) q = q.or(sizes.join(","));
  const colors = colorClauses(f.colors ?? []);
  if (colors.length > 0) q = q.or(colors.join(","));
  if (f.condition) q = q.eq("condition", f.condition);
  if (f.city) q = q.eq("city", f.city);
  if (f.gender) q = q.eq("gender", f.gender);
  if (f.genders && f.genders.length > 0) q = q.in("gender", f.genders);
  if (f.babyOnly) {
    q = q.or(
      `size.in.(${quoteList([...BABY_SIZES])}),subcategory.in.(${quoteList([...BABY_SUBCATEGORIES])})`,
    );
  }
  if (f.genderTab === "Femra" || f.genderTab === "Meshkuj") {
    const genders = [f.genderTab, UNISEX_FASHION];
    if (f.neutralPassesGenderTab) q = q.or(genderTabClauses(f.genderTab).join(","));
    else q = q.in("gender", genders);
  } else if (f.genderTab === "Fëmijë") q = q.eq("category", KIDS_CATEGORY);
  if (f.priceMin && Number.isFinite(Number(f.priceMin))) q = q.gte("price", Number(f.priceMin));
  if (f.priceMax && Number.isFinite(Number(f.priceMax))) q = q.lte("price", Number(f.priceMax));
  return q as T;
}

/** Exact number of available listings matching the filters (no rows downloaded). */
export async function countListings(f: ListingFilterInput): Promise<number> {
  const base = applyListingAvailability(supabase
    .from("marketplace_listings")
    .select("id", { count: "exact", head: true }));
  const { count, error } = await applyListingFilters(base, f);
  if (error) throw error;
  return count ?? 0;
}

/* ------------------------------------------------------------------ */
/* URL helpers                                                         */
/* ------------------------------------------------------------------ */

/** URL values arrive JSON-parsed: "42" becomes a number, so accept both. */
export function searchString(value: unknown): string | undefined {
  if (typeof value === "string") return value.length > 0 ? value : undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

export function searchStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.map(searchString).filter((v): v is string => !!v);
  return out.length > 0 ? out : undefined;
}

/** Adds or removes a brand by identity, keeping the other selections. */
export function toggleBrand(selected: string[], name: string): string[] {
  const key = brandKey(name);
  return selected.some((b) => brandKey(b) === key)
    ? selected.filter((b) => brandKey(b) !== key)
    : [...selected, cleanBrand(name)];
}

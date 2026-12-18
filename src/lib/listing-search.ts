// Shared listing search + brand logic for /search and /category/$slug/$gender.
// Pure helpers are unit-tested in src/test/listing-search.test.ts.

import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_TAXONOMY } from "@/lib/category-taxonomy";

/* ------------------------------------------------------------------ */
/* Brand normalization                                                 */
/* ------------------------------------------------------------------ */

/** Trimmed brand with inner whitespace collapsed — the display form. */
export function cleanBrand(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ");
}

/** Case-insensitive identity of a brand: "ZARA", " Zara " and "zara" share one key. */
export function brandKey(raw: string | null | undefined): string {
  return cleanBrand(raw).toLowerCase();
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
    slot.entry.name = best;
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
    let score = -1;
    let rest = "";
    if (key === full) score = 3;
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
 * One light request (three short columns, no images) feeds the shortcuts,
 * the picker and the suggestions. Capped by the Data API at 1,000 rows.
 */
export const brandIndexQueryOptions = queryOptions({
  queryKey: ["brand-index"] as const,
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<BrandEntry[]> => {
    const { data, error } = await supabase
      .from("listings")
      .select("brand,gender,category")
      .eq("status", "active")
      .neq("brand", "")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    return buildBrandIndex((data ?? []) as BrandRow[]);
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
  size?: string;
  condition?: string;
  city?: string;
  gender?: string;
  genderTab?: GenderTab | null;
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
  if (f.condition) q = q.eq("condition", f.condition);
  if (f.city) q = q.eq("city", f.city);
  if (f.gender) q = q.eq("gender", f.gender);
  if (f.genderTab === "Femra" || f.genderTab === "Meshkuj") q = q.eq("gender", f.genderTab);
  else if (f.genderTab === "Fëmijë") q = q.eq("category", KIDS_CATEGORY);
  if (f.priceMin && Number.isFinite(Number(f.priceMin))) q = q.gte("price", Number(f.priceMin));
  if (f.priceMax && Number.isFinite(Number(f.priceMax))) q = q.lte("price", Number(f.priceMax));
  return q as T;
}

/** Exact number of available listings matching the filters (no rows downloaded). */
export async function countListings(f: ListingFilterInput): Promise<number> {
  const base = supabase
    .from("listings")
    .select("id", { count: "exact", head: true })
    .eq("status", "active");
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

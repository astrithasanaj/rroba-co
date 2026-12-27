// Curated brand suggestions for SELLING (create + edit listing). Independent of
// marketplace inventory: Explore's brand filters stay derived from real listings.
// These are editorial suggestions, not a sales ranking. Custom brands are always allowed.

export type BrandGroup = "fashion" | "sport" | "electronics" | "interior" | "kids" | "art";

const GROUP_BRANDS: Record<BrandGroup, readonly string[]> = {
  fashion: [
    "Zara", "H&M", "Mango", "Bershka", "Pull&Bear", "Stradivarius", "Massimo Dutti", "SHEIN", "ASOS", "Uniqlo",
    "Nike", "Adidas", "Puma", "New Balance", "Reebok", "Under Armour", "The North Face", "Columbia", "Patagonia", "Champion",
    "Converse", "Vans", "Timberland", "UGG", "Skechers", "Dr. Martens", "Birkenstock", "Salomon", "ASICS", "Jordan",
    "Tommy Hilfiger", "Calvin Klein", "Ralph Lauren", "Hugo Boss", "Lacoste", "Guess", "Levi's", "Diesel", "Michael Kors", "Armani Exchange",
    "Gucci", "Louis Vuitton", "Prada", "Chanel", "Dior", "Balenciaga", "Burberry", "Versace", "Saint Laurent", "Fendi",
    "LC Waikiki", "Koton", "DeFacto", "New Yorker", "Terranova", "Calliope", "Kiabi", "Sinsay", "Reserved", "Cropp",
    "House", "Mohito", "Mavi", "Colin's", "Penti", "Deichmann", "BOSS", "Emporio Armani", "Superdry", "Ellesse",
  ],
  sport: [
    "Nike", "Adidas", "Puma", "Under Armour", "The North Face", "Columbia", "Patagonia", "Salomon",
    "Helly Hansen", "Arc'teryx", "Decathlon", "Quechua", "Wilson", "Head", "Babolat", "Garmin", "Speedo",
    "Umbro", "Lotto", "Mammut", "Jack Wolfskin", "Merrell", "Mizuno", "HOKA", "On",
    "New Balance", "Reebok", "Champion", "ASICS",
  ],
  electronics: [
    "Apple", "Samsung", "Sony", "LG", "Xiaomi", "Huawei", "Lenovo", "HP", "Dell", "ASUS", "Acer", "Microsoft",
    "Canon", "Nikon", "JBL", "Bose", "Philips", "Panasonic", "Logitech", "Nintendo", "Google", "OnePlus",
    "Motorola", "Nokia", "DJI", "GoPro", "Beats", "Sennheiser", "Anker", "Hisense",
  ],
  interior: [
    "IKEA", "JYSK", "Zara Home", "H&M Home", "English Home", "Madame Coco", "KARE Design", "BoConcept",
    "Natuzzi", "Bellona", "İstikbal", "Doğtaş", "Enza Home", "Koçtaş", "Villeroy & Boch", "Philips",
    "Bosch", "Beko", "Gorenje", "Electrolux",
  ],
  kids: [
    "Zara Kids", "H&M Kids", "LC Waikiki", "Nike", "Adidas", "Chicco", "Cybex", "Bugaboo", "Maxi-Cosi", "Joie",
    "Stokke", "BabyBjörn", "Philips Avent", "LEGO", "Fisher-Price", "Barbie", "Disney", "Playmobil", "Pampers", "Carter's",
  ],
  art: [
    "LEGO", "Ravensburger", "Hasbro", "Mattel", "Faber-Castell", "STAEDTLER", "Winsor & Newton", "Yamaha",
    "Fender", "Casio", "Gibson", "Roland", "Pokémon", "Funko", "Cricut",
  ],
};

/** Shown as chips when the search field is empty; clothing order comes from the product brief. */
const SUGGESTED: Record<BrandGroup, readonly string[]> = {
  fashion: ["Zara", "Nike", "Adidas", "H&M", "Mango", "LC Waikiki", "Bershka", "Pull&Bear", "New Yorker", "Koton"],
  sport: GROUP_BRANDS.sport.slice(0, 10),
  electronics: GROUP_BRANDS.electronics.slice(0, 10),
  interior: GROUP_BRANDS.interior.slice(0, 10),
  kids: GROUP_BRANDS.kids.slice(0, 10),
  art: GROUP_BRANDS.art.slice(0, 10),
};

/** Common alternative spellings that the normalized name alone would not match. */
const ALIASES: Record<string, readonly string[]> = {
  "LC Waikiki": ["LCW"],
  "Louis Vuitton": ["LV"],
  "The North Face": ["North Face", "TNF"],
  "Saint Laurent": ["YSL", "Yves Saint Laurent"],
  "Calvin Klein": ["CK"],
  "Ralph Lauren": ["Polo Ralph Lauren"],
  "Dr. Martens": ["Doc Martens", "Dr Martens", "Doc Marten"],
  "Under Armour": ["Under Armor", "UA"],
  "New Balance": ["NB"],
  "Jordan": ["Air Jordan"],
  "Levi's": ["Levi Strauss"],
  "Tommy Hilfiger": ["Tommy"],
  "HOKA": ["Hoka One One"],
  "On": ["On Running"],
  "Dior": ["Christian Dior"],
  "Michael Kors": ["MK"],
  "Massimo Dutti": ["Massimo"],
  "HP": ["Hewlett Packard"],
};

/** Stored category value → suggestion group. Unknown or missing categories fall back to fashion. */
const CATEGORY_GROUP: Record<string, BrandGroup> = {
  "Veshje": "fashion",
  "Këpucë": "fashion",
  "Çanta": "fashion",
  "Aksesorë": "fashion",
  "Outdoor & sport": "sport",
  "Elektronikë & zë": "electronics",
  "Interier & mobilie": "interior",
  "Fëmijë & bebe": "kids",
  "Art & dizajn": "art",
  "Hobi": "art",
};

export const BRAND_MAX_LENGTH = 60;

const SPECIAL_LETTERS: Record<string, string> = { "ı": "i", "ø": "o", "ß": "ss", "æ": "ae", "œ": "oe", "đ": "d", "ł": "l" };

function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ıøßæœđł]/g, (ch) => SPECIAL_LETTERS[ch] ?? ch);
}

/** Display form: trimmed, inner whitespace collapsed, spelling and case untouched. */
export function cleanBrandName(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ");
}

/**
 * Identity used to compare brands: case, accents, spaces and punctuation are ignored,
 * and "&" equals "and" ("H&M" = "hm" = "H M", "Pull and Bear" = "Pull&Bear", "Levis" = "Levi's").
 */
export function brandMatchKey(raw: string | null | undefined): string {
  const folded = foldText(cleanBrandName(raw));
  const plain = folded.replace(/[^a-z0-9\u0370-\uffff]+/g, "");
  const withoutAnd = folded.replace(/\band\b|&|\+/g, " ").replace(/[^a-z0-9\u0370-\uffff]+/g, "");
  return withoutAnd || plain;
}

export type CatalogBrand = { name: string; key: string; groups: BrandGroup[]; aliasKeys: string[]; words: string[] };

function build(): CatalogBrand[] {
  const byKey = new Map<string, CatalogBrand>();
  for (const group of Object.keys(GROUP_BRANDS) as BrandGroup[]) {
    for (const name of GROUP_BRANDS[group]) {
      const key = brandMatchKey(name);
      const existing = byKey.get(key);
      if (existing) {
        if (!existing.groups.includes(group)) existing.groups.push(group);
        continue;
      }
      byKey.set(key, {
        name,
        key,
        groups: [group],
        aliasKeys: (ALIASES[name] ?? []).map(brandMatchKey),
        words: foldText(name).split(/[^a-z0-9]+/).filter(Boolean),
      });
    }
  }
  return [...byKey.values()].sort((a, b) => foldText(a.name).localeCompare(foldText(b.name)));
}

/** Every curated brand once, A–Z. */
export const BRAND_CATALOG: readonly CatalogBrand[] = build();

const BY_KEY = new Map<string, CatalogBrand>();
for (const brand of BRAND_CATALOG) {
  BY_KEY.set(brand.key, brand);
  for (const alias of brand.aliasKeys) if (!BY_KEY.has(alias)) BY_KEY.set(alias, brand);
}

export function brandGroupForCategory(category: string | null | undefined): BrandGroup {
  return CATEGORY_GROUP[category ?? ""] ?? "fashion";
}

export function brandsInGroup(group: BrandGroup): CatalogBrand[] {
  return BRAND_CATALOG.filter((b) => b.groups.includes(group));
}

export function suggestedBrands(category: string | null | undefined): string[] {
  return [...SUGGESTED[brandGroupForCategory(category)]];
}

/** The curated spelling for any way of writing a catalog brand ("nike", " NIKE ", "hm", "LCW"), else null. */
export function canonicalBrand(input: string | null | undefined): string | null {
  const key = brandMatchKey(input);
  return key ? (BY_KEY.get(key)?.name ?? null) : null;
}

export function isSameBrand(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = brandMatchKey(a);
  return ka !== "" && ka === brandMatchKey(b);
}

/** Ways of writing "no brand"; the stored representation is the existing empty value. */
const NO_BRAND_KEYS = new Set(["pamarke", "nobrand", "na", "none", "unbranded", "asnje", "skamarke"]);
export function isNoBrandText(input: string | null | undefined): boolean {
  const clean = cleanBrandName(input);
  if (clean === "" ) return false;
  return /^[-–—.]+$/.test(clean) || NO_BRAND_KEYS.has(brandMatchKey(clean));
}

/** Local, instant search: exact first, then prefix, then partial; relevant category breaks ties. */
export function searchBrands(query: string, category?: string | null): CatalogBrand[] {
  const q = brandMatchKey(query);
  if (!q) return [];
  const group = brandGroupForCategory(category);
  const scored: { brand: CatalogBrand; score: number }[] = [];
  for (const brand of BRAND_CATALOG) {
    let score = 0;
    if (brand.key === q || brand.aliasKeys.includes(q)) score = 100;
    else if (brand.key.startsWith(q)) score = 80;
    else if (q.length >= 2 && brand.aliasKeys.some((a) => a.startsWith(q))) score = 70;
    else if (brand.words.some((_, i) => i > 0 && brand.words.slice(i).join("").startsWith(q))) score = 60;
    else if (q.length >= 2 && brand.key.includes(q)) score = 40;
    // A longer custom name that begins with a curated brand ("Nike Vintage Studio") still shows that brand.
    else if (brand.key.length >= 3 && q.startsWith(brand.key)) score = 30;
    if (score > 0) scored.push({ brand, score });
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.brand.groups.includes(group)) - Number(a.brand.groups.includes(group)) ||
        a.brand.name.localeCompare(b.brand.name),
    )
    .map((s) => s.brand);
}

const URL_LIKE = /(https?:|ftp:|www\.|:\/\/|\.(com|net|org|info|biz|shop|store|online|site|xyz|ru|al|ks|mk|io|co)(\/|\b))/i;
const EMAIL_LIKE = /\S+@\S+\.\S+/;
const PHONE_LIKE = /(\+?\d[\s().-]?){7,}/;

/** A brand a seller typed themselves, cleaned; null when it cannot be accepted. */
export function validateCustomBrand(input: string | null | undefined): string | null {
  const clean = cleanBrandName(input);
  if (clean === "" || clean.length > BRAND_MAX_LENGTH) return null;
  if (/[<>{}\\`]|[\u0000-\u001f\u007f]/.test(clean)) return null;
  if (!/[\p{L}\p{N}]/u.test(clean)) return null;
  if (URL_LIKE.test(clean) || EMAIL_LIKE.test(clean) || PHONE_LIKE.test(clean)) return null;
  if (/(.)\1{5,}/u.test(clean)) return null;
  return clean;
}

export type BrandChoice =
  | { kind: "none" }
  | { kind: "catalog"; name: string }
  | { kind: "custom"; name: string }
  | { kind: "invalid" };

/** What a typed value means: no brand, a curated brand (never a duplicate spelling), a custom brand, or rejected. */
export function resolveBrandInput(input: string | null | undefined): BrandChoice {
  const clean = cleanBrandName(input);
  if (clean === "" || isNoBrandText(clean)) return { kind: "none" };
  const canonical = canonicalBrand(clean);
  if (canonical) return { kind: "catalog", name: canonical };
  const custom = validateCustomBrand(clean);
  return custom ? { kind: "custom", name: custom } : { kind: "invalid" };
}

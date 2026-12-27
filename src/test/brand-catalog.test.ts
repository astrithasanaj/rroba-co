import { describe, expect, it } from "vitest";
import {
  BRAND_CATALOG,
  brandsInGroup,
  canonicalBrand,
  resolveBrandInput,
  searchBrands,
  suggestedBrands,
} from "@/lib/brand-catalog";

const FASHION_70 = [
  "Zara", "H&M", "Mango", "Bershka", "Pull&Bear", "Stradivarius", "Massimo Dutti", "SHEIN", "ASOS", "Uniqlo",
  "Nike", "Adidas", "Puma", "New Balance", "Reebok", "Under Armour", "The North Face", "Columbia", "Patagonia", "Champion",
  "Converse", "Vans", "Timberland", "UGG", "Skechers", "Dr. Martens", "Birkenstock", "Salomon", "ASICS", "Jordan",
  "Tommy Hilfiger", "Calvin Klein", "Ralph Lauren", "Hugo Boss", "Lacoste", "Guess", "Levi's", "Diesel", "Michael Kors", "Armani Exchange",
  "Gucci", "Louis Vuitton", "Prada", "Chanel", "Dior", "Balenciaga", "Burberry", "Versace", "Saint Laurent", "Fendi",
  "LC Waikiki", "Koton", "DeFacto", "New Yorker", "Terranova", "Calliope", "Kiabi", "Sinsay", "Reserved", "Cropp",
  "House", "Mohito", "Mavi", "Colin's", "Penti", "Deichmann", "BOSS", "Emporio Armani", "Superdry", "Ellesse",
];
const names = (q: string, cat?: string) => searchBrands(q, cat).map((b) => b.name);

describe("selling brand catalog", () => {
  it("offers all 70 curated fashion brands without any listings", () => {
    const all = new Set(BRAND_CATALOG.map((b) => b.name));
    expect(FASHION_70.filter((n) => !all.has(canonicalBrand(n) ?? n))).toEqual([]);
    expect(brandsInGroup("fashion").length).toBeGreaterThanOrEqual(70);
  });

  it("lists every brand once, keeping distinct brands apart", () => {
    expect(new Set(BRAND_CATALOG.map((b) => b.key)).size).toBe(BRAND_CATALOG.length);
    for (const n of ["Zara", "Zara Home", "Zara Kids", "BOSS", "Armani Exchange", "Emporio Armani", "Philips", "Philips Avent"])
      expect(canonicalBrand(n)).toBe(n);
    expect(BRAND_CATALOG.find((b) => b.name === "LEGO")?.groups).toEqual(["kids", "art"]);
  });

  it("suggests clothing brands in the requested order and category brands elsewhere", () => {
    expect(suggestedBrands("Veshje")).toEqual(["Zara", "H&M", "Mango", "LC Waikiki", "Nike", "adidas", "Bershka", "Pull&Bear", "New Yorker", "Koton", "Reserved", "Sinsay"]);
    expect(suggestedBrands(undefined)).toContain("Zara");
    expect(suggestedBrands("Elektronikë & zë")).toContain("Apple");
    expect(suggestedBrands("Interier & mobilie")).toContain("IKEA");
    expect(suggestedBrands("Fëmijë & bebe", "Karrocë")).toContain("Cybex");
    expect(suggestedBrands("Outdoor & sport")).toContain("Helly Hansen");
    expect(suggestedBrands("Hobi")).toContain("LEGO");
  });

  it("finds brands while typing: exact, then prefix, then partial", () => {
    expect(names("Nik")[0]).toBe("Nike");
    expect(names("adi")[0]).toBe("adidas");
    expect(names("new").slice(0, 2)).toEqual(["New Balance", "New Yorker"]);
    expect(names("tom")[0]).toBe("Tommy Hilfiger");
    expect(names("cal")).toContain("Calvin Klein");
    expect(names("lc")[0]).toBe("LC Waikiki");
    expect(names("pull")[0]).toBe("Pull&Bear");
    expect(names("zara")[0]).toBe("Zara");
    expect(names("zara")).toEqual(expect.arrayContaining(["Zara Home", "Zara Kids"]));
    expect(names("on")[0]).toBe("On");
    expect(names("  ")).toEqual([]);
    expect(names("Nike Vintage Studio")).toEqual(["Nike"]);
  });

  it("understands alternative spellings, accents and punctuation", () => {
    for (const q of ["H&M", "HM", "H M", "hm", "h & m"]) expect(names(q)[0]).toBe("H&M");
    for (const q of ["Levis", "Levi's", "LEVIS"]) expect(names(q)[0]).toBe("Levi's");
    for (const q of ["Pull and Bear", "Pull&Bear", "pull & bear"]) expect(names(q)[0]).toBe("Pull&Bear");
    for (const q of ["LCW", "LC Waikiki", "lc  waikiki"]) expect(names(q)[0]).toBe("LC Waikiki");
    expect(names("North Face")[0]).toBe("The North Face");
    expect(names("LV")[0]).toBe("Louis Vuitton");
    expect(names("istikbal")[0]).toBe("İstikbal");
    expect(names("dogtas")[0]).toBe("Doğtaş");
    expect(names("babybjorn")[0]).toBe("BabyBjörn");
    expect(names("pokemon")[0]).toBe("Pokémon");
    expect(names("arcteryx")[0]).toBe("Arc'teryx");
  });

  it("never creates a duplicate of a curated brand", () => {
    for (const typed of ["nike", "NIKE", "Nike", "  Nike "]) expect(resolveBrandInput(typed)).toEqual({ kind: "catalog", name: "Nike" });
    expect(resolveBrandInput("zara")).toEqual({ kind: "catalog", name: "Zara" });
    expect(resolveBrandInput("ADIDAS")).toEqual({ kind: "catalog", name: "adidas" });
    expect(resolveBrandInput("hm")).toEqual({ kind: "catalog", name: "H&M" });
    expect(resolveBrandInput("levis")).toEqual({ kind: "catalog", name: "Levi's" });
  });

  it("accepts custom brands exactly as written", () => {
    expect(resolveBrandInput("  Arta   Fashion ")).toEqual({ kind: "custom", name: "Arta Fashion" });
    expect(resolveBrandInput("Nike Vintage Studio")).toEqual({ kind: "custom", name: "Nike Vintage Studio" });
    for (const n of ["atelier ÇIKA", "Dyqani i Lules", "O'Neill", "A.P.C.", "7 For All Mankind", "ëmbël & co"])
      expect(resolveBrandInput(n)).toEqual({ kind: "custom", name: n });
  });

  it("treats no-brand wording as no brand, never as a brand name", () => {
    for (const n of ["", "   ", "Pa markë", "pa marke", "No brand", "-", "N/A"]) expect(resolveBrandInput(n)).toEqual({ kind: "none" });
  });

  it("rejects unsafe or spam brand text", () => {
    for (const bad of [
      "<script>alert(1)</script>", "<b>Zara</b>", "https://shop.example", "www.bestdeals.com", "cheap-bags.shop",
      "me@example.com", "+383 44 123 456", "!!!", "aaaaaaaaaa", "x".repeat(61),
    ])
      expect(resolveBrandInput(bad)).toEqual({ kind: "invalid" });
  });
});

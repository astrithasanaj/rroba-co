import { describe, expect, it } from "vitest";
import { BRAND_CATALOG, PREDEFINED_BRANDS, brandMatchKey, canonicalBrand, relevantBrands, suggestedBrands, searchBrands, resolveBrandInput, recentRelevantBrands } from "@/lib/brand-catalog";
import { buildBrandIndex, brandClauses, suggestBrands, tokenClauses, parseSearchText } from "@/lib/listing-search";

describe("complete product-aware selling catalogue", () => {
  it("represents all 200 predefined slots exactly once alongside legacy brands", () => {
    expect(PREDEFINED_BRANDS).toHaveLength(200);
    expect(new Set(PREDEFINED_BRANDS.map(brandMatchKey)).size).toBe(200);
    expect(PREDEFINED_BRANDS.filter(name => canonicalBrand(name) !== name)).toEqual([]);
    expect(new Set(BRAND_CATALOG.map(b => b.key)).size).toBe(BRAND_CATALOG.length);
    for (const name of ["Kiabi", "Deichmann", "Armani Exchange", "Quechua", "BabyBjörn", "Pokémon"]) expect(canonicalBrand(name)).toBe(name);
  });
  it.each([
    ["Veshje", "Xhaketa", "Femra", ["Zara", "Mango", "H&M", "LC Waikiki"]],
    ["Veshje", "Xhaketa", "Meshkuj", ["BOSS", "Lacoste", "Tommy Hilfiger"]],
    ["Këpucë", "Sportet", "Femra", ["Nike", "adidas", "New Balance"]],
    ["Çanta", "Çanta dore", "Femra", ["Gucci", "Prada", "Louis Vuitton"]],
    ["Aksesorë", "Ora", "Meshkuj", ["Rolex", "Omega", "Tissot"]],
    ["Aksesorë", "Bizhuteri", "Femra", ["Pandora", "Swarovski", "Cartier"]],
    ["Fëmijë & bebe", "Veshje", "Vajza", ["Zara Kids", "H&M Kids", "Name It", "Next"]],
    ["Fëmijë & bebe", "Karrocë", "Të dyja", ["Cybex", "Bugaboo", "Chicco"]],
    ["Elektronikë & zë", "Telefona", "", ["Apple", "Samsung", "Xiaomi", "Huawei"]],
    ["Elektronikë & zë", "Kompjuterë", "", ["Apple", "Lenovo", "HP", "Dell"]],
    ["Elektronikë & zë", "Audio", "", ["Sony", "JBL", "Bose", "Philips"]],
    ["Interier & mobilie", "Mobilje", "", ["IKEA", "JYSK", "Bellona"]],
    ["Interier & mobilie", "Dekor", "", ["Zara Home", "H&M Home"]],
    ["Interier & mobilie", "Kuzhinë", "", ["Bosch", "Siemens", "Electrolux", "Dyson"]],
  ])("recommends the requested brands for %s/%s/%s", (category, subcategory, gender, expected) => {
    const context = { category: category as string, subcategory: subcategory as string, gender: gender as string };
    expect(suggestedBrands(context.category, context.subcategory, context.gender)).toEqual(expect.arrayContaining(expected as string[]));
    expect(relevantBrands(context).map(b => b.name)).toEqual(expect.arrayContaining(expected as string[]));
  });
  it("keeps category recommendations distinct while search finds zero-inventory brands globally", () => {
    expect(suggestedBrands("Elektronikë & zë", "Telefona")).not.toContain("Zara");
    expect(relevantBrands({ category: "Elektronikë & zë", subcategory: "Telefona" }).map(b => b.name)).not.toContain("IKEA");
    expect(searchBrands("Rolex", "Elektronikë & zë", "Telefona")[0]?.name).toBe("Rolex");
    expect(suggestedBrands("Veshje", "Xhaketa", "Femra")).not.toEqual(suggestedBrands("Veshje", "Xhaketa", "Meshkuj"));
    expect(relevantBrands({ category: "Fëmijë & bebe", subcategory: "Veshje" }).map(b => b.name)).not.toContain("Bugaboo");
  });
  it.each([["ADIDAS", "adidas"], ["H & M", "H&M"], ["HM", "H&M"], ["LV", "Louis Vuitton"], ["D&G", "Dolce & Gabbana"], ["LCWAIKIKI", "LC Waikiki"], ["Hermes", "Hermès"], ["NEXT Baby", "Next"], ["Waikiki Kids", "LCW Kids"]])("avoids a duplicate custom brand for %s", (input, name) => {
    expect(resolveBrandInput(input)).toEqual({ kind: "catalog", name });
    expect(searchBrands(input).map(b => b.name)).toContain(name);
  });
  it("offers BOSS and HUGO for Hugo Boss without a third manufacturer", () => {
    expect(searchBrands("Hugo Boss").map(b => b.name)).toEqual(expect.arrayContaining(["BOSS", "HUGO"]));
    expect(BRAND_CATALOG.some(b => b.name === "Hugo Boss")).toBe(false);
  });
  it("retains custom and no-brand values", () => {
    expect(resolveBrandInput(" Arbër  Fashion ")).toEqual({ kind: "custom", name: "Arbër Fashion" });
    expect(resolveBrandInput("Pa markë")).toEqual({ kind: "none" });
  });
  it("deduplicates up to five relevant persisted recent choices, excluding unrelated products", () => {
    const row = (brand: string, category = "Elektronikë & zë", subcategory = "Telefona") => ({ brand, category, subcategory, gender: "" });
    expect(recentRelevantBrands([row("Zara", "Veshje", "Xhaketa"), row("apple"), row("Apple"), row("Samsung"), row("Arbër Mobile"), row("Xiaomi"), row("Huawei"), row("Google")], { category: "Elektronikë & zë", subcategory: "Telefona" })).toEqual(["Apple", "Samsung", "Arbër Mobile", "Xiaomi", "Huawei"]);
  });
});
describe("inventory-only shopping aliases", () => {
  it("finds canonical brand fields from alias words while preserving ordinary text alternatives", () => {
    expect(tokenClauses({ text: "LV", kind: "text" })).toContain('brand.ilike."Louis Vuitton"');
    for (const token of parseSearchText("Hugo Boss")) {
      expect(tokenClauses(token)).toContain('brand.ilike."BOSS"');
      expect(tokenClauses(token)).toContain('brand.ilike."HUGO"');
    }
    expect(tokenClauses({ text: "HM", kind: "text" })).toContain('brand.ilike."H&M"');
    expect(tokenClauses({ text: "LV", kind: "text" })).toContain('title.ilike."%LV%"');
  });
  it("merges equivalent stored brands without touching rows or creating zero-count brands", () => {
    const index = buildBrandIndex([{ brand: "HM" }, { brand: "H & M" }, { brand: "H&M" }, { brand: "Hermes" }, { brand: "Hermès" }, { brand: "Zara Home" }]);
    expect(index.find(b => b.name === "H&M")?.count).toBe(3);
    expect(index.find(b => b.name === "Hermès")?.count).toBe(2);
    expect(index.some(b => b.name === "Rolex")).toBe(false);
    expect(brandClauses(["H&M"], index).join()).toContain('"HM"');
    expect(brandClauses(["H&M"], index).join()).toContain('"H & M"');
  });
  it("finds aliases among available brands only", () => {
    const index = buildBrandIndex([{ brand: "Louis Vuitton" }, { brand: "BOSS" }, { brand: "HUGO" }]);
    expect(suggestBrands(index, "LV", []).map(b => b.brand.name)).toEqual(["Louis Vuitton"]);
    expect(suggestBrands(index, "Hugo Boss", []).map(b => b.brand.name)).toEqual(expect.arrayContaining(["BOSS", "HUGO"]));
    expect(suggestBrands(index, "Rolex", [])).toEqual([]);
    expect(suggestBrands(buildBrandIndex([{ brand: "H&M" }]), "HM", []).map(b => b.brand.name)).toEqual(["H&M"]);
  });
});

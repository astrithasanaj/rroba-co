import { describe, expect, it } from "vitest";
import {
  brandClauses,
  colorClauses,
  buildBrandIndex,
  parseSearchText,
  suggestBrands,
  tokenClauses,
  toggleBrand,
  topBrands,
  vocabularyMatches,
} from "@/lib/listing-search";

describe("brand normalization", () => {
  it("treats ZARA, Zara, zara and ' Zara ' as one brand and keeps a proper spelling", () => {
    const index = buildBrandIndex([
      { brand: "ZARA" },
      { brand: "Zara" },
      { brand: "zara" },
      { brand: " Zara " },
    ]);
    expect(index).toHaveLength(1);
    expect(index[0]?.name).toBe("Zara");
    expect(index[0]?.count).toBe(4);
  });

  it("does not merge genuinely different brands such as Zara and Zara Home", () => {
    const index = buildBrandIndex([{ brand: "Zara" }, { brand: "Zara Home" }]);
    expect(index.map((b) => b.name).sort()).toEqual(["Zara", "Zara Home"]);
  });

  it("shows no empty placeholders: one brand in, one brand out, none in, none out", () => {
    expect(topBrands(buildBrandIndex([{ brand: "Zara" }, { brand: "" }, { brand: null }]), null, [])).toHaveLength(1);
    expect(topBrands(buildBrandIndex([]), null, [])).toHaveLength(0);
  });

  it("puts the brands with the largest inventory first, at most four", () => {
    const rows = [
      ...Array(3).fill({ brand: "Nike" }),
      ...Array(5).fill({ brand: "Zara" }),
      { brand: "Mango" },
      { brand: "H&M" },
      { brand: "Bershka" },
    ];
    const top = topBrands(buildBrandIndex(rows), null, []);
    expect(top).toHaveLength(4);
    expect(top.slice(0, 2).map((b) => b.name)).toEqual(["Zara", "Nike"]);
  });
});

describe("multiple brands", () => {
  it("combines selected brands as alternatives (Zara OR Mango), on the brand field only", () => {
    const clauses = brandClauses(["Zara", "Mango"]);
    expect(clauses).toEqual(['brand.ilike."Zara"', 'brand.ilike."Mango"']);
    expect(clauses.join(",")).not.toMatch(/description|title/);
  });

  it("toggling one brand keeps the others", () => {
    expect(toggleBrand(["Zara", "Mango"], "zara")).toEqual(["Mango"]);
    expect(toggleBrand(["Zara"], "Mango")).toEqual(["Zara", "Mango"]);
  });
});

describe("free-text search", () => {
  it("reads L in 'Zara L' as a size, and never a letter inside a word", () => {
    expect(parseSearchText("Zara L").map((t) => t.kind)).toEqual(["text", "size"]);
    expect(parseSearchText("Levis").map((t) => t.kind)).toEqual(["text"]);
    expect(tokenClauses({ text: "L", kind: "size" })).toContain('size.ilike."L"');
  });

  it("finds a listing by product type and brand, in any word order", () => {
    for (const text of ["Xhaketa Zara", "Zara Xhaketa"]) {
      const all = parseSearchText(text).map((t) => tokenClauses(t).join(","));
      expect(all).toHaveLength(2);
      expect(all.some((c) => c.includes('brand.ilike."%Zara%"'))).toBe(true);
      expect(all.some((c) => c.includes('subcategory.ilike."%Xhaketa%"'))).toBe(true);
    }
  });

  it("recognises category words typed without ë or ç", () => {
    expect(vocabularyMatches("kepuce").categories).toContain("Këpucë");
    expect(vocabularyMatches("canta").categories).toContain("Çanta");
  });
});

describe("brand suggestions", () => {
  const index = buildBrandIndex([{ brand: "Zara" }, { brand: "Apple" }]);

  it("suggests Zara for 'za'", () => {
    expect(suggestBrands(index, "za", []).map((s) => s.brand.name)).toEqual(["Zara"]);
  });

  it("keeps the other words when the brand is taken out of the text", () => {
    const [s] = suggestBrands(index, "xhaketa zara", []);
    expect(s?.brand.name).toBe("Zara");
    expect(s?.rest).toBe("xhaketa");
  });
});

describe("color filter", () => {
  it("keeps selected colors as alternatives and matches stored multi-color values", () => {
    expect(colorClauses(["Blu", "E kuqe", "Blu"])).toEqual([
      'color.ilike."%Blu%"',
      'color.ilike."%E kuqe%"',
    ]);
  });
});

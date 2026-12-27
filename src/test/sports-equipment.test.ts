import { describe, expect, it } from "vitest";
import { CATEGORY_TAXONOMY, SPORTS_EQUIPMENT_TYPES, SPORTS_EQUIPMENT_CATEGORY } from "@/lib/category-taxonomy";
import { HOME_CATEGORIES } from "@/lib/categories";
import { getSellSubcategories, sellLeafSelections } from "@/lib/sell-categories";
import { applyListingFilters } from "@/lib/listing-search";
import { resolveSizeKind } from "@/components/marketplace/SizePickerSheet";
import { SHORTCUTS, refineOptions } from "@/lib/explore-shortcuts";

describe("sports equipment correction", () => {
  it("retains the category identity and original second Home position", () => {
    expect(HOME_CATEGORIES[1]?.key).toBe("outdoor");
    expect(CATEGORY_TAXONOMY.filter(n => n.key === "outdoor")).toHaveLength(1);
    expect(CATEGORY_TAXONOMY.find(n => n.key === "outdoor")?.categories).toEqual(["Outdoor & sport"]);
    expect(HOME_CATEGORIES[1]?.label).toBe("Sport & pajisje");
  });
  it("offers only existing equipment subcategories in navigation and creation", () => {
    expect(CATEGORY_TAXONOMY.find(n => n.key === "outdoor")?.groups.map(g => g.label)).toEqual(SPORTS_EQUIPMENT_TYPES);
    expect(getSellSubcategories(SPORTS_EQUIPMENT_CATEGORY, "")).toEqual(["Bicikletë", "Kampim", "Ski & dëborë", "Fitness", "Të tjera"]);
  });
  it("preserves women's and men's sportswear and footwear under clothing categories", () => {
    for (const gender of ["Femra", "Meshkuj"]) {
      expect(getSellSubcategories("Veshje", gender)).toContain("Veshje sportive");
      expect(getSellSubcategories("Këpucë", gender)).toContain("Sportet");
    }
    expect(SHORTCUTS.sport.categories).toEqual(["Veshje", "Këpucë"]);
    expect(refineOptions(SHORTCUTS.sport, []).map(o => o.key)).toEqual(["mode::Veshje sportive", "mode::Sportet"]);
  });
  it("retains children's clothing and footwear without adult assignments", () => {
    const kids = sellLeafSelections().filter(s => s.mainKey === "femije");
    expect(kids.some(s => s.subcategory === "Veshje")).toBe(true);
    expect(kids.some(s => s.subcategory === "Këpucë")).toBe(true);
    expect(kids.every(s => s.category === "Fëmijë & bebe" && !["Femra", "Meshkuj"].includes(s.gender))).toBe(true);
  });
  it("does not give fitness equipment clothing sizes", () => {
    for (const subcategory of SPORTS_EQUIPMENT_TYPES) expect(resolveSizeKind(SPORTS_EQUIPMENT_CATEGORY, "", subcategory)).toBe("none");
    expect(resolveSizeKind("Veshje", "Femra", "Veshje sportive")).toBe("clothing-femra");
    expect(resolveSizeKind("Këpucë", "Meshkuj", "Sportet")).toBe("shoes-meshkuj");
  });
  it("applies equipment exclusions before pagination without changing unrelated queries", () => {
    const calls: unknown[][] = [];
    const query = { in: (...args: unknown[]) => { calls.push(["in", ...args]); return query; }, or: (...args: unknown[]) => { calls.push(["or", ...args]); return query; } };
    applyListingFilters(query, { categories: [SPORTS_EQUIPMENT_CATEGORY] });
    expect(calls[0]).toEqual(["in", "category", [SPORTS_EQUIPMENT_CATEGORY]]);
    expect(String(calls[1]?.[1])).toContain('subcategory.in.("Bicikletë","Kampim","Ski & dëborë","Fitness","Të tjera")');
    expect(String(calls[1]?.[1])).not.toContain("Veshje sportive");
    calls.length = 0;
    applyListingFilters(query, { categories: ["Veshje"] });
    expect(calls).toEqual([["in", "category", ["Veshje"]]]);
  });
});

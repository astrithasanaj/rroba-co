import { describe, expect, it } from "vitest";
import {
  SELL_MAIN_CATEGORIES,
  getSellSubcategories,
  searchSellCategories,
  sellLeafSelections,
} from "@/lib/sell-categories";
import { CATEGORY_TAXONOMY } from "@/lib/category-taxonomy";
import { createDetailErrors, createPriceValid } from "@/lib/create-listing-validation";
import { applyListingFilters } from "@/lib/listing-search";
import { resolveSizeKind } from "@/components/marketplace/SizePickerSheet";
describe("Create Listing categories", () => {
  it("preserves the seven main categories in the required order", () =>
    expect(SELL_MAIN_CATEGORIES.map((n) => n.key)).toEqual([
      "mode",
      "outdoor",
      "interior",
      "femije",
      "art",
      "elektronik",
      "hobi",
    ]));
  it("finds both existing jacket paths with partial accent-insensitive search", () => {
    const results = searchSellCategories("  XHAKET  ", (v) => v);
    expect(results).toEqual(
      expect.arrayContaining([
        { mainKey: "mode", category: "Veshje", gender: "Femra", subcategory: "Xhaketa" },
        { mainKey: "mode", category: "Veshje", gender: "Meshkuj", subcategory: "Xhaketa" },
      ]),
    );
    expect(searchSellCategories("kepuce", (v) => v).some((r) => r.category === "Këpucë")).toBe(
      true,
    );
  });
  it("uses translated paths for category search", () =>
    expect(
      searchSellCategories("jacket", (v) => (v === "Xhaketa" ? "Jackets" : v)).every(
        (r) => r.subcategory === "Xhaketa",
      ),
    ).toBe(true));
  it("keeps every leaf mapped to an existing stored category", () => {
    const stored = CATEGORY_TAXONOMY.flatMap((n) => n.categories);
    for (const leaf of sellLeafSelections()) {
      expect(stored).toContain(leaf.category);
      expect(getSellSubcategories(leaf.category, leaf.gender)).toContain(leaf.subcategory);
    }
  });
  it("preserves the existing men's formal shoe option", () =>
    expect(getSellSubcategories("Këpucë", "Meshkuj")).toContain("Elegante"));
  it("does not offer fashion sizes for neutral products", () =>
    expect(resolveSizeKind("Interier & mobilie", "", "Mobilje")).toBe("none"));
  it("keeps children's shoe sizing separate", () =>
    expect(resolveSizeKind("Fëmijë & bebe", "Vajza", "Këpucë")).toBe("shoes-kids"));
  it("produces a category discoverable through the existing Explore filter", () => {
    const selection = searchSellCategories("xhaket", (v) => v).find((v) => v.gender === "Femra")!;
    const calls: string[][] = [];
    const query = {
      or: (clause: string) => {
        calls.push(["or", clause]);
        return query;
      },
      eq: (key: string, value: string) => {
        calls.push(["eq", key, value]);
        return query;
      },
      in: (key: string, values: string[]) => {
        calls.push(["in", key, ...values]);
        return query;
      },
    };
    applyListingFilters(query as never, {
      categories: ["Veshje"],
      subcategories: ["Xhaketa"],
      genders: ["Femra"],
    });
    expect(calls.flat().join(" ")).toContain(selection.subcategory);
  });
});
describe("Create Listing step validation", () => {
  const valid = {
    category: "Veshje",
    subcategory: "Xhaketa",
    condition: "I ri",
    title: "Jacket",
    size: "L",
    sizeRequired: true,
  };
  it("requires title, category, subcategory, condition and category-specific size", () =>
    expect(
      createDetailErrors({ ...valid, title: " ", subcategory: "", condition: "", size: "" }),
    ).toEqual(["title", "category", "size", "condition"]));
  it("allows no size on products that do not require one", () =>
    expect(
      createDetailErrors({
        ...valid,
        category: "Interier & mobilie",
        subcategory: "Mobilje",
        size: "",
        sizeRequired: false,
      }),
    ).toEqual([]));
  it("does not require optional brand, colors or description", () =>
    expect(createDetailErrors(valid)).toEqual([]));
  it("preserves zero and comma-decimal prices, rejects blank, negative and invalid prices", () => {
    expect(createPriceValid("0")).toBe(true);
    expect(createPriceValid("12,50")).toBe(true);
    for (const value of ["", " ", "-1", "oops", "Infinity"])
      expect(createPriceValid(value)).toBe(false);
  });
});

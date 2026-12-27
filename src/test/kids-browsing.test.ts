import { describe, expect, it } from "vitest";
import { isKidsBrowse, kidsFilterInput, kidsSelection, kidsShortcut, KIDS_NODE } from "@/lib/kids-browsing";
import { SHORTCUTS, sizeGroupsFor } from "@/lib/explore-shortcuts";
import { applyListingFilters } from "@/lib/listing-search";
import { applyListingAvailability } from "@/lib/listing-availability";

class Query {
  calls: [string, string, unknown][] = [];
  eq(column: string, value: unknown) { this.calls.push(["eq", column, value]); return this; }
  in(column: string, value: unknown) { this.calls.push(["in", column, value]); return this; }
  gt(column: string, value: unknown) { this.calls.push(["gt", column, value]); return this; }
  or(value: string) { this.calls.push(["or", "", value]); return this; }
  limit(value: number) { this.calls.push(["limit", "", value]); return this; }
}

describe("dedicated children’s browsing", () => {
  it("recognizes main, legacy and descendant links, without claiming adult categories", () => {
    expect(isKidsBrowse({ cats: ["femije"] })).toBe(true);
    expect(isKidsBrowse({ category: "Fëmijë & bebe" })).toBe(true);
    expect(isKidsBrowse({ sc: "bebe" })).toBe(true);
    expect(isKidsBrowse({ subs: ["femije::Lodra"] })).toBe(true);
    expect(isKidsBrowse({ cats: ["mode"], sc: "veshje" })).toBe(false);
    expect(isKidsBrowse({ cats: ["outdoor"] })).toBe(false);
    expect(isKidsBrowse({})).toBe(false);
  });
  it("enforces children’s category in the query before limits despite adult filters", () => {
    const input = kidsFilterInput({ q: "Nike", categories: ["Veshje"], genderTab: "Femra", gender: "Femra" }, kidsSelection(), null);
    const query = applyListingFilters(applyListingAvailability(new Query()), input).limit(60);
    expect(query.calls).toContainEqual(["in", "category", ["Fëmijë & bebe"]]);
    expect(query.calls).toContainEqual(["eq", "category", "Fëmijë & bebe"]);
    expect(query.calls).toContainEqual(["eq", "status", "active"]);
    expect(query.calls).toContainEqual(["eq", "sold", false]);
    expect(query.calls).toContainEqual(["gt", "expires_at", "now"]);
    expect(query.calls.at(-1)).toEqual(["limit", "", 60]);
    expect(query.calls).not.toContainEqual(["eq", "gender", "Femra"]);
  });
  it("keeps category scope with no filters and every non-clothing descendant", () => {
    const input = kidsFilterInput({}, kidsSelection(), null);
    expect(input.categories).toEqual(KIDS_NODE.categories);
    expect(input.subcategories).toEqual([]);
    expect(KIDS_NODE.groups.find(group => group.label === "Vajza")?.children).toContain("Lodra");
  });
  it("restricts girls and boys to applicable stored genders including shared products", () => {
    expect(kidsFilterInput({}, kidsSelection(), SHORTCUTS.vajza).genders).toEqual(["Vajza", "Të dyja"]);
    expect(kidsFilterInput({}, kidsSelection(), SHORTCUTS.djem).genders).toEqual(["Djem", "Të dyja"]);
  });
  it("keeps existing baby eligibility and removes adult clothing sizes", () => {
    const input = kidsFilterInput({ sizes: ["M", "0-3 muj", "3-4 vjeç"] }, kidsSelection(), SHORTCUTS.bebe);
    expect(input.babyOnly).toBe(true);
    expect(input.sizes).toEqual(["0-3 muj"]);
  });
  it("uses shoe sizes for shoes and no clothing sizes for toys", () => {
    expect(kidsFilterInput({ sizes: ["3-4 vjeç", "20"] }, kidsSelection(["femije::Këpucë"]), SHORTCUTS.vajza).sizes).toEqual(["20"]);
    expect(kidsFilterInput({ sizes: ["3-4 vjeç"] }, kidsSelection(["femije::Lodra"]), SHORTCUTS.vajza).sizes).toEqual([]);
    expect(sizeGroupsFor("Fëmijë", SHORTCUTS.vajza, ["Lodra"])).toEqual([]);
  });
  it("can reset a selected subgroup to all children without losing category scope", () => {
    const input = kidsFilterInput({}, kidsSelection(), null);
    expect(input.genders).toBeUndefined();
    expect(input.babyOnly).toBe(false);
    expect(input.categories).toEqual(["Fëmijë & bebe"]);
  });
  it("preserves group identity in full-filter category selection and excludes foreign types", () => {
    const selection = kidsSelection(["femije::Djem", "femije::Lodra", "mode::Xhaketa"]);
    expect(kidsShortcut({ subs: [...selection.subcategories] })?.id).toBe("djem");
    const input = kidsFilterInput({}, selection, SHORTCUTS.vajza);
    expect(input.genders).toEqual(["Djem", "Të dyja"]);
    expect(input.subcategories).toEqual(["Lodra"]);
    expect(input.subcategoryTitleFallback).toBe(false);
  });
});

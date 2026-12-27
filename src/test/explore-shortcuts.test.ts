import { describe, expect, it } from "vitest";
import { CATEGORY_TAXONOMY } from "@/lib/category-taxonomy";
import {
  OTHER_NODES,
  SHORTCUTS,
  activeShortcut,
  keepCompatibleSizes,
  refineOptions,
  shortcutsForTab,
  sizeGroupsFor,
} from "@/lib/explore-shortcuts";
import { genderTabClauses, sizeClauses } from "@/lib/listing-search";

describe("category shortcuts", () => {
  it("shows six shortcuts for women and men and three for children", () => {
    expect(shortcutsForTab("Femra")).toEqual(["veshje", "kepuce", "canta", "aksesore", "sport", "tjera"]);
    expect(shortcutsForTab("Meshkuj")).toEqual(shortcutsForTab("Femra"));
    expect(shortcutsForTab("Fëmijë")).toEqual(["vajza", "djem", "bebe"]);
  });

  it("points every shortcut at stored category values only", () => {
    const stored = new Set(CATEGORY_TAXONOMY.flatMap((n) => n.categories));
    for (const shortcut of Object.values(SHORTCUTS)) {
      expect(shortcut.categories.length).toBeGreaterThan(0);
      for (const category of shortcut.categories) expect(stored.has(category)).toBe(true);
    }
    expect(SHORTCUTS.kepuce.categories).toEqual(["Këpucë"]);
    expect(SHORTCUTS.sport.categories).toEqual(["Veshje", "Këpucë"]);
  });

  it("keeps every stored category reachable from the women's and children's photos", () => {
    const reachable = new Set(
      [...shortcutsForTab("Femra"), ...shortcutsForTab("Fëmijë")].flatMap(
        (id) => SHORTCUTS[id].categories,
      ),
    );
    for (const node of CATEGORY_TAXONOMY) {
      for (const category of node.categories) expect(reachable.has(category) || node.key === "outdoor").toBe(true);
    }
  });

  it("puts Interier, Art, Elektronikë and Hobi under Të tjera", () => {
    expect(OTHER_NODES.map((n) => n.key)).toEqual(["interior", "art", "elektronik", "hobi"]);
    expect(refineOptions(SHORTCUTS.tjera, []).map((o) => o.label)).toEqual([
      "Interier & mobilie",
      "Art & dizajn",
      "Elektronikë & zë",
      "Hobi",
    ]);
    const hobi = refineOptions(SHORTCUTS.tjera, ["hobi"]);
    expect(hobi[0]).toEqual({ key: "hobi", label: "Hobi", kind: "category" });
    expect(hobi.map((o) => o.key)).toContain("hobi::Libra");
  });

  it("offers the existing product types under a shortcut", () => {
    expect(refineOptions(SHORTCUTS.kepuce, []).map((o) => o.key)).toContain("mode::Sandale");
    expect(refineOptions(SHORTCUTS.sport, []).map((o) => o.key)).toContain("mode::Veshje sportive");
    expect(refineOptions(SHORTCUTS.vajza, []).map((o) => o.label)).toEqual([
      "Veshje", "Këpucë", "Lodra", "Karrocë", "Aksesorë bebeje", "Të tjera",
    ]);
  });

  it("ignores a children's shortcut on an adult tab", () => {
    expect(activeShortcut("Femra", "vajza")).toBeNull();
    expect(activeShortcut("Fëmijë", "vajza")?.genders).toEqual(["Vajza", "Të dyja"]);
  });
});

describe("size filter", () => {
  it("offers shoe sizes for shoes and letter sizes for clothing, never mixed", () => {
    const shoes = sizeGroupsFor("Femra", SHORTCUTS.kepuce, []);
    expect(shoes.map((g) => g.id)).toEqual(["shoes"]);
    expect(shoes[0]?.options).toContain("38");
    expect(shoes[0]?.options).not.toContain("M");
    const clothing = sizeGroupsFor("Meshkuj", SHORTCUTS.veshje, []);
    expect(clothing.map((g) => g.id)).toEqual(["clothing"]);
    expect(clothing[0]?.options).toContain("XL");
  });

  it("uses men's shoe sizes on the men's tab", () => {
    expect(sizeGroupsFor("Meshkuj", SHORTCUTS.kepuce, [])[0]?.options).toContain("46");
    expect(sizeGroupsFor("Femra", SHORTCUTS.kepuce, [])[0]?.options).not.toContain("46");
  });

  it("uses children's sizes on the children's tab", () => {
    const groups = sizeGroupsFor("Fëmijë", null, []);
    expect(groups.map((g) => g.id)).toEqual(["clothing", "shoes"]);
    expect(groups[0]?.options).toContain("3-4 vjeç");
    expect(sizeGroupsFor("Fëmijë", SHORTCUTS.vajza, ["Këpucë"]).map((g) => g.id)).toEqual(["shoes"]);
  });

  it("has no size filter before a gender or category is selected", () => {
    expect(sizeGroupsFor(null, null, [])).toEqual([]);
  });

  it("has no size filter for bags, accessories and Të tjera", () => {
    expect(sizeGroupsFor("Femra", SHORTCUTS.canta, [])).toEqual([]);
    expect(sizeGroupsFor("Femra", SHORTCUTS.aksesore, [])).toEqual([]);
    expect(sizeGroupsFor("Meshkuj", SHORTCUTS.tjera, [])).toEqual([]);
  });

  it("drops sizes that do not exist for the new selection", () => {
    const shoes = sizeGroupsFor("Femra", SHORTCUTS.kepuce, []);
    expect(keepCompatibleSizes(["M", "38"], shoes)).toEqual(["38"]);
  });

  it("treats several sizes as alternatives", () => {
    expect(sizeClauses(["38", "39", "38"])).toEqual(['size.ilike."38"', 'size.ilike."39"']);
  });
});

describe("gender tab", () => {
  it("lets categories without a gender through when the customer searched", () => {
    const clauses = genderTabClauses("Femra");
    expect(clauses[0]).toBe('gender.in.("Femra","Uniseks")');
    expect(clauses[1]).toBe('category.not.in.("Veshje","Këpucë","Aksesorë","Çanta")');
  });
});

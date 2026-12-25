import { describe, expect, it } from "vitest";
import {
  emptyHistory,
  engagementStrength,
  rankRecommendations,
  similarity,
  sizeContext,
  timeDecay,
  stableOrganicSnapshot,
  normalizeInterest,
} from "../lib/recommendation-ranking";
import { structuredSearchIntent, isSafeMarketplaceIntent } from "../lib/recommendation-intent";
import { RECOMMENDATION_CONFIG as C } from "../lib/recommendation-config";
import { INVENTORY, NOW, PROFILES, fixture, profile, signal } from "./recommendation-fixtures";
import { mergeHomeFeed } from "../lib/home-feed";
describe("For-you recommendation rules", () => {
  it("rejects personal identifiers even when a selected brand contains them", () => {
    expect(isSafeMarketplaceIntent({ brand: "person@example.com" })).toBe(false);
    expect(isSafeMarketplaceIntent({ brand: "+38344123456" })).toBe(false);
    expect(isSafeMarketplaceIntent({ category: "Këpucë", brand: "Adidas", size: "42.5" })).toBe(true);
  });
  it("centralizes the seven requested weights and disables undisclosed collection", () => {
    expect(C.weights).toEqual({
      saves: 0.25,
      likes: 0.2,
      search: 0.2,
      views: 0.15,
      explicit: 0.1,
      freshness: 0.05,
      popularity: 0.05,
    });
    expect(Object.values(C.weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(C.collectBehavior).toBe(false);
  });
  for (const n of [0, 1, 2, 5, 20, 60, 64, 280])
    it(`keeps limited inventory discoverable (${n})`, () => {
      const rows = Array.from({ length: n }, (_, i) => ({ ...fixture(i), id: `id-${i}` }));
      const ranked = rankRecommendations(rows, emptyHistory(), {}, NOW).items;
      expect(ranked).toHaveLength(Math.min(n, 60));
      expect(new Set(ranked.map((l) => l.id)).size).toBe(ranked.length);
    });
  for (const [name, category] of [
    ["women", "Veshje"],
    ["sneakers", "Këpucë"],
    ["furniture", "Interier & mobilie"],
    ["children", "Fëmijë & bebe"],
  ] as const)
    it(`personalizes ${name} without erasing variety`, () => {
      const result = rankRecommendations(INVENTORY, PROFILES[name]!, {}, NOW);
      expect(result.items[0]?.category).toBe(category);
      expect(
        result.items.slice(0, 8).filter((l) => l.category === category).length,
      ).toBeGreaterThanOrEqual(4);
      expect(new Set(result.items.slice(0, 20).map((l) => l.category)).size).toBeGreaterThan(1);
    });
  it("different accounts get meaningfully different rankings", () => {
    expect(
      rankRecommendations(INVENTORY, profile(0), {}, NOW)
        .items.slice(0, 5)
        .map((l) => l.id),
    ).not.toEqual(
      rankRecommendations(INVENTORY, profile(2), {}, NOW)
        .items.slice(0, 5)
        .map((l) => l.id),
    );
  });
  it("keeps all eight stored category values in a varied cold start", () => {
    expect(
      new Set(rankRecommendations(INVENTORY, emptyHistory(), {}, NOW).items.map((l) => l.category))
        .size,
    ).toBe(8);
  });
  for (const key of ["saves", "likes", "search", "views", "explicit"] as const)
    it(`${key} independently contributes`, () => {
      const h = emptyHistory();
      h[key] = INVENTORY.slice(16, 22).map((l) => signal(l));
      expect(rankRecommendations(INVENTORY, h, {}, NOW).items[0]?.category).toBe(
        "Interier & mobilie",
      );
    });
  it("removing saves or likes removes only that source", () => {
    const h = profile(0);
    h.likes = INVENTORY.slice(16, 22).map((l) => signal(l));
    h.saves = [];
    expect(rankRecommendations(INVENTORY, h, {}, NOW).items[0]?.category).toBe(
      "Interier & mobilie",
    );
    expect(h.likes).toHaveLength(6);
  });
  it("limited history has limited confidence", () => {
    expect(
      rankRecommendations(INVENTORY, { ...emptyHistory(), views: [signal(INVENTORY[0]!)] }, {}, NOW)
        .confidence,
    ).toBeCloseTo(1 / 6);
  });
  it("duplicate refreshes cannot inflate confidence or score", () => {
    const one = { ...emptyHistory(), views: [signal(INVENTORY[0]!)] };
    const many = { ...emptyHistory(), views: Array(100).fill(signal(INVENTORY[0]!)) };
    expect(rankRecommendations(INVENTORY, one, {}, NOW).details).toEqual(
      rankRecommendations(INVENTORY, many, {}, NOW).details,
    );
  });
  it("new interests beat 20-day-old interests and 30-day browsing expires", () => {
    const h = emptyHistory();
    h.search = [
      ...INVENTORY.slice(0, 3).map((l) => signal(l, 20)),
      ...INVENTORY.slice(16, 19).map((l) => signal(l)),
    ];
    expect(rankRecommendations(INVENTORY, h, {}, NOW).items[0]?.category).toBe(
      "Interier & mobilie",
    );
    expect(timeDecay(new Date(NOW - 30 * 86400000).toISOString(), NOW)).toBe(0);
  });
  it("active existing saves retain modest longer-term value without duplicate storage", () => {
    expect(timeDecay(new Date(NOW - 80 * 86400000).toISOString(), NOW, true)).toBe(0.25);
  });
  it("ignores incompatible footwear/clothing/children size systems", () => {
    const adult = INVENTORY[0]!,
      shoe = INVENTORY[8]!,
      child = INVENTORY[24]!;
    expect(new Set([sizeContext(adult), sizeContext(shoe), sizeContext(child)]).size).toBe(3);
    expect(similarity({ ...shoe, size: "M" }, adult)).toBe(
      similarity({ ...shoe, size: "43" }, adult),
    );
    expect(similarity({ ...adult, size: "M" }, adult)).toBeGreaterThan(
      similarity({ ...adult, size: "L" }, adult),
    );
  });
  it("audience is soft and irrelevant to electronics", () => {
    const source = INVENTORY[32]!;
    expect(similarity({ ...source, gender: "Meshkuj" }, source)).toBe(
      similarity({ ...source, gender: "Femra" }, source),
    );
    expect(
      rankRecommendations(INVENTORY, profile(0), {}, NOW).items.some((l) => l.gender === "Meshkuj"),
    ).toBe(true);
  });
  it("prices are compared only within compatible categories", () => {
    const a = INVENTORY[16]!,
      b = INVENTORY[0]!;
    expect(similarity({ ...a, price: 20 }, b)).toBe(similarity({ ...a, price: 500 }, b));
  });
  it("excludes sold, blocked, expired and nonactive candidates before scoring", () => {
    const rows = [
      { ...fixture(0), sold: true },
      { ...fixture(1), blocked: true },
      { ...fixture(2), expires_at: new Date(NOW - 1).toISOString() },
      { ...fixture(3), status: "pending_review" },
      fixture(4),
    ];
    expect(rankRecommendations(rows, profile(0), {}, NOW).items.map((l) => l.id)).toEqual([
      fixture(4).id,
    ]);
  });
  it("caps popularity and does not permanently exclude new inventory", () => {
    const rows = [fixture(0), fixture(1)];
    expect(rankRecommendations(rows, emptyHistory(), { [rows[0]!.id]: 1e12 }, NOW).details).toEqual(
      rankRecommendations(rows, emptyHistory(), { [rows[0]!.id]: 50 }, NOW).details,
    );
    expect(
      rankRecommendations(rows, emptyHistory(), { [rows[0]!.id]: 1e12 }, NOW).items,
    ).toHaveLength(2);
  });
  it("keeps paid placement first without duplicating its organic match", () => {
    const promo = fixture(40);
    const organic = rankRecommendations(INVENTORY, profile(0), {}, NOW).items;
    const result = mergeHomeFeed([promo], organic);
    expect(result[0]?.id).toBe(promo.id);
    expect(result.filter((l) => l.id === promo.id)).toHaveLength(1);
  });
  it("preserves mixed interests instead of forcing one audience or category", () => {
    const items = rankRecommendations(INVENTORY, PROFILES["mixed"]!, {}, NOW).items.slice(0, 20);
    expect(new Set(items.map((l) => l.category)).size).toBeGreaterThanOrEqual(4);
  });
  it("diversifies sellers and brands when alternatives exist", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({
      ...fixture(0),
      id: `${i}`,
      user_id: i < 20 ? "dominant" : `seller-${i}`,
      brand: i < 20 ? "Zara" : "Mango",
    }));
    const result = rankRecommendations(rows, profile(0), {}, NOW).items;
    expect(result[2]?.user_id).not.toBe("dominant");
    expect(result).toHaveLength(30);
  });
  it("seen items do not automatically jump above unseen similar items", () => {
    const a = { ...fixture(16), id: "a" },
      b = { ...fixture(16), id: "b" };
    expect(
      rankRecommendations([a, b], { ...emptyHistory(), views: [signal(a)] }, {}, NOW).items[0]?.id,
    ).toBe("b");
  });
  it("keeps surviving IDs stable on refresh while removing unavailable content", () => {
    expect(
      stableOrganicSnapshot(
        [{ id: "a" }, { id: "b" }],
        [{ id: "b", updated: true }, { id: "c" }, { id: "a" }],
      ).map((l) => l.id),
    ).toEqual(["a", "b", "c"]);
    expect(
      stableOrganicSnapshot([{ id: "a" }, { id: "b" }], [{ id: "b" }]).map((l) => l.id),
    ).toEqual(["b"]);
  });
  it("is deterministic without random shuffle", () => {
    expect(rankRecommendations(INVENTORY, profile(1), {}, NOW)).toEqual(
      rankRecommendations(INVENTORY, profile(1), {}, NOW),
    );
  });
  for (const [seconds, strength] of [
    [0, 0],
    [1.9, 0],
    [2, 0.2],
    [5, 0.5],
    [15, 0.8],
    [30, 1],
    [999, 1],
  ])
    it(`caps meaningful view at ${seconds}s`, () => {
      expect(engagementStrength(seconds!)).toBe(strength);
    });
  it("maps known English/Albanian categories, brands and supported size words", () => {
    expect(structuredSearchIntent("  ZARA   XHAKETA ", ["Zara"])).toEqual({
      brand: "Zara",
      subcategory: "Xhaketa",
    });
    expect(structuredSearchIntent("furniture", [])).toEqual({ category: "Interier & mobilie" });
    expect(structuredSearchIntent("Adidas 42", ["Adidas"], ["42"])).toEqual({
      brand: "Adidas",
      size: "42",
    });
    expect(normalizeInterest("ÇANTA Ë")).toBe("canta e");
  });
  for (const q of [
    "person@example.com",
    "+383 44123456",
    "John Smith Nike",
    "@astrit",
    "my home address",
    "https://example.com",
  ])
    it(`rejects unsafe or unrestricted query ${q}`, () => {
      expect(structuredSearchIntent(q, ["Nike"])).toBeNull();
    });
});

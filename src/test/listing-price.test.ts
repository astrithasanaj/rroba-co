import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { applyListingPriceToCache, parseListingPrice } from "@/lib/listing-price";

describe("quick price change", () => {
  it("accepts whole and decimal prices with dot or comma", () => {
    expect(parseListingPrice("35")).toBe(35);
    expect(parseListingPrice("35.5")).toBe(35.5);
    expect(parseListingPrice("35,5")).toBe(35.5);
    expect(parseListingPrice("0")).toBe(0);
  });

  it("rejects empty, invalid and negative prices", () => {
    for (const bad of ["", "  ", "abc", "-1", "1e999", "3,5,1"]) expect(parseListingPrice(bad)).toBeNull();
  });

  it("updates only the changed listing's price in cached lists, keeping order", () => {
    const qc = new QueryClient();
    const a = { id: "a", title: "A", price: 40, expires_at: "x" };
    const b = { id: "b", title: "B", price: 20 };
    qc.setQueryData(["home-for-you", "u"], { items: [b, a], promoted: [a] });
    qc.setQueryData(["product-listing", "a"], a);
    qc.setQueryData(["product-listing", "b"], b);
    qc.setQueryData(["user-public-stats", "u"], { id: "a", price: 40 });

    applyListingPriceToCache(qc, "a", 35);

    const feed = qc.getQueryData<{ items: (typeof a)[]; promoted: (typeof a)[] }>(["home-for-you", "u"]);
    expect(feed?.items.map((x) => [x.id, x.price])).toEqual([["b", 20], ["a", 35]]);
    expect(feed?.promoted[0]).toEqual({ ...a, price: 35 });
    expect(feed?.items[0]).toBe(b);
    expect(qc.getQueryData(["product-listing", "a"])).toEqual({ ...a, price: 35 });
    expect(qc.getQueryData(["product-listing", "b"])).toBe(b);
    expect(qc.getQueryData(["user-public-stats", "u"])).toEqual({ id: "a", price: 40 });
  });
});

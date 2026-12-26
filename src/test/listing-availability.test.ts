import { describe, expect, it } from "vitest";
import { applyListingAvailability, isListingAvailable, isSoldListing, nextExpiration,
  pruneUnavailable, reconcileUnavailable, DISCOVERY_CACHE_KEYS } from "../lib/listing-availability";
import { fixture, NOW } from "./recommendation-fixtures";

describe("Phase 6.1 listing availability", () => {
  it("keeps active, unsold future listings", () => {
    expect(isListingAvailable(fixture(0), NOW)).toBe(true);
  });
  it.each([NOW - 1, NOW])("excludes expiration at or before database time: %s", at => {
    expect(isListingAvailable({ ...fixture(0), expires_at: new Date(at).toISOString() }, NOW)).toBe(false);
  });
  it.each([null, undefined, "", "invalid"])("rejects invalid expiration; database column is NOT NULL: %s", expires_at => {
    expect(isListingAvailable({ ...fixture(0), expires_at }, NOW)).toBe(false);
  });
  it("uses absolute UTC instants including timezone offsets", () => {
    expect(isListingAvailable({ ...fixture(0), expires_at: "2026-12-25T13:00:00+01:00" }, NOW)).toBe(false);
    expect(isListingAvailable({ ...fixture(0), expires_at: "2026-12-25T13:00:01+01:00" }, NOW)).toBe(true);
  });
  it.each(["sold", "expired", "removed", "flagged", "pending_review", "draft", "hidden", "rejected", "suspended", "archived", "reserved", "deleted"])("never treats non-active state %s as available", status => {
    // Unknown statuses test fail-closed behavior, not new supported publication states.
    expect(isListingAvailable({ ...fixture(0), status }, NOW)).toBe(false);
  });
  it("excludes sold=true even if status has not caught up", () => {
    expect(isListingAvailable({ ...fixture(0), sold: true }, NOW)).toBe(false);
  });
  it("applies status, sold and database timestamp before the caller's limit", () => {
    const calls: unknown[][] = [];
    const q = { eq: (c: string, v: unknown) => { calls.push(["eq", c, v]); return q; },
      gt: (c: string, v: unknown) => { calls.push(["gt", c, v]); return q; },
      limit: (n: number) => { calls.push(["limit", n]); return q; } };
    applyListingAvailability(q).limit(60);
    expect(calls).toEqual([["eq", "status", "active"], ["eq", "sold", false], ["gt", "expires_at", "now"], ["limit", 60]]);
  });
  it.each([0, 1, 2, 5, 20, 60, 80])("keeps all %i eligible products in a mixed fixture inventory", n => {
    const good = Array.from({ length: n }, (_, i) => fixture(i));
    const bad = { ...fixture(99), expires_at: new Date(NOW - 1).toISOString() };
    expect(pruneUnavailable([bad, ...good], NOW)).toEqual(good);
  });
  it("preserves surviving relative order and cached row references", () => {
    const a = fixture(2), b = fixture(1);
    const result = pruneUnavailable([a, { ...fixture(0), sold: true }, b], NOW);
    expect(result).toEqual([a, b]);
    expect(result[0]).toBe(a);
    expect(pruneUnavailable(result, NOW)).toBe(result);
  });
  it("removes promoted expired inventory just like organic inventory", () => {
    const valid = { ...fixture(0), is_promoted: true };
    const expired = { ...fixture(1), is_promoted: true, expires_at: new Date(NOW).toISOString() };
    expect(pruneUnavailable({ promoted: [expired, valid], regular: [fixture(2)] }, NOW)).toEqual({ promoted: [valid], regular: [fixture(2)] });
  });
  it("preserves sold public wardrobe and its ribbon fields, not sold discovery", () => {
    const sold = { ...fixture(0), sold: true, status: "sold", expires_at: new Date(NOW - 1).toISOString() };
    expect(isSoldListing(sold)).toBe(true);
    expect(pruneUnavailable([sold], NOW, true)).toEqual([sold]);
    expect(pruneUnavailable([sold], NOW)).toEqual([]);
  });
  it("schedules only the earliest expiration, not one timer per listing", () => {
    const late = { ...fixture(0), expires_at: new Date(NOW + 5000).toISOString() };
    const early = { ...fixture(1), expires_at: new Date(NOW + 1000).toISOString() };
    expect(nextExpiration({ regular: [late], promoted: [early] }, NOW)).toBe(NOW + 1000);
    expect(nextExpiration([late, { ...early, sold: true }], NOW)).toBe(NOW + 5000);
    expect(nextExpiration([], NOW)).toBeNull();
  });
  it("removes known deletions from cached discovery without clearing unrelated rows", () => {
    const a = fixture(0), b = fixture(1);
    expect(reconcileUnavailable({ listings: [a, b], ids: ["seller"] }, a.id)).toEqual({ listings: [b], ids: ["seller"] });
  });
  it("a learned sale updates sold public wardrobe and removes the available card", () => {
    const a = fixture(0), b = fixture(1), sold = { ...a, status: "sold", sold: true };
    expect(reconcileUnavailable([a, b], a.id, sold)).toEqual([b]);
    expect(reconcileUnavailable([a, b], a.id, sold, true)).toEqual([{ ...a, sold: true, status: "sold" }, b]);
  });
  it("does not target management, chat, orders, reports or relationship caches", () => {
    for (const key of ["profile-listings", "profile-offers", "messages", "conversations", "orders", "admin-reports", "listing-likes", "listing-saves"])
      expect(DISCOVERY_CACHE_KEYS.has(key)).toBe(false);
  });
});
import { createMemoryHistory } from "@tanstack/history";
import { describe, expect, it, vi } from "vitest";
import { backOnePage, hasPageOrigin, installPageHistory, pageFallback, safePageHref, isSearchResultsHref, safeBackDestination } from "@/lib/page-navigation";

const historyFor = (href = "/") => {
  const history = createMemoryHistory({ initialEntries: [href] });
  installPageHistory(history);
  return history;
};

describe("one back per logical screen", () => {
  it("ten category actions replace one entry and Back returns to Home", () => {
    const h = historyFor();
    h.push('/search?cats=["outdoor"]');
    for (let i = 0; i < 10; i++) h.replace(`/search?cats=["outdoor"]&subs=${i}`);
    expect(h.length).toBe(2);
    expect(h.location.state.__TSR_index).toBe(1);
    backOnePage(h, "/");
    expect(h.location.href).toBe("/");
  });
  it("returns to the actual Explore origin, not an assumed Home", () => {
    const h = historyFor("/search"); h.push('/search?cats=["outdoor"]');
    h.replace('/search?cats=["outdoor"]&brands=["Nike"]&sort=price_asc');
    backOnePage(h, "/"); expect(h.location.href).toBe("/search");
  });
  it("preserves the latest filters across product and seller-profile transitions", () => {
    const h = historyFor(); h.push('/search?cats=["outdoor"]');
    const latest = '/search?brands=["Nike"]&sizes=["42"]&priceMin=20&sort=price_asc';
    h.replace(latest); h.push("/product/a"); h.push("/user/b");
    backOnePage(h, "/search"); expect(h.location.href).toBe("/product/a");
    backOnePage(h, "/search"); expect(h.location.href).toBe(latest);
    backOnePage(h, "/"); expect(h.location.href).toBe("/");
  });
  it("message tabs do not push; conversation back preserves Selling", () => {
    const h = historyFor(); h.push("/messages");
    for (let i = 0; i < 10; i++) h.replace(`/messages?tab=${i % 2 ? "sell" : "buy"}`);
    h.push("/messages?tab=sell&thread=a"); backOnePage(h, "/messages");
    expect(h.location.href).toBe("/messages?tab=sell"); expect(h.length).toBe(3);
  });
  it("profile tabs replace, while Settings and Privacy each push a screen", () => {
    const h = historyFor(); h.push("/profile");
    for (let i = 0; i < 10; i++) h.replace(`/profile?tab=${i % 2 ? "saved" : "liked"}`);
    h.push("/profile?tab=saved&settings=main"); h.push("/profile?tab=saved&settings=privacy");
    backOnePage(h, "/profile"); expect(h.location.href).toBe("/profile?tab=saved&settings=main");
    backOnePage(h, "/profile"); expect(h.location.href).toBe("/profile?tab=saved");
  });
  it("clearing and reapplying a query/filter remains the same logical results entry", () => {
    const h = historyFor("/search"); h.push("/search?q=Nike");
    for (let i = 0; i < 10; i++) {
      h.replace("/search"); expect(h.location.state.__rrobaSearchResults).toBe(true);
      h.replace("/search?brands=Nike");
    }
    expect(h.length).toBe(2); backOnePage(h, "/"); expect(h.location.href).toBe("/search");
  });
  it.each([["/search?q=Nike", true], ["/search?brands=[%22Nike%22]", true], ["/search?cats=[%22outdoor%22]&q=Nike", false], ["/search", false], ["/product/a", false]])("recognizes logical result entry %s", (href, result) => expect(isSearchResultsHref(href)).toBe(result));
  it("query edits replace an existing results page", () => {
    const h = historyFor("/search"); h.push("/search?q=Nike");
    for (const q of ["Nike 42", "Nike shoes", "adidas", "Zara"]) h.replace(`/search?q=${q}`);
    expect(h.length).toBe(2); backOnePage(h, "/"); expect(h.location.href).toBe("/search");
  });
  it("nested temporary entries have distinct indices and close one at a time", () => {
    const h = historyFor(); h.push('/search?cats=["femije"]');
    h.push(h.location.href, { __rrobaExploreSheet: "parent" });
    h.push(h.location.href, { __rrobaExploreSheet: "child" });
    expect(h.location.state.__TSR_index).toBe(3);
    backOnePage(h, "/"); expect(h.location.state.__rrobaExploreSheet).toBe("parent");
    backOnePage(h, "/"); expect(h.location.state.__rrobaExploreSheet).toBeUndefined();
    h.replace('/search?cats=["femije"]&brands=["Nike"]');
    backOnePage(h, "/"); expect(h.location.href).toBe("/");
  });
  it("same-page replacements retain the active sheet marker", () => {
    const h = historyFor("/search"); h.push("/search", { __rrobaExploreSheet: "sheet" });
    h.replace("/search?q=Nike"); expect(h.location.state.__rrobaExploreSheet).toBe("sheet");
  });
  it("creation steps and temporary pickers preserve authoritative screen state", () => {
    const h = historyFor(); h.push("/sell", { __rrobaCreate: { step: 1 } });
    h.push("/sell", { __rrobaCreate: { step: 2 } });
    h.push("/sell", { __rrobaCreate: { step: 2, picker: "brand" } });
    backOnePage(h, "/"); expect(h.location.state.__rrobaCreate).toEqual({ step: 2 });
    backOnePage(h, "/"); expect(h.location.state.__rrobaCreate).toEqual({ step: 1 });
  });
  it("a direct product link replaces with its fallback instead of exiting", () => {
    const h = historyFor("/product/a"); backOnePage(h, pageFallback("/product/a"));
    expect(h.location.href).toBe("/search"); expect(h.length).toBe(1);
  });
  it.each([["/product/a", "/auth/callback", false], ["/profile", "/reset-password", false], ["/auth/login", "/auth", true], ["/search", "/", true], ["/search", "https://example.com", false]])("validates browser-back destination from %s to %s", (current, next, allowed) => expect(safeBackDestination(current, next)).toBe(allowed));
  it("preserves legitimate back navigation within the active auth flow", () => {
    const h = historyFor("/auth"); h.push("/auth/login");
    backOnePage(h, "/"); expect(h.location.href).toBe("/auth");
  });
  it("does not traverse stale authentication history", () => {
    const h = historyFor("/auth/callback"); h.push("/product/a");
    expect(hasPageOrigin(h.location.state)).toBe(false);
    backOnePage(h, "/search"); expect(h.location.href).toBe("/search");
  });
  it("ignores duplicate Back activations until the pending traversal completes", () => {
    vi.useFakeTimers(); const h = historyFor(); h.push("/product/a");
    const back = vi.spyOn(h, "back").mockImplementation(() => {});
    backOnePage(h, "/search"); backOnePage(h, "/search"); expect(back).toHaveBeenCalledTimes(1);
    vi.runAllTimers(); vi.useRealTimers();
  });
  it.each(["https://example.com", "//example.com", "/\\example.com", "/auth", "/auth/login?next=/", "/reset-password", "/blocked", "/onboarding"])("rejects unsafe origin %s", href => expect(safePageHref(href)).toBe(false));
  it.each([["/search", "/"], ["/product/a", "/search"], ["/user/a/followers", "/user/a"], ["/profile/change-email", "/profile"], ["/listing/a/edit", "/listing/a/manage"]])("uses logical fallback for %s", (path, expected) => expect(pageFallback(path)).toBe(expected));
});

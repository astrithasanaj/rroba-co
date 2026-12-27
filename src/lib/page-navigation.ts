import type { HistoryState, RouterHistory } from "@tanstack/history";

export type PageOrigin = { href: string; index: number };
declare module "@tanstack/history" {
  interface HistoryState {
    __rrobaSearchResults?: boolean | undefined;
    __rrobaPreviousPage?: PageOrigin | undefined;
    __rrobaExploreSheet?: string | undefined;
    __rrobaProductViewer?: string | undefined;
    __rrobaCreate?: unknown;
  }
}

export function safePageHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//") && !href.includes("\\") &&
    !/^\/(auth(?:\/|\?|$)|reset-password(?:\?|$)|blocked(?:\?|$)|onboarding(?:\?|$))/.test(href);
}

export function pageFallback(pathname: string): string {
  if (pathname === "/search") return "/";
  if (pathname.startsWith("/product/")) return "/search";
  if (/^\/user\/[^/]+\/(followers|following)$/.test(pathname)) return pathname.replace(/\/(followers|following)$/, "");
  if (pathname.startsWith("/user/") || pathname === "/users") return "/search";
  if (pathname === "/messages") return "/messages?view=list&tab=all";
  if (pathname.startsWith("/profile/")) return "/profile";
  if (/^\/listing\/[^/]+\/(edit|promote|premium)$/.test(pathname)) return pathname.replace(/\/(edit|promote|premium)$/, "/manage");
  if (pathname.startsWith("/listing/") || ["/membership", "/my-promotions", "/notifications"].includes(pathname)) return "/profile";
  return "/";
}

export function safeBackDestination(currentHref: string, nextHref: string): boolean {
  return safePageHref(nextHref) || (/^\/auth(?:\/|\?|$)/.test(currentHref) && /^\/auth(?:\/|\?|$)/.test(nextHref));
}

export function hasPageOrigin(state: HistoryState & { __TSR_index?: number }, currentHref?: string): boolean {
  const origin = state.__rrobaPreviousPage;
  return !!origin && safeBackDestination(currentHref ?? "", origin.href) && origin.index === (state.__TSR_index ?? 0) - 1;
}

/** Empty UI after clearing filters is still the same logical results screen. */
export function isSearchResultsHref(href: string): boolean {
  const url = new URL(href, "https://rroba.co");
  if (url.pathname !== "/search") return false;
  if (["cats", "subs", "sc", "g", "category"].some(key => {
    const value = url.searchParams.get(key);
    return value && value !== "[]";
  })) return false;
  return ["q", "brands", "sizes", "size", "colors", "priceMin", "priceMax", "city", "condition", "sort", "section"].some(key => {
    const value = url.searchParams.get(key);
    return value && value !== "[]";
  });
}

/** Annotate the existing history entries, never maintain another stack or skip entries. */
export function installPageHistory(history: RouterHistory) {
  history.block({
    enableBeforeUnload: false,
    blockerFn: ({ action, currentLocation, nextLocation }) => {
      if (action !== "BACK" || safeBackDestination(currentLocation.href, nextLocation.href)) return false;
      queueMicrotask(() => history.replace(pageFallback(currentLocation.pathname), {}, { ignoreBlocker: true }));
      return true;
    },
  });
  const push = history.push.bind(history);
  const replace = history.replace.bind(history);
  history.push = (href, state, options) => {
    const current = history.location;
    push(href, { ...state, __rrobaSearchResults: isSearchResultsHref(href), __rrobaPreviousPage: { href: current.href, index: current.state.__TSR_index } }, options);
  };
  history.replace = (href, state, options) => {
    const current = history.location;
    const samePath = href.split("?")[0] === current.href.split("?")[0];
    replace(href, {
      ...(samePath ? { __rrobaSearchResults: current.state.__rrobaSearchResults ?? isSearchResultsHref(current.href), __rrobaExploreSheet: current.state.__rrobaExploreSheet, __rrobaProductViewer: current.state.__rrobaProductViewer, __rrobaCreate: current.state.__rrobaCreate } : {}),
      ...state, __rrobaPreviousPage: state?.__rrobaPreviousPage ?? current.state.__rrobaPreviousPage,
    }, options);
  };
}

const pendingBacks = new WeakSet<RouterHistory>();
/** Shared by arrows and JS swipe-back. Browser/native history traverses the same entries. */
export function backOnePage(history: RouterHistory, fallback: string, options?: { ignoreBlocker?: boolean }) {
  if (pendingBacks.has(history)) return;
  pendingBacks.add(history);
  const release = () => { pendingBacks.delete(history); unsubscribe(); clearTimeout(timer); };
  const unsubscribe = history.subscribe(({ action }) => {
    if (action.type !== "PUSH") release();
  });
  // A rejected unsaved-change blocker emits no traversal.
  const timer = setTimeout(release, 800);
  if (hasPageOrigin(history.location.state, history.location.href)) history.back(options);
  else if (history.location.href !== fallback) history.replace(fallback, {}, options);
  else release();
}

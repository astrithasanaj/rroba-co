// Hand-off used by shortcuts that open /search ready for typing (the Home
// search bar). Kept out of the URL so going back to /search later — e.g. from
// a listing — does not reopen the keyboard.

let pending = false;
let proxy: HTMLInputElement | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function removeProxy() {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }
  proxy?.remove();
  proxy = null;
}

/**
 * Call inside the tap handler, before navigating to /search.
 * iOS Safari and iOS WebViews only open the keyboard for a focus that happens
 * during the tap itself, so an invisible field takes focus now and the real
 * search input takes it over once the search page has mounted.
 */
export function requestSearchFocus() {
  pending = true;
  if (typeof document === "undefined") return;
  removeProxy();
  const el = document.createElement("input");
  el.type = "text";
  el.tabIndex = -1;
  el.setAttribute("aria-hidden", "true");
  el.setAttribute("inputmode", "search");
  el.autocomplete = "off";
  // 16px keeps iOS from zooming the page when the field takes focus.
  el.style.cssText =
    "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none;";
  document.body.appendChild(el);
  el.focus({ preventScroll: true });
  proxy = el;
  cleanupTimer = setTimeout(() => {
    pending = false;
    removeProxy();
  }, 4000);
}

/** Called once by the search page on mount; moves focus to its input when asked. */
export function takeSearchFocus(input: HTMLInputElement | null) {
  if (!pending) return;
  pending = false;
  input?.focus({ preventScroll: true });
  removeProxy();
}

/** PostgreSQL parses this timestamp literal at statement time, not on the device. */
export const DATABASE_NOW = "now";

export type AvailabilityRow = {
  status: string;
  sold: boolean;
  expires_at?: string | null;
};

export function isListingAvailable(row: AvailabilityRow, now: number): boolean {
  return row.status === "active" && !row.sold &&
    typeof row.expires_at === "string" && Date.parse(row.expires_at) > now;
}

export function isSoldListing(row: AvailabilityRow): boolean {
  return row.status === "sold" || (row.status === "active" && row.sold);
}

type AvailabilityQuery = {
  eq(column: string, value: string | boolean): unknown;
  gt(column: string, value: string): unknown;
};

/** Apply before sorting, pagination, limits and counts; the caller's RLS is unchanged. */
export function applyListingAvailability<T extends AvailabilityQuery>(query: T): T {
  let next = query.eq("status", "active") as T;
  next = next.eq("sold", false) as T;
  return next.gt("expires_at", DATABASE_NOW) as T;
}

/** Preserve the intentional sold wardrobe while excluding expired active inventory. */
export const PUBLIC_WARDROBE_FILTER =
  "status.eq.sold,and(status.eq.active,sold.eq.true),and(status.eq.active,sold.eq.false,expires_at.gt.now)";

export const DISCOVERY_CACHE_KEYS = new Set([
  "home-promoted-regular", "home-new-week", "home-trending", "home-for-you",
  "home-following", "search-results", "product-similar", "user-public-listings",
  "profile-liked-listings", "profile-saved-listings",
  "favorites-available",
]);

/** Only discovery payloads call this; owner management/history is never pruned. */
export function pruneUnavailable<T>(data: T, now: number, preserveSold = false): T {
  if (Array.isArray(data)) {
    const next = data.filter(row => !isAvailabilityRow(row) ||
      isListingAvailable(row, now) || (preserveSold && isSoldListing(row)));
    return (next.length === data.length ? data : next) as T;
  }
  if (!data || typeof data !== "object") return data;
  let changed = false;
  const next = Object.fromEntries(Object.entries(data).map(([key, value]) => {
    const result = Array.isArray(value) ? pruneUnavailable(value, now, preserveSold) : value;
    changed ||= result !== value;
    return [key, result];
  }));
  return (changed ? next : data) as T;
}

export function isAvailabilityRow(value: unknown): value is AvailabilityRow {
  return !!value && typeof value === "object" && "status" in value && "sold" in value;
}

export function nextExpiration(data: unknown, now: number): number | null {
  if (Array.isArray(data)) {
    const times = data.map(value => nextExpiration(value, now)).filter((v): v is number => v !== null);
    return times.length ? Math.min(...times) : null;
  }
  if (isAvailabilityRow(data)) {
    if (isSoldListing(data) || data.status !== "active" || !data.expires_at) return null;
    const at = Date.parse(data.expires_at);
    return Number.isFinite(at) ? Math.max(now, at) : null;
  }
  if (data && typeof data === "object") return nextExpiration(Object.values(data), now);
  return null;
}

/** Propagate an authoritative removal/sale without altering other rows or their order. */
export function reconcileUnavailable<T>(data: T, id: string, sold: AvailabilityRow | null = null, preserveSold = false): T {
  if (Array.isArray(data)) {
    let changed = false;
    const next = data.flatMap(row => {
      if (!row || typeof row !== "object" || !("id" in row) || row.id !== id) return [row];
      changed = true;
      return preserveSold && sold && isSoldListing(sold) ? [{ ...row, sold: true, status: "sold" }] : [];
    });
    return (changed ? next : data) as T;
  }
  if (!data || typeof data !== "object") return data;
  let changed = false;
  const next = Object.fromEntries(Object.entries(data).map(([key, value]) => {
    const result = Array.isArray(value) ? reconcileUnavailable(value, id, sold, preserveSold) : value;
    changed ||= result !== value;
    return [key, result];
  }));
  return (changed ? next : data) as T;
}
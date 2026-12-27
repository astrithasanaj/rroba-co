import type { QueryClient } from "@tanstack/react-query";

/**
 * Same rule the full listing editor applies: comma or dot decimals,
 * a finite number, never negative, never empty. Returns null when invalid.
 */
export function parseListingPrice(input: string): number | null {
  const text = input.trim().replace(",", ".");
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function isListing(value: object, id: string): boolean {
  const row = value as Record<string, unknown>;
  return row["id"] === id && typeof row["price"] === "number" && typeof row["title"] === "string";
}

function patch(value: unknown, id: string, price: number, depth: number): unknown {
  if (!value || typeof value !== "object" || depth > 6) return value;
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const patched = patch(item, id, price, depth + 1);
      if (patched !== item) changed = true;
      return patched;
    });
    return changed ? next : value;
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  const row = value as Record<string, unknown>;
  if (isListing(row, id)) return row["price"] === price ? value : { ...row, price };
  let copy: Record<string, unknown> | null = null;
  for (const key of Object.keys(row)) {
    const patched = patch(row[key], id, price, depth + 1);
    if (patched !== row[key]) (copy ??= { ...row })[key] = patched;
  }
  return copy ?? value;
}

/**
 * Writes a confirmed new price into every cached copy of one listing, in place:
 * no refetch, no reordering of feeds, no scroll reset.
 */
export function applyListingPriceToCache(queryClient: QueryClient, id: string, price: number): void {
  for (const query of queryClient.getQueryCache().getAll()) {
    const data = query.state.data;
    const next = patch(data, id, price, 0);
    if (next !== data) queryClient.setQueryData(query.queryKey, next);
  }
}

/**
 * Joins the Home sources into one list in priority order (paid placements
 * first), keeping only the first appearance of each listing so no card is
 * shown twice.
 */
export function mergeHomeFeed<T extends { id: string }>(...groups: readonly T[][]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const group of groups) {
    for (const item of group) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

/** Second line of a Home card: "L · 45 €", or just "35 €" when there is no size. */
export function feedCardMeta(size: string | null | undefined, price: number | string): string {
  const cleanSize = (size ?? "").trim();
  const priceText = `${price} €`;
  return cleanSize ? `${cleanSize} · ${priceText}` : priceText;
}

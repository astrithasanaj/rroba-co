import { RECOMMENDATION_CONFIG as C } from "./recommendation-config";
import type { ListingRow } from "./listings";
import { isGenderSpecificCategory } from "./category-taxonomy";
export type Candidate = ListingRow & { expires_at?: string; blocked?: boolean };
export type Interest = {
  category?: string;
  subcategory?: string | null;
  brand?: string;
  size?: string;
  gender?: string;
  minPrice?: number;
  maxPrice?: number;
};
export type Signal = {
  item: Partial<Candidate> & Interest;
  at: string;
  strength: number;
  count?: number;
};
export type History = {
  saves: Signal[];
  likes: Signal[];
  search: Signal[];
  views: Signal[];
  explicit: Signal[];
};
export const emptyHistory = (): History => ({
  saves: [],
  likes: [],
  search: [],
  views: [],
  explicit: [],
});
export const isRecommendationEligible = (l: Candidate, now = Date.now()) =>
  l.status === "active" &&
  !l.sold &&
  !l.blocked &&
  (!l.expires_at || Date.parse(l.expires_at) > now);
export function stableOrganicSnapshot<T extends { id: string }>(previous: T[], next: T[]): T[] {
  const byId = new Map(next.map((item) => [item.id, item]));
  const retained = previous.filter((item) => byId.has(item.id)).map((item) => byId.get(item.id)!);
  const ids = new Set(retained.map((item) => item.id));
  return [...retained, ...next.filter((item) => !ids.has(item.id))];
}
export const normalizeInterest = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
const equal = (a?: string | null, b?: string | null) =>
  !!a && !!b && normalizeInterest(a) === normalizeInterest(b);
export function sizeContext(item: Partial<Candidate> & Interest): string {
  const child = item.category === "Fëmijë & bebe";
  const shoes =
    item.category === "Këpucë" || /kepuce/i.test(normalizeInterest(item.subcategory ?? ""));
  if (shoes) return child ? "child-shoes" : "adult-shoes";
  if (child) return "child-clothing";
  if (
    item.category === "Veshje" ||
    (item.category === "Outdoor & sport" &&
      /^veshje/i.test(normalizeInterest(item.subcategory ?? "")))
  )
    return "adult-clothing";
  if (item.category === "Outdoor & sport") return `${item.category}:${item.subcategory ?? ""}`;
  return item.category ?? "";
}
export function similarity(item: Candidate, source: Signal["item"]): number {
  let score = 0,
    budget = 0;
  const add = (available: boolean, match: number, weight: number) => {
    if (available) {
      budget += weight;
      score += match * weight;
    }
  };
  const sameCategory = equal(item.category, source.category);
  add(!!source.category, sameCategory ? 1 : 0, C.similarity.category);
  add(
    !!source.subcategory,
    equal(item.subcategory, source.subcategory) && (!source.category || sameCategory) ? 1 : 0,
    C.similarity.subcategory,
  );
  add(!!source.brand, equal(item.brand, source.brand) ? 1 : 0, C.similarity.brand);
  if (source.size && source.category && sizeContext(source) === sizeContext(item))
    add(true, equal(item.size, source.size) ? 1 : 0, C.similarity.size);
  if (sameCategory && source.price !== undefined && source.price > 0)
    add(
      true,
      Math.exp(-Math.abs(Math.log((item.price + 1) / (source.price + 1)))),
      C.similarity.price,
    );
  if (sameCategory && (source.minPrice !== undefined || source.maxPrice !== undefined)) {
    const low = source.minPrice ?? 0,
      high = source.maxPrice ?? Number.MAX_VALUE;
    add(true, item.price >= low && item.price <= high ? 1 : 0.35, C.similarity.price);
  }
  if (
    source.gender &&
    (isGenderSpecificCategory(item.category) || item.category === "Fëmijë & bebe")
  )
    add(
      true,
      equal(item.gender, source.gender) || item.gender === "Unisex" ? 1 : 0,
      C.similarity.audience,
    );
  return budget ? score / budget : 0;
}
export function timeDecay(at: string, now: number, active = false): number {
  const days = Math.max(0, (now - Date.parse(at)) / 86400000);
  if (!Number.isFinite(days)) return 0;
  if (!active && days >= C.retentionDays) return 0;
  return active
    ? Math.max(C.activeMinimumDecay, Math.pow(0.5, days / C.halfLifeDays))
    : Math.pow(0.5, days / C.halfLifeDays);
}
function component(item: Candidate, signals: Signal[], now: number, active: boolean): number {
  const seen = new Set<string>();
  let sum = 0,
    total = 0;
  for (const s of signals.slice(0, C.maxSignalItems)) {
    const key = s.item.id ?? JSON.stringify(s.item);
    if (seen.has(key)) continue;
    seen.add(key);
    const w =
      Math.min(1, Math.max(0, s.strength)) *
      timeDecay(s.at, now, active) *
      Math.sqrt(Math.min(C.maxRepeatCount, s.count ?? 1));
    sum += similarity(item, s.item) * w;
    total += w;
  }
  return total ? sum / Math.max(1, total) : 0;
}
export function rankRecommendations(
  candidates: Candidate[],
  history: History,
  popularity: Record<string, number> = {},
  now = Date.now(),
) {
  const unique = [
    ...new Map(
      candidates.filter((l) => isRecommendationEligible(l, now)).map((l) => [l.id, l]),
    ).values(),
  ];
  const personalKeys = ["saves", "likes", "search", "views", "explicit"] as const;
  const meaningful = personalKeys.reduce(
    (n, k) =>
      n +
      new Set(
        history[k]
          .filter((s) => timeDecay(s.at, now, k === "saves" || k === "likes") > 0)
          .map((s) => s.item.id ?? JSON.stringify(s.item)),
      ).size,
    0,
  );
  const confidence = Math.min(1, meaningful / C.confidenceInteractions);
  const availableWeight = personalKeys.reduce(
    (n, k) =>
      n +
      (history[k].some((s) => timeDecay(s.at, now, k === "saves" || k === "likes") > 0)
        ? C.weights[k]
        : 0),
    0,
  );
  const scores = unique.map((item) => {
    const parts = Object.fromEntries(
      personalKeys.map((k) => [
        k,
        component(item, history[k], now, k === "saves" || k === "likes"),
      ]),
    );
    const personal = availableWeight
      ? personalKeys.reduce((n, k) => n + (parts[k] ?? 0) * C.weights[k], 0) / availableWeight
      : 0;
    const age = Math.max(0, (now - Date.parse(item.created_at)) / 86400000);
    const freshness = Math.exp(-age / C.freshnessDecayDays);
    const pop = Math.min(
      1,
      Math.log1p(Math.max(0, popularity[item.id] ?? 0)) / Math.log1p(C.popularityCap),
    );
    const seen = history.views.some((s) => s.item.id === item.id && timeDecay(s.at, now) > 0);
    const saved = history.saves.some((s) => s.item.id === item.id);
    const fallback =
      (freshness * C.weights.freshness + pop * C.weights.popularity) /
      (C.weights.freshness + C.weights.popularity);
    return {
      item,
      parts,
      personal,
      freshness,
      pop,
      score:
        confidence *
          ((1 - C.weights.freshness - C.weights.popularity) * personal +
            C.weights.freshness * freshness +
            C.weights.popularity * pop) +
        (1 - confidence) * fallback -
        (seen ? C.seenPenalty : 0) -
        (saved ? C.savedPenalty : 0),
    };
  });
  const tie = (a: (typeof scores)[number], b: (typeof scores)[number]) =>
    b.item.created_at.localeCompare(a.item.created_at) || a.item.id.localeCompare(b.item.id);
  const ranked = [...scores].sort((a, b) => b.score - a.score || tie(a, b));
  const fresh = [...scores].sort(
    (a, b) =>
      b.freshness * (C.blend.adjacentFreshBoost + b.personal) -
        a.freshness * (C.blend.adjacentFreshBoost + a.personal) || tie(a, b),
  );
  // Deterministic category round-robin for discovery, never render-time shuffle.
  const discovery = [...scores].sort(
    (a, b) => a.item.category.localeCompare(b.item.category) || tie(a, b),
  );
  const chosen: typeof scores = [];
  const ids = new Set<string>();
  const categories = new Map<string, number>();
  const violates = (r: (typeof scores)[number]) => {
    const check = (n: number, get: (i: Candidate) => string) =>
      chosen.length >= n && chosen.slice(-n).every((x) => get(x.item) === get(r.item));
    return (
      check(C.diversity.seller, (i) => i.user_id) ||
      (!!r.item.brand && check(C.diversity.brand, (i) => normalizeInterest(i.brand))) ||
      check(C.diversity.type, (i) => `${i.category}:${i.subcategory ?? ""}`) ||
      check(C.diversity.category, (i) => i.category)
    );
  };
  while (chosen.length < Math.min(C.maxResults, unique.length)) {
    const slot = chosen.length % C.blend.size;
    let pool =
      confidence > 0 && (C.blend.discoverySlots as readonly number[]).includes(slot)
        ? [...discovery].sort(
            (a, b) =>
              (categories.get(a.item.category) ?? 0) - (categories.get(b.item.category) ?? 0) ||
              tie(a, b),
          )
        : confidence > 0 && (C.blend.freshSlots as readonly number[]).includes(slot)
          ? fresh
          : ranked;
    pool = pool.filter((r) => !ids.has(r.item.id));
    const next = pool.find((r) => !violates(r)) ?? pool[0];
    if (!next) break;
    chosen.push(next);
    ids.add(next.item.id);
    categories.set(next.item.category, (categories.get(next.item.category) ?? 0) + 1);
  }
  return { items: chosen.map((r) => r.item), details: chosen, confidence };
}
export function engagementStrength(seconds: number): number {
  return seconds < C.engagement.lowSeconds
    ? 0
    : seconds < C.engagement.moderateSeconds
      ? C.engagement.low
      : seconds < C.engagement.strongSeconds
        ? C.engagement.moderate
        : seconds < C.engagement.highSeconds
          ? C.engagement.strong
          : C.engagement.high;
}

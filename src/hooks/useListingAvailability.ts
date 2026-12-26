import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getListingClock } from "@/lib/listing-clock.functions";
import { DISCOVERY_CACHE_KEYS, isAvailabilityRow, isListingAvailable, isSoldListing,
  nextExpiration, pruneUnavailable, reconcileUnavailable, type AvailabilityRow } from "@/lib/listing-availability";

export function applyKnownListingUnavailability(queryClient: QueryClient, id: string, sold: AvailabilityRow | null = null) {
  for (const query of queryClient.getQueryCache().getAll()) {
    const key = String(query.queryKey[0]);
    if (!DISCOVERY_CACHE_KEYS.has(key)) continue;
    const data = query.state.data;
    const next = reconcileUnavailable(data, id, sold, key === "user-public-listings");
    if (next !== data) queryClient.setQueryData(query.queryKey, next);
  }
}

/** One app-wide next-expiration timer, not polling and not a timer per product. */
export function useListingAvailability(queryClient: QueryClient) {
  const getClock = useServerFn(getListingClock);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let pruning = false;
    let clock: { at: number; monotonic: number } | null = null;
    let databaseExpiry: number | null = null;
    let synchronizing = false;
    const countKeys = new Set(["brand-index", "search-results-count", "user-public-stats"]);
    const now = () => clock ? clock.at + performance.now() - clock.monotonic : Date.now();
    const relevant = (key: readonly unknown[]) => DISCOVERY_CACHE_KEYS.has(String(key[0])) || key[0] === "product-listing";
    const schedule = () => {
      if (stopped || pruning || !clock) return;
      if (timer) clearTimeout(timer);
      pruning = true;
      const current = now();
      let next: number | null = databaseExpiry;
      if (databaseExpiry !== null && databaseExpiry <= current) {
        databaseExpiry = null;
        next = null;
        void queryClient.invalidateQueries({ predicate: query => countKeys.has(String(query.queryKey[0])), refetchType: "active" });
        void synchronize();
      }
      for (const query of queryClient.getQueryCache().getAll()) {
        if (!relevant(query.queryKey)) continue;
        const data = query.state.data;
        const product = query.queryKey[0] === "product-listing";
        const updated = product && isAvailabilityRow(data)
          ? isListingAvailable(data, current) || isSoldListing(data) ? data : "unavailable"
          : pruneUnavailable(data, current, query.queryKey[0] === "user-public-listings");
        if (updated !== data) queryClient.setQueryData(query.queryKey, updated);
        const expiry = nextExpiration(updated, current);
        if (expiry !== null) next = next === null ? expiry : Math.min(next, expiry);
      }
      pruning = false;
      if (next !== null) timer = setTimeout(schedule, Math.min(2_147_483_647, Math.max(1, next - current + 1)));
    };
    const synchronize = async () => {
      if (synchronizing || stopped) return;
      synchronizing = true;
      try {
        const result = await getClock();
        if (!stopped) {
          clock = { at: result.now, monotonic: performance.now() };
          databaseExpiry = result.expiresAt ? Date.parse(result.expiresAt) : null;
        }
      } catch { /* Database eligibility still uses authoritative statement time. */ }
      synchronizing = false;
      schedule();
    };
    const resume = () => {
      if (document.visibilityState !== "visible") return;
      void synchronize();
      // Only observed discovery queries, no global cache clearing or image work.
      void queryClient.invalidateQueries({ predicate: query => relevant(query.queryKey) || countKeys.has(String(query.queryKey[0])), refetchType: "active" });
    };
    const unsubscribe = queryClient.getQueryCache().subscribe(event => {
      if (event.type !== "updated" || event.action.type !== "success" || !relevant(event.query.queryKey)) return;
      if (event.query.queryKey[0] === "product-listing") {
        const row = event.query.state.data;
        if (row === "unavailable" || (isAvailabilityRow(row) && isSoldListing(row))) {
          applyKnownListingUnavailability(queryClient, String(event.query.queryKey[1]), isAvailabilityRow(row) ? row : null);
        }
      }
      schedule();
    });
    void synchronize();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [queryClient, getClock]);
}
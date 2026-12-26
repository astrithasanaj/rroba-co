import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { hydrateListings, type ListingRow, type ListingView } from "@/lib/listings";
import { PUBLIC_WARDROBE_FILTER } from "@/lib/listing-availability";
import { fetchPublicProfile, publicProfileKey } from "@/lib/profile-queries";

export type ProductListingResult = ListingView | "unavailable" | null;

// Single source of truth for product listing data: the product page and the
// intent-prefetch both read/write this React Query key.
export const productListingKey = (id: string) => ["product-listing", id] as const;

export const PRODUCT_LISTING_STALE_MS = 30_000;

export async function fetchProductListing(id: string, queryClient?: QueryClient): Promise<ProductListingResult> {
  const { data: row, error } = await supabase.from("marketplace_listings").select("*").eq("id", id).or(PUBLIC_WARDROBE_FILTER).maybeSingle();
  if (error) throw error;
  if (!row?.user_id) return "unavailable";
  const sellerId = row.user_id;
  // Populate the seller key the page already reads: no duplicate seller request.
  const seller = queryClient
    ? await queryClient.fetchQuery({ queryKey: publicProfileKey(sellerId), queryFn: () => fetchPublicProfile(sellerId), staleTime: 0 })
    : await fetchPublicProfile(sellerId);
  if (!seller) return "unavailable";
  const [hydrated] = await hydrateListings([row as ListingRow]);
  return hydrated;
}

/** Intent-based prefetch that lands in the exact cache slot the page reads. */
export function prefetchProductListing(queryClient: QueryClient, id: string): void {
  if (!id) return;
  void queryClient.prefetchQuery({
    queryKey: productListingKey(id),
    queryFn: () => fetchProductListing(id, queryClient),
    staleTime: PRODUCT_LISTING_STALE_MS,
  });
}

import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

/** Public clock + earliest public expiration, using only ordinary visitor access. */
export const getListingClock = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.from("marketplace_listings").select("expires_at")
    .eq("status", "active").eq("sold", false).gt("expires_at", "now")
    .order("expires_at", { ascending: true }).limit(1).maybeSingle();
  // A deadline-read failure must not disable timed eviction of already cached rows.
  return { now: Date.now(), expiresAt: error ? undefined : data?.expires_at as string | undefined };
});
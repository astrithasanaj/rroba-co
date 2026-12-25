import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { RECOMMENDATION_CONFIG as C } from "./recommendation-config";
import { isSafeMarketplaceIntent } from "./recommendation-intent";
import {
  emptyHistory,
  rankRecommendations,
  type Candidate,
  type Signal,
  type Interest,
} from "./recommendation-ranking";
const intentSchema = z
  .object({
    category: z.string().max(80).optional(),
    subcategory: z.string().max(80).optional(),
    brand: z.string().max(80).optional(),
    size: z.string().max(30).optional(),
    gender: z.string().max(30).optional(),
    minPrice: z.number().min(0).max(1_000_000).optional(),
    maxPrice: z.number().min(0).max(1_000_000).optional(),
  })
  .strict()
  .refine(isSafeMarketplaceIntent, "Unsupported marketplace interest");
export const getForYouRecommendations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { data, error } = await context.supabase.rpc("home_recommendation_inputs");
    if (error) throw new Error("Recommendations unavailable");
    const inputs = data as unknown as {
      candidates: Candidate[];
      saves: Signal[];
      likes: Signal[];
      interests: {
        kind: "search" | "explicit" | "view";
        listing_id: string | null;
        item: Partial<Candidate> & Interest;
        intent: Interest;
        strength: number;
        interaction_count: number;
        last_interaction_at: string;
      }[];
    };
    const history = emptyHistory();
    history.saves = inputs.saves;
    history.likes = inputs.likes;
    if (!inputs.candidates.length) return { userId: context.userId, items: [] as Candidate[] };
    if (C.collectBehavior)
      for (const r of inputs.interests) {
        const item = r.item;
        if (item)
          history[r.kind === "view" ? "views" : r.kind].push({
            item,
            at: r.last_interaction_at,
            strength: Number(r.strength),
            count: r.interaction_count,
          });
      }
    // Only aggregate counts cross this privileged boundary; no identities or saves.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: counts } = await supabaseAdmin.rpc("home_recommendation_popularity", {
      _ids: inputs.candidates.map((l) => l.id),
    });
    const popularity = Object.fromEntries(
      (counts ?? []).map((r) => [r.listing_id, Number(r.likes)]),
    );
    return {
      userId: context.userId,
      items: rankRecommendations(inputs.candidates, history, popularity).items,
    };
  });
export const recordRecommendationInterest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        kind: z.enum(["search", "explicit", "view"]),
        listingId: z.uuid().optional(),
        intent: intentSchema.optional(),
        strength: z.number().min(0).max(1).default(1),
      })
      .strict()
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!C.collectBehavior) return false;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: recorded, error } = await supabaseAdmin.rpc("record_recommendation_interest", {
      _user_id: context.userId,
      _kind: data.kind,
      ...(data.listingId ? { _listing_id: data.listingId } : {}),
      _intent: data.intent ?? {},
      _strength: data.strength,
    });
    if (error) return false;
    return recorded;
  });
export const validateForYouRecommendations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({ ids: z.array(z.uuid()).max(70) })
      .strict()
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { data: ids, error } = await context.supabase.rpc("home_recommendation_eligible_ids", {
      _ids: data.ids,
    });
    if (error) throw new Error("Eligibility check unavailable");
    return { userId: context.userId, requested: data.ids, eligible: ids ?? [] };
  });

import { useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCurrentUser } from "./useCurrentUser";
import { recordRecommendationInterest } from "@/lib/recommendations.functions";
import { RECOMMENDATION_CONFIG as C } from "@/lib/recommendation-config";
import { engagementStrength, type Candidate, type Interest } from "@/lib/recommendation-ranking";
export function useRecommendationRecorder() {
  const save = useServerFn(recordRecommendationInterest);
  const { user } = useCurrentUser();
  const { mutate } = useMutation({ mutationFn: save, retry: false });
  return (
    kind: "search" | "explicit" | "view",
    intent: Interest = {},
    listingId?: string,
    strength = 1,
  ) => {
    if (!C.collectBehavior || !user) return;
    mutate({ data: { kind, intent, ...(listingId ? { listingId } : {}), strength } });
  };
}
export function useRecommendationView(listing: Candidate | null) {
  const save = useServerFn(recordRecommendationInterest);
  const { user } = useCurrentUser();
  const { mutate } = useMutation({ mutationFn: save, retry: false });
  const id = listing?.id,
    owner = listing?.user_id;
  useEffect(() => {
    if (!C.collectBehavior || !user || !id || owner === user.id) return;
    let elapsed = 0,
      started = document.visibilityState === "visible" ? performance.now() : null,
      sent = false;
    const pause = () => {
      if (started !== null) {
        elapsed += performance.now() - started;
        started = null;
      }
    };
    const flush = () => {
      pause();
      const strength = engagementStrength(elapsed / 1000);
      if (sent || !strength) return;
      sent = true;
      mutate({ data: { kind: "view", listingId: id, strength } });
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") pause();
      else if (!sent) started = performance.now();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [id, owner, user?.id, mutate]);
}

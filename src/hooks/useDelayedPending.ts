import { useEffect, useState } from "react";

export const VISUAL_LOADING_DELAY_MS = 300;

/** Only delays feedback, never the request or ready content. */
export function scheduleLoadingFeedback(show: () => void) {
  const timer = setTimeout(show, VISUAL_LOADING_DELAY_MS);
  return () => clearTimeout(timer);
}

export function useDelayedPending(pending: boolean, identity = "") {
  const [visibleFor, setVisibleFor] = useState<string | null>(null);
  useEffect(() => {
    setVisibleFor(null);
    if (!pending) return;
    return scheduleLoadingFeedback(() => setVisibleFor(identity));
  }, [pending, identity]);
  return pending && visibleFor === identity;
}

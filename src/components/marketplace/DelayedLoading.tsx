import type { ReactNode } from "react";
import { useDelayedPending } from "@/hooks/useDelayedPending";

/** Mount only inside a pending branch; fast responses never paint skeletons. */
export function DelayedLoading({ children }: { children: ReactNode }) {
  return useDelayedPending(true) ? children : null;
}

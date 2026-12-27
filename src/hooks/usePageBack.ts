import { useCallback } from "react";
import { useRouter } from "@tanstack/react-router";
import { backOnePage, pageFallback } from "@/lib/page-navigation";

export function usePageBack(fallback?: string) {
  const router = useRouter();
  return useCallback(() => {
    router.history.flush();
    backOnePage(router.history, fallback ?? pageFallback(router.state.location.pathname));
  }, [router, fallback]);
}

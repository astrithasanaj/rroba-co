import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUser, getCachedUser, useCurrentUser } from "@/hooks/useCurrentUser";
import { inboxHasUnread, notificationExpiryDelay, visibleNotifications, type NotificationInbox } from "@/lib/notification-lifecycle";

export function useNotificationInbox() {
  const { user, loading: authLoading } = useCurrentUser();
  const hydrated = useHydrated();
  const me = hydrated ? user?.id ?? null : null;
  const queryClient = useQueryClient();
  const [now, setNow] = useState(0);
  const key = ["notification-inbox", me] as const;
  const query = useQuery({
    queryKey: key,
    enabled: !!me,
    staleTime: 10_000,
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      if (!me || (await getCurrentUser())?.id !== me) throw new Error("Notification account changed");
      const { data, error } = await supabase.rpc("notification_inbox").abortSignal(signal);
      if (error) throw error;
      if ((await getCurrentUser())?.id !== me) throw new Error("Notification account changed");
      return { ...(data as unknown as Omit<NotificationInbox, "receivedAt">), receivedAt: Date.now() };
    },
  });

  useEffect(() => {
    if (!me) return;
    const queryKey = ["notification-inbox", me];
    let queued: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    let subscribed = false;
    const refresh = () => {
      if (!active) return;
      setNow(Date.now());
      if (queued !== undefined) return;
      queued = setTimeout(() => {
        queued = undefined;
        if (active) void queryClient.invalidateQueries({ queryKey });
      }, 50);
    };
    const visibility = () => { if (document.visibilityState === "visible") refresh(); };
    const channel = supabase.channel(`notifications:${me}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, refresh)
      .subscribe((status) => {
        if (status !== "SUBSCRIBED" || !active) return;
        const state = queryClient.getQueryState(queryKey);
        if (subscribed || (!state?.fetchStatus || state.fetchStatus !== "fetching") && Date.now() - (state?.dataUpdatedAt ?? 0) > 10_000) refresh();
        subscribed = true;
      });
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      clearTimeout(queued);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      void supabase.removeChannel(channel);
      if (getCachedUser()?.id !== me) {
        void queryClient.cancelQueries({ queryKey });
        queryClient.removeQueries({ queryKey });
      }
    };
  }, [me, queryClient]);

  useEffect(() => {
    if (!me || !query.data) return;
    const delay = notificationExpiryDelay(query.data, Date.now());
    if (delay === null) return;
    const timer = setTimeout(() => {
      setNow(Date.now());
      void queryClient.invalidateQueries({ queryKey: ["notification-inbox", me] });
    }, delay + 1);
    return () => clearTimeout(timer);
  }, [me, query.data, queryClient]);

  const inbox = me ? query.data : undefined;
  const items = useMemo(() => inbox ? visibleNotifications(inbox, Math.max(now, Date.now())) : [], [inbox, now]);
  const clock = Math.max(now, inbox?.receivedAt ?? 0, Date.now());
  return {
    me,
    authLoading: !hydrated || authLoading,
    items,
    hasUnread: inbox ? inboxHasUnread(inbox, clock) : false,
    loading: !hydrated || authLoading || (!!me && query.isPending),
    error: query.isError,
    refresh: () => queryClient.invalidateQueries({ queryKey: key }),
  };
}
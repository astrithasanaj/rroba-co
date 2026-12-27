import { useNotificationInbox } from "@/hooks/useNotificationInbox";

/**
 * Shares the owner-scoped inbox and its server-calibrated expiry deadlines.
 */
export function useUnreadNotifications() {
  return useNotificationInbox().hasUnread;
}

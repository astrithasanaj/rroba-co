export type InboxNotification = {
  id: string;
  user_id: string;
  type: string;
  read: boolean;
  data: Record<string, unknown>;
  created_at: string;
  expires_at: string | null;
};

export type NotificationInbox = {
  items: InboxNotification[];
  unread: number;
  unreadForever: number;
  unreadUntil: string | null;
  nextExpiresAt: string | null;
  serverNow: string;
  receivedAt: number;
};

export function notificationServerTime(inbox: NotificationInbox, now: number) {
  return Date.parse(inbox.serverNow) + Math.max(0, now - inbox.receivedAt);
}

export function visibleNotifications(inbox: NotificationInbox, now: number) {
  const serverNow = notificationServerTime(inbox, now);
  return inbox.items.filter((item) => !item.expires_at || Date.parse(item.expires_at) > serverNow);
}

export function inboxHasUnread(inbox: NotificationInbox, now: number) {
  return inbox.unreadForever > 0 || (!!inbox.unreadUntil && Date.parse(inbox.unreadUntil) > notificationServerTime(inbox, now));
}

export function notificationExpiryDelay(inbox: NotificationInbox, now: number) {
  if (!inbox.nextExpiresAt) return null;
  return Math.min(2_147_483_647, Math.max(0, Date.parse(inbox.nextExpiresAt) - notificationServerTime(inbox, now)));
}
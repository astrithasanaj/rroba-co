import { describe, expect, it } from "vitest";
import { inboxHasUnread, notificationExpiryDelay, notificationServerTime, visibleNotifications, type NotificationInbox } from "@/lib/notification-lifecycle";

const now = Date.parse("2026-12-27T14:00:00Z");
function inbox(): NotificationInbox {
  return {
    items: [
      { id: "follow", user_id: "owner", type: "new_follower", read: false, data: {}, created_at: "2026-09-27T14:00:01Z", expires_at: "2026-12-27T14:00:01Z" },
      { id: "like", user_id: "owner", type: "like", read: true, data: {}, created_at: "2026-09-27T14:00:00Z", expires_at: "2026-12-27T14:00:00Z" },
      { id: "message", user_id: "owner", type: "message", read: true, data: {}, created_at: "2020-01-01T00:00:00Z", expires_at: null },
    ],
    unread: 1, unreadForever: 0, unreadUntil: "2026-12-27T14:00:01Z", nextExpiresAt: "2026-12-27T14:00:01Z", serverNow: "2026-12-27T14:00:00Z", receivedAt: now,
  };
}

describe("social notification lifecycle", () => {
  it("removes social feedback exactly at its server-provided calendar deadline", () => {
    expect(visibleNotifications(inbox(), now).map((n) => n.id)).toEqual(["follow", "message"]);
    expect(visibleNotifications(inbox(), now + 1000).map((n) => n.id)).toEqual(["message"]);
  });
  it("preserves unrelated notification types regardless of age", () => {
    expect(visibleNotifications(inbox(), now + 86_400_000).map((n) => n.id)).toEqual(["message"]);
  });
  it("clears unread immediately when the last unread social item expires", () => {
    expect(inboxHasUnread(inbox(), now)).toBe(true);
    expect(inboxHasUnread(inbox(), now + 1000)).toBe(false);
  });
  it("keeps unrelated unread feedback active", () => {
    expect(inboxHasUnread({ ...inbox(), unreadForever: 1 }, now + 1000)).toBe(true);
  });
  it("uses the server clock even if the device clock is years ahead", () => {
    const deviceNow = now + 365 * 86_400_000;
    const shifted = { ...inbox(), receivedAt: deviceNow };
    expect(notificationServerTime(shifted, deviceNow)).toBe(now);
    expect(notificationExpiryDelay(shifted, deviceNow)).toBe(1000);
    expect(visibleNotifications(shifted, deviceNow + 1000).map((n) => n.id)).toEqual(["message"]);
  });
  it("schedules a deadline, not a periodic polling interval", () => {
    expect(notificationExpiryDelay(inbox(), now)).toBe(1000);
    expect(notificationExpiryDelay(inbox(), now + 1000)).toBe(0);
    expect(notificationExpiryDelay({ ...inbox(), nextExpiresAt: null }, now)).toBeNull();
  });
  it("does not reset a notification's read state or timestamp during filtering", () => {
    const data = inbox();
    const before = structuredClone(data);
    visibleNotifications(data, now + 1000);
    expect(data).toEqual(before);
  });
});
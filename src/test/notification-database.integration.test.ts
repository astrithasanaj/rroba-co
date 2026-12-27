import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Opt-in: two freshly created temporary accounts only. Never use customer sessions.
const enabled = !!process.env["NOTIFICATION_RECIPIENT_SESSION"] && !!process.env["NOTIFICATION_ACTOR_SESSION"];
describe.skipIf(!enabled)("isolated live social notification lifecycle", { concurrent: false }, () => {
  let owner: SupabaseClient;
  let actor: SupabaseClient;
  let anon: SupabaseClient;
  let ownerId: string;
  let actorId: string;
  let listingId: string;
  let followId: string;
  let followCreated: string;
  let likeId: string;
  let likeCreated: string;
  const checked = <T,>(result: { data: T; error: unknown }) => {
    expect(result.error).toBeNull();
    return result.data as NonNullable<T>;
  };
  const social = async (type: string) => checked(await owner.from("notifications").select("*").eq("user_id", ownerId).eq("type", type));
  beforeAll(async () => {
    const config = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((line) => line.includes("=")).map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^["']|["']$/g, "")];
    }));
    const url = config["VITE_SUPABASE_URL"];
    const key = config["VITE_SUPABASE_PUBLISHABLE_KEY"];
    const session = (path: string) => JSON.parse(readFileSync(path, "utf8"));
    const a = session(process.env["NOTIFICATION_RECIPIENT_SESSION"]!);
    const b = session(process.env["NOTIFICATION_ACTOR_SESSION"]!);
    expect(a.email).toMatch(/^agent-test\+/);
    expect(b.email).toMatch(/^agent-test\+/);
    ownerId = a.user_id;
    actorId = b.user_id;
    expect(ownerId).not.toBe(actorId);
    const client = (token?: string) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}) });
    owner = client(a.access_token);
    actor = client(b.access_token);
    await actor.realtime.setAuth(b.access_token);
    anon = client();
    const listing = checked(await owner.from("listings").insert({ user_id: ownerId, title: "Isolated notification lifecycle test", category: "Modë & aksesorë", size: "M", price: 1, image_paths: [], status: "draft" }).select("id").single());
    listingId = listing.id;
  });
  afterAll(async () => {
    if (!owner || !actor) return;
    checked(await actor.from("followers").delete().eq("follower_id", actorId).eq("following_id", ownerId));
    if (listingId) {
      checked(await actor.from("listing_likes").delete().eq("user_id", actorId).eq("listing_id", listingId));
      checked(await owner.from("listings").delete().eq("id", listingId).eq("user_id", ownerId));
    }
    checked(await owner.from("notifications").delete().eq("user_id", ownerId));
  });
  it("creates one unread follow notification", async () => {
    checked(await actor.from("followers").insert({ follower_id: actorId, following_id: ownerId }));
    const rows = await social("new_follower");
    expect(rows).toHaveLength(1);
    expect(rows[0].read).toBe(false);
    followId = rows[0].id;
    followCreated = rows[0].created_at;
  });
  it("duplicate follow requests preserve read state and timestamp", async () => {
    checked(await owner.from("notifications").update({ read: true }).eq("id", followId));
    checked(await actor.from("followers").upsert({ follower_id: actorId, following_id: ownerId }, { onConflict: "follower_id,following_id", ignoreDuplicates: true }));
    expect((await social("new_follower")).map((n: any) => [n.id, n.read, n.created_at])).toEqual([[followId, true, followCreated]]);
  });
  it("unfollow removes only its notification; refollow creates a new unread row", async () => {
    checked(await actor.from("followers").delete().eq("follower_id", actorId).eq("following_id", ownerId));
    expect(await social("new_follower")).toHaveLength(0);
    checked(await actor.from("followers").insert({ follower_id: actorId, following_id: ownerId }));
    const rows = await social("new_follower");
    expect(rows).toHaveLength(1);
    expect(rows[0].id).not.toBe(followId);
    expect(rows[0].read).toBe(false);
  });
  it("creates one like; duplicate likes preserve read state and timestamp", async () => {
    checked(await actor.from("listing_likes").insert({ user_id: actorId, listing_id: listingId }));
    const rows = await social("like");
    expect(rows).toHaveLength(1);
    likeId = rows[0].id;
    likeCreated = rows[0].created_at;
    checked(await owner.from("notifications").update({ read: true }).eq("id", likeId));
    checked(await actor.from("listing_likes").upsert({ user_id: actorId, listing_id: listingId }, { onConflict: "user_id,listing_id", ignoreDuplicates: true }));
    expect((await social("like")).map((n: any) => [n.id, n.read, n.created_at])).toEqual([[likeId, true, likeCreated]]);
  });
  it("unlike removes only its listing's feedback; relike creates a new unread row", async () => {
    checked(await actor.from("listing_likes").delete().eq("user_id", actorId).eq("listing_id", listingId));
    expect(await social("like")).toHaveLength(0);
    expect(await social("new_follower")).toHaveLength(1);
    checked(await actor.from("listing_likes").insert({ user_id: actorId, listing_id: listingId }));
    const rows = await social("like");
    expect(rows).toHaveLength(1);
    expect(rows[0].id).not.toBe(likeId);
    expect(rows[0].read).toBe(false);
  });
  it("inbox and unread are owner-only; recovery data and anonymous inbox are denied", async () => {
    const mine = checked(await owner.rpc("notification_inbox"));
    expect(mine.items).toHaveLength(2);
    expect(mine.unread).toBe(2);
    expect(mine.items.every((n: any) => n.user_id === ownerId)).toBe(true);
    const theirs = checked(await actor.rpc("notification_inbox"));
    expect(theirs.items).toEqual([]);
    expect(theirs.unread).toBe(0);
    expect((await owner.from("notification_lifecycle_rollback").select("id")).error).not.toBeNull();
    expect((await anon.rpc("notification_inbox")).error).not.toBeNull();
  });
  it("database inbox deadlines are three calendar months from creation", async () => {
    const mine = checked(await owner.rpc("notification_inbox"));
    for (const notification of mine.items) {
      const created = new Date(notification.created_at);
      const deadline = new Date(notification.expires_at);
      expect(deadline.getUTCFullYear() * 12 + deadline.getUTCMonth() - (created.getUTCFullYear() * 12 + created.getUTCMonth())).toBe(3);
      // Fresh isolated relationships on today's date are not month-end values.
      expect(deadline.getUTCDate()).toBe(created.getUTCDate());
      expect(deadline.getUTCHours()).toBe(created.getUTCHours());
      expect(deadline.getUTCMinutes()).toBe(created.getUTCMinutes());
    }
  });
  it("another account cannot join the recipient's private change channel", async () => {
    const channel = actor.channel(`notifications:${ownerId}`, { config: { private: true } });
    try {
      const status = await new Promise<string>((resolve) => channel.subscribe((value) => {
        if (value === "SUBSCRIBED" || value === "CHANNEL_ERROR" || value === "TIMED_OUT") resolve(value);
      }));
      expect(status).toBe("CHANNEL_ERROR");
    } finally {
      await actor.removeChannel(channel);
    }
  }, 15_000);
  it("expired existing follows cannot recreate notification feedback", async () => {
    checked(await actor.from("followers").delete().eq("follower_id", actorId).eq("following_id", ownerId));
    checked(await actor.from("followers").insert({ follower_id: actorId, following_id: ownerId, created_at: "2026-08-01T00:00:00Z" }));
    expect(await social("new_follower")).toEqual([]);
  });
  it("listing deletion removes its like feedback without changing the follower relationship", async () => {
    checked(await owner.from("listings").delete().eq("id", listingId).eq("user_id", ownerId));
    expect(await social("like")).toEqual([]);
    const follows = checked(await actor.from("followers").select("id").eq("follower_id", actorId).eq("following_id", ownerId));
    expect(follows).toHaveLength(1);
  });
});
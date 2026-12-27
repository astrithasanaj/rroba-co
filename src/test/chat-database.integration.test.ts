import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Opt in only with freshly created isolated test sessions. Never customer tokens.
const enabled = !!process.env["CHAT_BUYER_SESSION"] && !!process.env["CHAT_SELLER_SESSION"] && !!process.env["CHAT_THIRD_SESSION"];
describe.skipIf(!enabled)("live private product chat", { concurrent: false }, () => {
  let buyer: SupabaseClient;
  let seller: SupabaseClient;
  let third: SupabaseClient;
  let buyerId: string;
  let sellerId: string;
  let thirdId: string;
  let listingId: string;
  let conversationId: string;
  let messageId: string;
  const checked = <T,>(result: { data: T; error: unknown }) => {
    expect(result.error).toBeNull();
    return result.data as NonNullable<T>;
  };
  beforeAll(async () => {
    const config = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((line) => line.includes("=")).map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^["']|["']$/g, "")];
    }));
    const client = (path: string) => {
      const session = JSON.parse(readFileSync(path, "utf8"));
      expect(session.email).toMatch(/^agent-test\+/);
      return { id: session.user_id as string, client: createClient(config["VITE_SUPABASE_URL"]!, config["VITE_SUPABASE_PUBLISHABLE_KEY"]!, {
        auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${session.access_token}` } },
      }) };
    };
    const a = client(process.env["CHAT_BUYER_SESSION"]!);
    const b = client(process.env["CHAT_SELLER_SESSION"]!);
    const c = client(process.env["CHAT_THIRD_SESSION"]!);
    buyer = a.client; buyerId = a.id; seller = b.client; sellerId = b.id; third = c.client; thirdId = c.id;
    expect(new Set([buyerId, sellerId, thirdId]).size).toBe(3);
    listingId = checked(await seller.from("listings").insert({ user_id: sellerId, title: "Isolated chat integration", category: "Veshje", size: "M", price: 1, image_paths: [], status: "draft" }).select("id").single()).id;
  });
  afterAll(async () => {
    if (!seller || !listingId) return;
    if (conversationId) {
      checked(await seller.from("notifications").delete().eq("user_id", sellerId).contains("data", { conversation_id: conversationId }));
      checked(await buyer.from("notifications").delete().eq("user_id", buyerId).contains("data", { conversation_id: conversationId }));
    }
    checked(await seller.from("listings").delete().eq("id", listingId).eq("user_id", sellerId));
  });
  it("creates the correct product-specific conversation and enforces uniqueness", async () => {
    const context = { listing_id: listingId, buyer_id: buyerId, seller_id: sellerId };
    conversationId = checked(await buyer.from("conversations").insert(context).select("id").single()).id;
    expect((await buyer.from("conversations").insert(context)).error?.code).toBe("23505");
    expect((await third.from("conversations").insert({ ...context, buyer_id: thirdId, seller_id: buyerId })).error?.code).toBe("42501");
  });
  it("persists a first message and exposes it to the recipient", async () => {
    messageId = crypto.randomUUID();
    const saved = checked(await buyer.from("messages").insert({ id: messageId, conversation_id: conversationId, sender_id: buyerId, content: "My manual first message" }).select("*").single());
    expect(saved.sender_id).toBe(buyerId);
    expect(saved.read).toBe(false);
    expect(checked(await seller.from("messages").select("*").eq("id", messageId))).toHaveLength(1);
  });
  it("marks read only as recipient and never permits content changes", async () => {
    expect(checked(await buyer.from("messages").update({ read: true }).eq("id", messageId).select("id"))).toHaveLength(0);
    expect(checked(await seller.from("messages").update({ read: true }).eq("id", messageId).select("read"))[0].read).toBe(true);
    expect((await seller.from("messages").update({ content: "tampered" }).eq("id", messageId)).error?.code).toBe("42501");
    expect(checked(await buyer.from("messages").select("content").eq("id", messageId).single()).content).toBe("My manual first message");
  });
  it("rejects third-party reads, sends, and author impersonation", async () => {
    expect(checked(await third.from("conversations").select("id").eq("id", conversationId))).toHaveLength(0);
    expect(checked(await third.from("messages").select("id").eq("conversation_id", conversationId))).toHaveLength(0);
    expect((await third.from("messages").insert({ conversation_id: conversationId, sender_id: thirdId, content: "not allowed" })).error?.code).toBe("42501");
    expect((await buyer.from("messages").insert({ conversation_id: conversationId, sender_id: sellerId, content: "impersonation" })).error?.code).toBe("42501");
  });
  it("persists replies and never duplicates a retried stable message ID", async () => {
    checked(await seller.from("messages").insert({ conversation_id: conversationId, sender_id: sellerId, content: "Seller reply" }));
    expect((await buyer.from("messages").insert({ id: messageId, conversation_id: conversationId, sender_id: buyerId, content: "My manual first message" })).error?.code).toBe("23505");
    const rows = checked(await buyer.from("messages").select("*").eq("conversation_id", conversationId).order("created_at"));
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.content)).toEqual(["My manual first message", "Seller reply"]);
    const notification = checked(await buyer.from("notifications").select("id").eq("type", "message").contains("data", { conversation_id: conversationId }));
    expect(notification).toHaveLength(1);
  });
});
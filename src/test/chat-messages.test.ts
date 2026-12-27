import { describe, expect, it, vi } from "vitest";
import { draftAfterAcknowledgement, mergeChatMessages, pendingChatMessage, persistChatMessage } from "@/lib/chat-messages";

const pending = { id: "stable", conversation_id: "product-chat", sender_id: "buyer", content: "My own question" };
const saved = { id: pending.id, sender_id: pending.sender_id, content: pending.content, created_at: "2026-12-27T14:00:00Z" };
describe("manual, acknowledged chat sending", () => {
  it("never submits empty or whitespace-only drafts", () => {
    const id = vi.fn();
    expect(pendingChatMessage(null, " \n\t ", "chat", "buyer", id)).toBeNull();
    expect(id).not.toHaveBeenCalled();
  });
  it("reuses the same message ID on retries", () => {
    const id = vi.fn(() => "new");
    expect(pendingChatMessage(pending, " My own question ", "product-chat", "buyer", id)).toBe(pending);
    expect(id).not.toHaveBeenCalled();
  });
  it("never reuses a message ID across products, senders or changed text", () => {
    expect(pendingChatMessage(pending, "different", "product-chat", "buyer", () => "new")?.id).toBe("new");
    expect(pendingChatMessage(pending, pending.content, "other-chat", "buyer", () => "new")?.id).toBe("new");
    expect(pendingChatMessage(pending, pending.content, "product-chat", "seller", () => "new")?.id).toBe("new");
  });
  it("clears only the acknowledged draft, not newly typed text", () => {
    expect(draftAfterAcknowledgement("  message  ", "  message  ")).toBe("");
    expect(draftAfterAcknowledgement("new draft", "submitted draft")).toBe("new draft");
  });
  it("shows the persisted response without requiring realtime", async () => {
    const find = vi.fn();
    expect(await persistChatMessage({ insert: async () => ({ data: saved, error: null }), find }, pending)).toEqual(saved);
    expect(find).not.toHaveBeenCalled();
  });
  it("reconciles a lost acknowledgement with the original persisted ID", async () => {
    expect(await persistChatMessage({ insert: async () => ({ data: null, error: new Error("network") }), find: async () => ({ data: saved, error: null }) }, pending)).toEqual(saved);
  });
  it("does not report success for a failed save or another sender's row", async () => {
    const failure = new Error("failed");
    await expect(persistChatMessage({ insert: async () => ({ data: null, error: failure }), find: async () => ({ data: { ...saved, sender_id: "other" }, error: null }) }, pending)).rejects.toBe(failure);
    await expect(persistChatMessage({ insert: async () => ({ data: null, error: failure }), find: async () => ({ data: null, error: null }) }, pending)).rejects.toBe(failure);
  });
  it("deduplicates acknowledgements and realtime and preserves history", () => {
    const reply = { ...saved, id: "reply", sender_id: "seller", created_at: "2026-12-27T14:01:00Z" };
    expect(mergeChatMessages([saved], [reply, saved])).toEqual([saved, reply]);
  });
});
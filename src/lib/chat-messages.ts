export type ChatMessage = { id: string; sender_id: string; content: string; created_at: string };
export type PendingChatMessage = { id: string; conversation_id: string; sender_id: string; content: string };

export function mergeChatMessages(previous: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  return [...new Map([...previous, ...incoming].map((message) => [message.id, message])).values()]
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

export function draftAfterAcknowledgement(current: string, submitted: string): string {
  return current === submitted ? "" : current;
}

export function pendingChatMessage(previous: PendingChatMessage | null, draft: string, conversationId: string, senderId: string, createId: () => string): PendingChatMessage | null {
  const content = draft.trim();
  if (!content) return null;
  if (previous?.content === content && previous.conversation_id === conversationId && previous.sender_id === senderId) return previous;
  return { id: createId(), conversation_id: conversationId, sender_id: senderId, content };
}

type Result = { data: ChatMessage | null; error: unknown };
export async function persistChatMessage(store: { insert: (message: PendingChatMessage) => PromiseLike<Result>; find: (id: string) => PromiseLike<Result> }, message: PendingChatMessage): Promise<ChatMessage> {
  const inserted = await store.insert(message);
  if (!inserted.error && inserted.data) return inserted.data;
  // A lost acknowledgement or retry may follow a successful insert. The same
  // client-generated ID is reused; RLS still controls both operations.
  const existing = await store.find(message.id);
  if (!existing.error && existing.data?.sender_id === message.sender_id && existing.data.content === message.content) return existing.data;
  throw inserted.error ?? new Error("Message acknowledgement unavailable");
}
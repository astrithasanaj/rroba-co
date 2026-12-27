import { describe, expect, it } from "vitest";
import { chatViewportHeight } from "@/lib/chat-viewport";

describe("chat viewport: one keyboard compensation", () => {
  it("keeps the closed composer at the parent bottom below the existing safe top", () => {
    expect(chatViewportHeight(793, 59, 852, 852)).toBe(793);
  });
  it("shrinks only history when the visual viewport excludes the keyboard", () => {
    expect(chatViewportHeight(793, 59, 852, 520)).toBe(461);
  });
  it("does not compensate an already resized native WebView twice", () => {
    expect(chatViewportHeight(461, 59, 520, 520)).toBe(461);
  });
  it("never exceeds the available parent or uses negative heights", () => {
    expect(chatViewportHeight(400, 0, 852, 520)).toBe(400);
    expect(chatViewportHeight(793, 59, 852, 40)).toBe(0);
  });
});
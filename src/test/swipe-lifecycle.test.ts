import { describe, expect, it } from "vitest";
import { swipeCompletes, swipeSettleDuration } from "@/lib/swipe-lifecycle";
describe("existing swipe lifecycle", () => {
  it("matches completion timing to the 300ms animation", () => expect(swipeSettleDuration(false)).toBe(300));
  it("does not delay or animate with Reduce Motion", () => expect(swipeSettleDuration(true)).toBe(0));
  it("preserves the existing strict 40 percent completion threshold", () => {
    expect(swipeCompletes(true, 40, 100)).toBe(false);
    expect(swipeCompletes(true, 41, 100)).toBe(true);
    expect(swipeCompletes(false, 100, 100)).toBe(false);
  });
});

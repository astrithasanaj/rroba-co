import { describe, expect, it } from "vitest";
import { usesNativeSwipe } from "@/lib/native-swipe-policy";

describe("Phase 2 native swipe ownership", () => {
  it("leaves the gesture exclusively to detected Despia iOS", () => {
    expect(usesNativeSwipe("Mozilla/5.0 (iPhone) Despia")).toBe(true);
    expect(usesNativeSwipe("Mozilla/5.0 (iPad) DESPIA")).toBe(true);
    expect(usesNativeSwipe("Mozilla/5.0 (iPod) despia")).toBe(true);
  });
  it("preserves normal iOS browsers and all Android environments", () => {
    expect(usesNativeSwipe("Mozilla/5.0 (iPhone) Safari")).toBe(false);
    expect(usesNativeSwipe("Mozilla/5.0 (Linux; Android) Despia")).toBe(false);
    expect(usesNativeSwipe("Mozilla/5.0 (Linux; Android) Chrome")).toBe(false);
  });
  it("does not guess the platform from an absent or custom marker", () => {
    expect(usesNativeSwipe("")).toBe(false);
    expect(usesNativeSwipe("Rroba")).toBe(false);
    expect(usesNativeSwipe("Mozilla/5.0 (Macintosh) Despia")).toBe(false);
    expect(usesNativeSwipe("Despia Android iPhone")).toBe(false);
  });
  it("restores the web gesture when the test flag is disabled", () => {
    expect(usesNativeSwipe("Mozilla/5.0 (iPhone) Despia", false)).toBe(false);
  });
});
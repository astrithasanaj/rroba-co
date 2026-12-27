import { describe, expect, it } from "vitest";
import { toastDefaultDuration, toastTopOffset } from "@/lib/toast-presentation";

describe("toast presentation", () => {
  it("counts the native inset once and clears the rendered header", () => {
    for (const inset of [0, 20, 44, 47, 54, 59, 62]) expect(toastTopOffset(inset, [inset + 72])).toBe(inset + 84);
  });
  it("clears the native inset by 12px without a header", () => {
    expect(toastTopOffset(59, [])).toBe(71);
  });
  it("uses the lowest visible top navigation edge", () => {
    expect(toastTopOffset(59, [111, 131])).toBe(143);
  });
  it("uses the requested default durations", () => {
    expect(toastDefaultDuration("success")).toBe(4000);
    expect(toastDefaultDuration("info")).toBe(4000);
    expect(toastDefaultDuration("warning")).toBe(5000);
    expect(toastDefaultDuration("error")).toBe(6000);
  });
});

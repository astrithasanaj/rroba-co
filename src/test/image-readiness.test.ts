import { describe, expect, it } from "vitest";
import { forgetLoadedImage, rememberLoadedImage, wasImageLoaded } from "@/lib/image-readiness";
describe("ready photo reuse", () => {
  it("only reuses the exact loaded URL; new photos remain pending", () => {
    rememberLoadedImage("loaded-photo");
    expect(wasImageLoaded("loaded-photo")).toBe(true);
    expect(wasImageLoaded("replacement-photo")).toBe(false);
  });
  it("forgets a failed image", () => {
    rememberLoadedImage("failed-photo");
    forgetLoadedImage("failed-photo");
    expect(wasImageLoaded("failed-photo")).toBe(false);
  });
  it("bounds remembered readiness to 128 recently loaded images", () => {
    for (let index = 0; index < 129; index++) rememberLoadedImage(`bounded-${index}`);
    expect(wasImageLoaded("bounded-0")).toBe(false);
    expect(wasImageLoaded("bounded-128")).toBe(true);
  });
});

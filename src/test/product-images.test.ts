import { describe, expect, it } from "vitest";
import { productImageGesture, productImageIndex } from "../components/marketplace/product-image-gestures";

describe("Product-only fullscreen gesture rules", () => {
  it("swipes left to next and right to previous only at fitted scale", () => {
    expect(productImageGesture(-100, 5, 1, false)).toBe("next");
    expect(productImageGesture(100, 5, 1, false)).toBe("previous");
  });
  it("never changes images or dismisses during zoom/pinch", () => {
    expect(productImageGesture(-150, 0, 2, false)).toBe("none");
    expect(productImageGesture(0, 150, 2, false)).toBe("none");
    expect(productImageGesture(-150, 0, 1, true)).toBe("none");
  });
  it("dismisses only for a deliberate downward gesture", () => {
    expect(productImageGesture(10, 130, 1, false)).toBe("close");
    expect(productImageGesture(0, 50, 1, false)).toBe("none");
    expect(productImageGesture(0, -150, 1, false)).toBe("none");
    expect(productImageGesture(90, 110, 1, false)).toBe("none");
  });
  it("keeps first, last and single-image boundaries without wrapping", () => {
    expect(productImageIndex(-1, 4)).toBe(0);
    expect(productImageIndex(4, 4)).toBe(3);
    expect(productImageIndex(2, 4)).toBe(2);
    expect(productImageIndex(1, 1)).toBe(0);
  });
});
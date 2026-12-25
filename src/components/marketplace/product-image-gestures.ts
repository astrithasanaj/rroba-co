/** Product viewer gestures never navigate while pinching or panning. */
export function productImageGesture(dx: number, dy: number, scale: number, multiTouch: boolean) {
  if (multiTouch || scale > 1.01) return "none";
  if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy) * 1.4) return dx < 0 ? "next" : "previous";
  if (dy >= 100 && dy > Math.abs(dx) * 1.5) return "close";
  return "none";
}

export function productImageIndex(index: number, count: number) {
  return Math.max(0, Math.min(index, Math.max(0, count - 1)));
}
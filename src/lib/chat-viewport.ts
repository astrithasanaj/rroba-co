/** Visual viewport height already excludes the keyboard. Native resizing may
 * also shrink the parent; use the smaller bound, never subtract a keyboard twice.
 * offsetTop is deliberately NOT padding: it describes WebView panning. */
export function chatViewportHeight(parentHeight: number, parentTop: number, innerHeight: number, visualHeight: number): number {
  return Math.max(0, Math.min(parentHeight, Math.min(innerHeight, visualHeight) - Math.max(0, parentTop)));
}
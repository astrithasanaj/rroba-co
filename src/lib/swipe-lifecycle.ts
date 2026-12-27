export const SWIPE_SETTLE_MS = 300;
export function swipeSettleDuration(reducedMotion: boolean) {
  return reducedMotion ? 0 : SWIPE_SETTLE_MS;
}
export function swipeCompletes(active: boolean, distance: number, width: number) {
  return active && width > 0 && distance > width * 0.4;
}

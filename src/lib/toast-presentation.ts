/** Absolute viewport offset: the native inset is counted exactly once. */
export function toastTopOffset(safeTop: number, headerBottoms: number[]) {
  return Math.max(safeTop, ...headerBottoms) + 12;
}

export function toastDefaultDuration(type?: string) {
  return type === "error" ? 6000 : type === "warning" ? 5000 : 4000;
}

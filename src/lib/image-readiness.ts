// Client refs/load events only. No image bytes, storage paths or signing changes.
const loadedImages = new Set<string>();
const MAX_READY_IMAGES = 128;
export function rememberLoadedImage(url: string) {
  if (!url) return;
  loadedImages.delete(url);
  loadedImages.add(url);
  if (loadedImages.size > MAX_READY_IMAGES) {
    const oldest = loadedImages.values().next().value;
    if (oldest) loadedImages.delete(oldest);
  }
}
export function wasImageLoaded(url: string) { return loadedImages.has(url); }
export function forgetLoadedImage(url: string) { loadedImages.delete(url); }

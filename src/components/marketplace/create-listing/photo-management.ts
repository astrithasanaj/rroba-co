import { normalizeFile } from "@/utils/compressImage";
import type { PendingImage } from "./photo-editing";

// The unchanged listing limits are shared by create, edit and the error copy.
export const LISTING_PHOTO_LIMITS = { count: 8, bytes: 10 * 1024 * 1024 } as const;
export type PhotoFailure = "size" | "format" | "empty" | "decode" | "capacity" | "upload";
export type PhotoFailures = Partial<Record<PhotoFailure, number>>;
export const failureCount = (failures: PhotoFailures) => Object.values(failures).reduce((sum, count) => sum + (count ?? 0), 0);
export function validateListingPhoto(file: Pick<File, "size" | "type" | "name">): PhotoFailure | null {
  if (file.size > LISTING_PHOTO_LIMITS.bytes) return "size";
  if (file.size === 0) return "empty";
  if (!["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(file.type) && !/\.(heic|heif)$/i.test(file.name)) return "format";
  return null;
}
/** Reorder identities only: never recreate sources, edit state or storage references. */
export function reorderPhotos<T extends { id: string }>(photos: T[], fromId: string, toId: string): T[] {
  const from = photos.findIndex(photo => photo.id === fromId);
  const to = photos.findIndex(photo => photo.id === toId);
  if (from < 0 || to < 0 || from === to) return photos;
  const next = [...photos];
  const [moving] = next.splice(from, 1);
  if (!moving) return photos;
  next.splice(to, 0, moving);
  return next;
}
export async function prepareListingPhotos(files: File[], available: number) {
  const added: PendingImage[] = [];
  const failures: PhotoFailures = {};
  const reject = (reason: PhotoFailure) => { failures[reason] = (failures[reason] ?? 0) + 1; };
  for (const file of files) {
    const invalid = validateListingPhoto(file);
    if (invalid) { reject(invalid); continue; }
    if (added.length >= available) { reject("capacity"); continue; }
    let originalUrl = "";
    try {
      const source = await normalizeFile(file);
      originalUrl = URL.createObjectURL(source);
      const decoded = new Image();
      decoded.src = originalUrl;
      await decoded.decode();
      added.push({ id: crypto.randomUUID(), originalFile: source, originalUrl, file: source, previewUrl: originalUrl, mime: source.type });
    } catch {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
      reject("decode");
    }
  }
  return { added, failures };
}

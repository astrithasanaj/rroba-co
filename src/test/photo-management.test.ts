import { describe, expect, it } from "vitest";
import { LISTING_PHOTO_LIMITS, failureCount, reorderPhotos, validateListingPhoto } from "../components/marketplace/create-listing/photo-management";
import { changePhoto, type PendingImage } from "../components/marketplace/create-listing/photo-editing";
const photo = (id: string): PendingImage => {
  const file = new File([id], `${id}.jpg`, { type: "image/jpeg" });
  return { id, originalFile: file, originalUrl: `blob:${id}`, file, previewUrl: `blob:${id}`, mime: file.type };
};
describe("Listing photo management rules", () => {
  it("preserves the exact existing 10 MB / eight-photo limits including the size boundary", () => {
    expect(LISTING_PHOTO_LIMITS).toEqual({ count: 8, bytes: 10485760 });
    expect(validateListingPhoto({ name: "valid.jpg", type: "image/jpeg", size: 10485760 })).toBeNull();
    expect(validateListingPhoto({ name: "large.jpg", type: "image/jpeg", size: 10485761 })).toBe("size");
  });
  it("counts every rejected photo once in one batch, not each technical message", () => {
    expect(failureCount({ size: 3 })).toBe(3);
    expect(failureCount({ size: 3, format: 1, empty: 1 })).toBe(5);
    expect(failureCount({})).toBe(0);
  });
  it("distinguishes format, empty and oversize errors and preserves native HEIC MIME fallback", () => {
    expect(validateListingPhoto({ name: "photo.gif", type: "image/gif", size: 5 })).toBe("format");
    expect(validateListingPhoto({ name: "photo.jpg", type: "image/jpeg", size: 0 })).toBe("empty");
    expect(validateListingPhoto({ name: "photo.HEIC", type: "", size: 5 })).toBeNull();
    expect(validateListingPhoto({ name: "photo.heic", type: "", size: 10485761 })).toBe("size");
  });
  it("moves last to first, then first to last, and automatically changes the main photo", () => {
    const photos = [photo("a"), photo("b"), photo("c"), photo("d")];
    const reordered = reorderPhotos(photos, "d", "a");
    expect(reordered.map(item => item.id)).toEqual(["d", "a", "b", "c"]);
    expect(reordered[0]).toBe(photos[3]);
    expect(reorderPhotos(reordered, "d", "c").map(item => item.id)).toEqual(["a", "b", "c", "d"]);
  });
  it("moves any photo across positions without altering crop, zoom, original or edited data", () => {
    const photos = [photo("a"), photo("b"), photo("c"), photo("d")];
    const cropped = changePhoto(photos, { type: "confirm", id: "c", file: new File(["crop"], "crop.png"), previewUrl: "blob:crop", edit: { zoom: 2, area: { x: 20, y: 10, width: 40, height: 50 } } });
    const next = reorderPhotos(cropped, "c", "a");
    expect(next[0]).toBe(cropped[2]);
    expect(next[0]?.edit?.zoom).toBe(2);
    expect(next[0]?.originalFile).toBe(photos[2]?.originalFile);
    expect(next[0]?.previewUrl).toBe("blob:crop");
    expect(next.map(item => item.id)).toEqual(["c", "a", "b", "d"]);
  });
  it("preserves an existing stored photo's path and source without requiring reupload", () => {
    const existing = [{ id: "a", path: "owner/a.webp" }, { id: "b", path: "owner/b.webp" }];
    const next = reorderPhotos(existing, "b", "a");
    expect(next.map(item => item.path)).toEqual(["owner/b.webp", "owner/a.webp"]);
    expect(next[0]).toBe(existing[1]);
  });
  it("an asynchronous append or crop confirmation retains the customer's chosen order", () => {
    const reordered = reorderPhotos([photo("a"), photo("b"), photo("c")], "c", "a");
    const appended = [...reordered, photo("d")];
    const confirmed = changePhoto(appended, { type: "confirm", id: "b", file: new File(["crop"], "crop.png"), previewUrl: "blob:crop", edit: { zoom: 2, area: { x: 0, y: 0, width: 80, height: 100 } } });
    expect(confirmed.map(item => item.id)).toEqual(["c", "a", "b", "d"]);
  });
  it("deleting the first reordered photo promotes the next remaining photo", () => {
    const reordered = reorderPhotos([photo("a"), photo("b"), photo("c")], "c", "a");
    const next = changePhoto(reordered, { type: "remove", id: "c" });
    expect(next.map(item => item.id)).toEqual(["a", "b"]);
  });
  it("stale IDs, plus tile and same-position drops cannot change the order", () => {
    const photos = [photo("a"), photo("b")];
    expect(reorderPhotos(photos, "a", "plus")).toBe(photos);
    expect(reorderPhotos(photos, "removed", "b")).toBe(photos);
    expect(reorderPhotos(photos, "a", "a")).toBe(photos);
  });
});

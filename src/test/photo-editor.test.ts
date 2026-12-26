import { describe, expect, it } from "vitest";
import { changePhoto, cropOutputSize, originalCropRect, type PendingImage, type PhotoEdit } from "../components/marketplace/create-listing/photo-editing";

const edit: PhotoEdit = { area: { x: 20, y: 10, width: 40, height: 50 }, zoom: 2 };
const photo = (id: string): PendingImage => {
  const originalFile = new File([id], `${id}.jpg`, { type: "image/jpeg" });
  return { id, originalFile, originalUrl: `blob:original-${id}`, file: originalFile, previewUrl: `blob:original-${id}`, mime: originalFile.type };
};
const confirmation = (id: string) => ({ type: "confirm" as const, id, file: new File(["crop"], "crop.png", { type: "image/png" }), previewUrl: `blob:crop-${id}`, edit });

describe("Non-destructive create photo state", () => {
  it("confirming a crop preserves cover, order, other photos and the original source", () => {
    const images = [photo("a"), photo("b"), photo("c")];
    const result = changePhoto(images, confirmation("b"));
    expect(result.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(result[0]).toBe(images[0]);
    expect(result[2]).toBe(images[2]);
    expect(result[1]?.originalFile).toBe(images[1]?.originalFile);
    expect(result[1]?.originalUrl).toBe("blob:original-b");
    expect(result[1]?.previewUrl).toBe("blob:crop-b");
  });
  it("re-editing uses the same original, not the previous confirmed output", () => {
    const original = photo("a");
    const first = changePhoto([original], confirmation("a"));
    const second = changePhoto(first, { ...confirmation("a"), edit: { ...edit, zoom: 3 } });
    expect(second[0]?.originalFile).toBe(original.originalFile);
    expect(second[0]?.originalUrl).toBe(original.originalUrl);
    expect(second[0]?.edit?.zoom).toBe(3);
  });
  it("explicitly choosing a cover moves it first with its independent edit intact", () => {
    const images = changePhoto([photo("a"), photo("b"), photo("c")], confirmation("c"));
    const result = changePhoto(images, { type: "main", id: "c" });
    expect(result.map((item) => item.id)).toEqual(["c", "a", "b"]);
    expect(result[0]).toBe(images[2]);
    expect(result[0]?.edit).toEqual(edit);
  });
  it("deleting a non-primary photo keeps the cover, and deleting the cover uses the next photo", () => {
    const images = [photo("a"), photo("b"), photo("c")];
    expect(changePhoto(images, { type: "remove", id: "b" }).map((item) => item.id)).toEqual(["a", "c"]);
    expect(changePhoto(images, { type: "remove", id: "a" }).map((item) => item.id)).toEqual(["b", "c"]);
  });
  it("deleting the last photo returns the empty state", () => {
    expect(changePhoto([photo("a")], { type: "remove", id: "a" })).toEqual([]);
  });
  it("stable identity survives removal and cover reordering before confirmation", () => {
    let images = [photo("a"), photo("b"), photo("c")];
    images = changePhoto(images, { type: "remove", id: "a" });
    images = changePhoto(images, { type: "main", id: "c" });
    images = changePhoto(images, confirmation("b"));
    expect(images.map((item) => item.id)).toEqual(["c", "b"]);
    expect(images[0]?.edit).toBeUndefined();
    expect(images[1]?.edit).toEqual(edit);
  });
  it("a stale save cannot replace another photo", () => {
    const images = [photo("a")];
    expect(changePhoto(images, confirmation("deleted"))).toBe(images);
  });
});

describe("Original-resolution 4:5 crop export geometry", () => {
  it.each([
    [800, 1000, { x: 0, y: 0, width: 100, height: 100 }, { x: 0, y: 0, width: 800, height: 1000 }],
    [2000, 1000, { x: 30, y: 0, width: 40, height: 100 }, { x: 600, y: 0, width: 800, height: 1000 }],
    [1000, 1000, { x: 10, y: 0, width: 80, height: 100 }, { x: 100, y: 0, width: 800, height: 1000 }],
    [1000, 2000, { x: 0, y: 18.75, width: 100, height: 62.5 }, { x: 0, y: 375, width: 1000, height: 1250 }],
  ])("maps portrait/landscape/square/long original %s×%s without distortion", (width, height, area, expected) => {
    expect(originalCropRect(area, width, height)).toEqual(expected);
  });
  it("zooming and panning exports the selected original coordinates", () => {
    expect(originalCropRect({ x: 25, y: 20, width: 40, height: 50 }, 2000, 2000)).toEqual({ x: 500, y: 400, width: 800, height: 1000 });
  });
  it("clamps floating-point edge noise to the original boundaries", () => {
    const rect = originalCropRect({ x: -0.001, y: 50.001, width: 40, height: 50 }, 2000, 2000);
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(1000);
    expect(rect.width / rect.height).toBe(4 / 5);
  });
  it("caps large output at the existing 1200px limit without rounding the aspect ratio", () => {
    expect(cropOutputSize({ x: 0, y: 0, width: 3024, height: 3780 }, 1200, 1200)).toEqual({ width: 960, height: 1200 });
  });
  it("does not upscale ordinary smaller crops", () => {
    expect(cropOutputSize({ x: 0, y: 0, width: 400, height: 500 }, 1200, 1200)).toEqual({ width: 400, height: 500 });
  });
  it("rejects invalid crop values before output", () => {
    expect(() => originalCropRect({ x: NaN, y: 0, width: 100, height: 100 }, 1000, 1000)).toThrow();
    expect(() => originalCropRect({ x: 0, y: 0, width: 0, height: 100 }, 1000, 1000)).toThrow();
  });
});
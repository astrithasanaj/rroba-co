import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({ single: vi.fn(), batch: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: storage.single, createSignedUrls: storage.batch }) } },
}));

beforeEach(() => {
  vi.resetModules();
  storage.single.mockReset().mockImplementation(async (path: string) => ({ data: { signedUrl: `thumb:${path}` } }));
  storage.batch.mockReset().mockImplementation(async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `original:${path}` })) }));
});

describe("Non-cropping product image delivery", () => {
  it("uses first stored image as cover for every shared feed hydration mode after reorder", async () => {
    const { hydrateListings } = await import("@/lib/listings");
    const row = { id: "listing", user_id: "owner", title: "Reordered", price: 10, image_paths: ["c.webp", "a.webp", "b.webp"] } as Parameters<typeof hydrateListings>[0][number];
    const cards = await hydrateListings([row], { mode: "cover", thumbnail: true });
    expect(cards[0]?.coverUrl).toBe("thumb:c.webp");
    expect(cards[0]?.image_paths).toEqual(["c.webp", "a.webp", "b.webp"]);
    const details = await hydrateListings([row]);
    expect(details[0]?.coverUrl).toBe("original:c.webp");
    expect(details[0]?.imageUrls).toEqual(["original:c.webp", "original:a.webp", "original:b.webp"]);
  });
  it("requests 400×500 contain thumbnails without changing signed URL lifetime", async () => {
    const { signPaths } = await import("@/lib/listings");
    await signPaths(["coat.webp"], { thumbnail: true });
    expect(storage.single).toHaveBeenCalledWith("coat.webp", 3600, {
      transform: { width: 400, height: 500, resize: "contain", quality: 70 },
    });
  });
  it("deduplicates concurrent thumbnail requests and reuses their cached URL", async () => {
    const { signPaths } = await import("@/lib/listings");
    const [a, b] = await Promise.all([
      signPaths(["coat.webp", "coat.webp"], { thumbnail: true }),
      signPaths(["coat.webp"], { thumbnail: true }),
    ]);
    expect(a).toEqual(b);
    expect(await signPaths(["coat.webp"], { thumbnail: true })).toEqual(a);
    expect(storage.single).toHaveBeenCalledTimes(1);
  });
  it("never substitutes a grid thumbnail for the original detail source", async () => {
    const { signPaths } = await import("@/lib/listings");
    const thumb = await signPaths(["coat.webp"], { thumbnail: true });
    const detail = await signPaths(["coat.webp"]);
    expect(thumb["coat.webp"]).toBe("thumb:coat.webp");
    expect(detail["coat.webp"]).toBe("original:coat.webp");
    expect(storage.batch).toHaveBeenCalledWith(["coat.webp"], 3600);
    expect(await signPaths(["coat.webp"])).toEqual(detail);
    expect(storage.batch).toHaveBeenCalledTimes(1);
  });
});

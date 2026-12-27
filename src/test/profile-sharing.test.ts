import { describe, expect, it } from "vitest";
import { availableShareTemplates, profileHandle, publicProfileLink, shareableListings } from "@/lib/profile-sharing";
import type { ListingView } from "@/lib/listings";
const now = Date.parse("2026-12-27T15:00:00Z");
const row = (id: string, patch: Partial<ListingView> = {}): ListingView => ({ id, user_id: "viewed-user", status: "active", sold: false, expires_at: "2027-01-01T00:00:00Z", coverUrl: "https://example.com/photo.png", ...patch } as ListingView);
describe("profile sharing boundaries", () => {
  it("always shares the viewed public profile on production, not the preview or viewer", () => {
    expect(publicProfileLink("viewed-user")).toBe("https://rroba.co/user/viewed-user");
    expect(() => publicProfileLink("../private?email=hello")).toThrow();
  });
  it("excludes wrong-owner, sold, expired, hidden, draft, removed and missing-image items", () => {
    expect(shareableListings([row("valid"), row("other", { user_id: "logged-in-user" }), row("sold", { sold: true }), row("expired", { expires_at: "2026-12-01T00:00:00Z" }), row("hidden", { status: "hidden" }), row("draft", { status: "draft" }), row("removed", { status: "removed" }), row("no-photo", { coverUrl: "" })], "viewed-user", now).map(item => item.id)).toEqual(["valid"]);
  });
  it("limits publicly eligible photos to six", () => {
    expect(shareableListings(Array.from({ length: 9 }, (_, i) => row(String(i))), "viewed-user", now)).toHaveLength(6);
  });
  it("keeps classic and minimal when there are no products", () => {
    expect(availableShareTemplates(0)).toEqual(["classic", "minimal"]);
  });
  it("adapts product templates to even one real product", () => {
    expect(availableShareTemplates(1)).toEqual(["classic", "wardrobe", "collage", "minimal"]);
  });
  it("uses the public username and never derives a fallback from email or name", () => {
    expect(profileHandle("seller", "viewed-user")).toBe("@seller");
    expect(profileHandle(null, "abcdef12-3456")).toBe("@user_abcdef12");
  });
});

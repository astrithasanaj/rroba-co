import { describe, expect, it } from "vitest";
import { hasListingEditChanges, type ListingEditState } from "../lib/listing-edit-state";

const original: ListingEditState = {
  category: "Veshje", gender: "Femra", subcategory: "Xhaketa", condition: "I ri",
  title: "Xhakete", description: "Description", brand: "Zara", size: "M",
  color: ["Black", "White"], price: "20", city: "Prishtina", cityId: "city-1",
  delivery: ["Takim", "Dorëzim në shtëpi"], photos: ["owner/a.jpg", "owner/b.jpg"],
};
describe("Edit Listing dirty-only leave confirmation", () => {
  it("does not warn before loading or for unchanged original values", () => {
    expect(hasListingEditChanges(null, original)).toBe(false);
    expect(hasListingEditChanges(original, { ...original })).toBe(false);
  });
  it.each(["category", "gender", "subcategory", "condition", "title", "description", "brand", "size", "price", "city", "cityId"] as const)("warns for a changed %s and stops after restoration", field => {
    const changed = { ...original, [field]: "changed" };
    expect(hasListingEditChanges(original, changed)).toBe(true);
    expect(hasListingEditChanges(original, { ...changed, [field]: original[field] })).toBe(false);
  });
  it("detects color and delivery selections, not selection order", () => {
    expect(hasListingEditChanges(original, { ...original, color: ["Black"] })).toBe(true);
    expect(hasListingEditChanges(original, { ...original, delivery: [] })).toBe(true);
    expect(hasListingEditChanges(original, { ...original, color: [...original.color].reverse(), delivery: [...original.delivery].reverse() })).toBe(false);
  });
  it("detects photo removal, addition and confirmed replacement", () => {
    expect(hasListingEditChanges(original, { ...original, photos: ["owner/a.jpg"] })).toBe(true);
    expect(hasListingEditChanges(original, { ...original, photos: [...original.photos, "new:c"] })).toBe(true);
    expect(hasListingEditChanges(original, { ...original, photos: ["new:a", "owner/b.jpg"] })).toBe(true);
    expect(hasListingEditChanges(original, { ...original, photos: [...original.photos] })).toBe(false);
  });
  it("warns for changed cover/order and stops when the entire order is restored", () => {
    expect(hasListingEditChanges(original, { ...original, photos: [...original.photos].reverse() })).toBe(true);
    expect(hasListingEditChanges(original, { ...original, photos: [...original.photos].reverse().reverse() })).toBe(false);
  });
  it("compares numeric prices without changing validation or confusing blank with zero", () => {
    expect(hasListingEditChanges(original, { ...original, price: "20,00" })).toBe(false);
    expect(hasListingEditChanges({ ...original, price: "0" }, { ...original, price: "" })).toBe(true);
  });
});
/** Editable values only; signed URLs, editor drafts and UI state are not changes. */
export type ListingEditState = {
  category: string;
  gender: string;
  subcategory: string;
  condition: string;
  title: string;
  description: string;
  brand: string;
  size: string;
  color: readonly string[];
  price: string;
  city: string;
  cityId: string | null;
  delivery: readonly string[];
  photos: readonly string[];
};

function comparable(state: ListingEditState) {
  const price = state.price.trim().replace(",", ".");
  return JSON.stringify({
    ...state,
    // The choices are sets, but photo order determines the cover and is significant.
    color: [...state.color].sort(),
    delivery: [...state.delivery].sort(),
    price: price !== "" && Number.isFinite(Number(price)) ? Number(price) : price,
  });
}

export function hasListingEditChanges(original: ListingEditState | null, current: ListingEditState) {
  return original !== null && comparable(original) !== comparable(current);
}
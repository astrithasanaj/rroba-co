export type CreateDetails = {
  category: string;
  subcategory: string;
  condition: string;
  title: string;
  size: string;
  sizeRequired: boolean;
};
export function createDetailErrors(value: CreateDetails): string[] {
  const errors: string[] = [];
  if (!value.title.trim()) errors.push("title");
  if (!value.category || !value.subcategory) errors.push("category");
  if (value.sizeRequired && !value.size.trim()) errors.push("size");
  if (!value.condition) errors.push("condition");
  return errors;
}
export function createPriceValid(price: string): boolean {
  const n = Number(price.replace(",", "."));
  return !!price.trim() && Number.isFinite(n) && n >= 0;
}

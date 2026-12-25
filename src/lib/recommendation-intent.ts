import { CATEGORY_TAXONOMY } from "./category-taxonomy";
import { normalizeInterest, type Interest } from "./recommendation-ranking";
export function isSafeMarketplaceIntent(intent: Interest): boolean {
  return Object.values(intent).every(value => typeof value !== "string" || !/[@+]|\d[\d\s().-]{6,}|https?:|:\/\//i.test(value));
}
/** Match only known marketplace vocabulary; never keep the original query. */
export function structuredSearchIntent(
  text: string,
  brands: readonly string[],
  sizes: readonly string[] = [],
): Interest | null {
  if (/[@+]|\d[\d\s().-]{6,}|https?:|\/|#/.test(text) || text.length > 120) return null;
  let remaining = ` ${normalizeInterest(text)} `;
  const intent: Interest = {};
  const terms: {
    term: string;
    value: string;
    field: "category" | "subcategory" | "brand" | "size";
  }[] = [];
  for (const n of CATEGORY_TAXONOMY) {
    if (n.categories.length === 1)
      terms.push({ term: n.label, value: n.categories[0]!, field: "category" });
    for (const category of n.categories)
      terms.push({ term: category, value: category, field: "category" });
    for (const group of n.groups) {
      terms.push({ term: group.label, value: group.label, field: "subcategory" });
      for (const label of group.children ?? [])
        terms.push({ term: label, value: label, field: "subcategory" });
    }
  }
  const aliases: Record<string, [string, "category" | "subcategory"]> = {
    furniture: ["Interier & mobilie", "category"],
    interior: ["Interier & mobilie", "category"],
    electronics: ["Elektronikë & zë", "category"],
    hobbies: ["Hobi", "category"],
    jackets: ["Xhaketa", "subcategory"],
    sneakers: ["Sportet", "subcategory"],
    shoes: ["Këpucë", "category"],
    dresses: ["Fustane", "subcategory"],
    sofa: ["Mobilje", "subcategory"],
    divan: ["Mobilje", "subcategory"],
  };
  for (const [term, [value, field]] of Object.entries(aliases)) terms.push({ term, value, field });
  for (const brand of brands) terms.push({ term: brand, value: brand, field: "brand" });
  for (const size of sizes) terms.push({ term: size, value: size, field: "size" });
  for (const { term, value, field } of terms.sort((a, b) => b.term.length - a.term.length)) {
    const phrase = ` ${normalizeInterest(term)} `;
    if (!remaining.includes(phrase)) continue;
    if (intent[field] && intent[field] !== value) return null;
    intent[field] = value;
    remaining = remaining.replaceAll(phrase, " ");
  }
  if (remaining.trim() || Object.keys(intent).length === 0) return null;
  return intent;
}

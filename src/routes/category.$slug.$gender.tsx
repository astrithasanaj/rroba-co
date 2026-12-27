import { createFileRoute, redirect } from "@tanstack/react-router";
import { searchString, searchStringList, type GenderTab } from "@/lib/listing-search";
import type { ShortcutId } from "@/lib/explore-shortcuts";

type LegacySearch = {
  subcategories?: string;
  brands?: string[];
  size?: string;
  condition?: string;
  city?: string;
  priceMin?: string;
  priceMax?: string;
};

/** Compatibility entry point: old category links use the shared Explore page. */
export const Route = createFileRoute("/category/$slug/$gender")({
  validateSearch: (search: Record<string, unknown>): LegacySearch => ({
    subcategories: searchString(search.subcategories),
    brands: searchStringList(search.brands),
    size: searchString(search.size),
    condition: searchString(search.condition),
    city: searchString(search.city),
    priceMin: searchString(search.priceMin),
    priceMax: searchString(search.priceMax),
  }),
  beforeLoad: ({ params, search }) => {
    const slug = params.slug;
    const gender = params.gender;
    const childShortcut: ShortcutId | undefined = gender === "vajza" || gender === "djem" || (slug === "femije" && gender === "bebe") ? gender : undefined;
    const genderTab: GenderTab | undefined = childShortcut
      ? "Fëmijë"
      : gender === "femra"
        ? "Femra"
        : gender === "meshkuj"
          ? "Meshkuj"
          : slug === "femije"
            ? "Fëmijë"
            : slug === "mode"
              ? "Femra"
              : undefined;
    const subcategories = search.subcategories
      ?.split(",")
      .filter(Boolean)
      .map((label) => `${slug}::${label}`);
    throw redirect({
      to: "/search",
      replace: true,
      search: {
        cats: childShortcut ? [] : [slug],
        g: genderTab,
        sc: childShortcut,
        subs: subcategories,
        brands: search.brands,
        sizes: search.size ? [search.size] : undefined,
        condition: search.condition,
        city: search.city,
        priceMin: search.priceMin,
        priceMax: search.priceMax,
      },
    });
  },
  component: () => null,
});

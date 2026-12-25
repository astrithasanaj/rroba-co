import { createFileRoute, redirect } from "@tanstack/react-router";

/** Subcategories are selected in place in Explore, not on a separate screen. */
export const Route = createFileRoute("/category/$slug/subcategory")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/search",
      replace: true,
      search: { cats: [params.slug] },
    });
  },
  component: () => null,
});

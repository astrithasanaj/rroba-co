import { createFileRoute, redirect } from "@tanstack/react-router";
import type { GenderTab } from "@/lib/listing-search";

/** The gender choice is now the Femra / Meshkuj / Fëmijë tabs in Explore. */
export const Route = createFileRoute("/category/$slug/choose-gender")({
  beforeLoad: ({ params }) => {
    const gender: GenderTab | undefined = params.slug === "femije" ? "Fëmijë" : params.slug === "mode" ? "Femra" : undefined;
    throw redirect({
      to: "/search",
      replace: true,
      search: { cats: [params.slug], g: gender },
    });
  },
  component: () => null,
});

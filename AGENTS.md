<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep native system-sans text roles in `src/styles.css`, with explicit brand, discovery, creation, product and profile roles; use equal-side-track secondary headers without adding safe-area offsets, so typography stays centralized and controls remain centered.
- Listing filters (text, brands, category, size, price…) are applied only through `applyListingFilters` in `src/lib/listing-search.ts`, and filter state on `/search` and the category results page lives in URL search params, so every list filters identically and survives back navigation.
- Category photo shortcuts on `/search` are defined only in `src/lib/explore-shortcuts.ts` as views over `CATEGORY_TAXONOMY` and stored listing values, so shortcuts never introduce categories or sizes the database does not have.
- Keep Create Listing presentation and navigation in `src/components/marketplace/create-listing`; reuse stored category values and existing publication logic without changing shared Edit/Explore pickers, to isolate selling-only redesigns. Lazy-load its photo cropper; keep stable photo IDs, local normalized originals and confirmed crop parameters separate from lossless cropped files, so re-editing never compounds compression and the existing publisher remains authoritative. Share photo validation, stable-ID sorting and inline errors between create/edit; persist cover order through the existing image_paths array without reuploading unchanged photos.
- Keep For-you recommendation weights and privacy activation in `src/lib/recommendation-config.ts`, deterministic ranking in `recommendation-ranking.ts`, and authenticated access in `recommendations.functions.ts`; isolate organic ranking from paid placement and other feeds to preserve their rules.
- Use `marketplace_listings` plus `listing-availability.ts` for public discovery and purchase eligibility, and one root expiration scheduler in `useListingAvailability.ts`; keep owner/history queries on their existing sources so management and sold history survive availability removal.
- Top insets come from Despia's documented runtime variables with env fallbacks in `src/styles.css`; the root frame owns ordinary pages, fullscreen portals own their viewport inset, and the product gallery uses the root inset with local control positioning, to avoid double spacing without touching bottom positioning.
- Selling brand choices, aliases and category/product/audience associations come only from `src/lib/brand-catalog.ts` through `SellBrandPicker`; use that identity in inventory-only shopping queries and read recent choices only from owner-scoped persisted listings, so catalogue availability never depends on inventory and private history stays isolated.

- Keep toast presentation and live top-navigation measurement centralized in the shared Sonner host; use existing native inset tokens without moving headers or changing toast callers.
- Social notification lifecycle is enforced by database relationship triggers and unique keys; inbox and Home share `useNotificationInbox`, owner-only reads, private data-free change signals and server-clock expiry so cleanup, reconnects and account changes stay consistent.
- Keep chat keyboard sizing local in `useChatViewport`: visual height bounds the existing inset parent, offsetTop is never padding, and Despia autoscroll suppression/document locking lasts only for the thread. All send modalities activate the form's acknowledged handler; diagnostics remain explicit, development-gated and data-free, to avoid native double compensation or duplicate sends.

- Keep dedicated children’s browsing isolated in KidsCategoryPage with kids-browsing helpers; enforce its immutable taxonomy scope through applyListingFilters before counts/limits, so general Explore and adult categories stay unchanged.

- Keep local URL actions as `replace` with scroll preserved, and genuine screens as pushes in the existing TanStack history. Use `usePageBack` for page arrows/swipes and router history for transient sheets/creation steps; keep only per-entry origin metadata in `page-navigation.ts`, never a second stack, so one Back returns to one logical screen.
- Keep the reversible Despia-iOS swipe test in `native-swipe-policy.ts`, requiring runtime and platform markers; gate web handlers and backdrop together without changing history or back buttons, so one gesture has one owner.

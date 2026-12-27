-- The sold_to_user_id column was dropped when buyers moved to public.listing_sales,
-- but this AFTER UPDATE trigger still reads NEW.sold_to_user_id, so every UPDATE on
-- public.listings fails with SQLSTATE 42703. Remove only the dead trigger.
DROP TRIGGER IF EXISTS listings_sold_notify ON public.listings;
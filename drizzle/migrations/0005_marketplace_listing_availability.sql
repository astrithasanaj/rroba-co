CREATE VIEW public.marketplace_listings WITH (security_invoker = true) AS
SELECT l.* FROM public.listings l
JOIN public.public_profiles p ON p.id = l.user_id
WHERE (l.status = 'active' AND NOT l.sold AND l.expires_at > now())
   OR l.status = 'sold'
   OR (l.status = 'active' AND l.sold);
GRANT SELECT ON public.marketplace_listings TO anon, authenticated;
COMMENT ON VIEW public.marketplace_listings IS 'Read-only marketplace availability with existing public seller visibility and caller listing permissions. Sold rows are historical only; discovery callers additionally require active, unsold and unexpired.';
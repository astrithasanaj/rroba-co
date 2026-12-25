CREATE TABLE public.recommendation_interests (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 signature text NOT NULL,
 kind text NOT NULL CHECK (kind IN ('search','explicit','view')),
 listing_id uuid REFERENCES public.listings(id) ON DELETE CASCADE,
 intent jsonb NOT NULL DEFAULT '{}'::jsonb,
 strength numeric NOT NULL DEFAULT 1,
 interaction_count integer NOT NULL DEFAULT 1,
 last_interaction_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, signature)
);
GRANT SELECT, DELETE ON public.recommendation_interests TO authenticated;
GRANT ALL ON public.recommendation_interests TO service_role;
REVOKE ALL ON public.recommendation_interests FROM anon;
ALTER TABLE public.recommendation_interests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own recommendation interests" ON public.recommendation_interests FOR SELECT TO authenticated USING (user_id = (select auth.uid()) AND last_interaction_at > now() - interval '30 days');
CREATE POLICY "Delete own recommendation interests" ON public.recommendation_interests FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX recommendation_interests_user_recent_idx ON public.recommendation_interests(user_id,last_interaction_at DESC);
CREATE INDEX recommendation_interests_listing_idx ON public.recommendation_interests(listing_id);
CREATE INDEX recommendation_interests_retention_idx ON public.recommendation_interests(last_interaction_at);
CREATE INDEX listings_recommendation_category_recent_idx ON public.listings(category,created_at DESC,id) WHERE status='active' AND sold=false;
CREATE INDEX listings_recommendation_brand_recent_idx ON public.listings(lower(btrim(brand)),created_at DESC,id) WHERE status='active' AND sold=false;
CREATE INDEX listing_likes_recommendation_listing_idx ON public.listing_likes(listing_id);
CREATE INDEX listing_saves_recommendation_listing_idx ON public.listing_saves(listing_id);
CREATE FUNCTION public.recommendation_collection_enabled() RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT false $$;
REVOKE ALL ON FUNCTION public.recommendation_collection_enabled() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.recommendation_collection_enabled() TO authenticated,service_role;
CREATE FUNCTION public.record_recommendation_interest(_kind text, _listing_id uuid DEFAULT NULL, _intent jsonb DEFAULT '{}'::jsonb, _strength numeric DEFAULT 1) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid(); sig text;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF NOT public.recommendation_collection_enabled() THEN RETURN false; END IF;
 IF EXISTS (SELECT 1 FROM public.admin_users WHERE user_id=uid) THEN RETURN false; END IF;
 IF _kind NOT IN ('search','explicit','view') OR jsonb_typeof(_intent)<>'object' OR octet_length(_intent::text)>1000 THEN RAISE EXCEPTION 'Invalid interest'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_object_keys(_intent) k WHERE k NOT IN ('category','subcategory','brand','size','gender','minPrice','maxPrice')) THEN RAISE EXCEPTION 'Unsupported interest'; END IF;
 IF _kind='view' THEN
  IF _listing_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.listings l JOIN public.profiles p ON p.id=l.user_id WHERE l.id=_listing_id AND l.user_id<>uid AND l.status='active' AND NOT l.sold AND l.expires_at>now() AND NOT p.is_blocked) THEN RETURN false; END IF;
  _intent := '{}'::jsonb;
 ELSE
  IF _intent='{}'::jsonb OR NOT EXISTS (SELECT 1 FROM public.listings l JOIN public.profiles p ON p.id=l.user_id WHERE l.status='active' AND NOT l.sold AND l.expires_at>now() AND NOT p.is_blocked
   AND (NOT _intent ? 'category' OR l.category=_intent->>'category')
   AND (NOT _intent ? 'subcategory' OR l.subcategory=_intent->>'subcategory')
   AND (NOT _intent ? 'brand' OR lower(btrim(l.brand))=lower(btrim(_intent->>'brand')))
   AND (NOT _intent ? 'size' OR l.size=_intent->>'size')
   AND (NOT _intent ? 'gender' OR l.gender=_intent->>'gender')
   AND (NOT _intent ? 'minPrice' OR l.price>=(_intent->>'minPrice')::numeric)
   AND (NOT _intent ? 'maxPrice' OR l.price<=(_intent->>'maxPrice')::numeric)) THEN RETURN false; END IF;
  _listing_id := NULL;
 END IF;
 sig := md5(_kind || coalesce(_listing_id::text,'') || _intent::text);
 INSERT INTO public.recommendation_interests(user_id,signature,kind,listing_id,intent,strength) VALUES(uid,sig,_kind,_listing_id,_intent,least(1,greatest(0,_strength)))
 ON CONFLICT(user_id,signature) DO UPDATE SET interaction_count=least(10,recommendation_interests.interaction_count+1),strength=greatest(recommendation_interests.strength,excluded.strength),last_interaction_at=now()
 WHERE recommendation_interests.last_interaction_at < now()-interval '30 minutes';
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.record_recommendation_interest(text,uuid,jsonb,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_recommendation_interest(text,uuid,jsonb,numeric) TO authenticated;
CREATE FUNCTION public.purge_recommendation_interests() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ DELETE FROM public.recommendation_interests WHERE last_interaction_at <= now()-interval '30 days' $$;
REVOKE ALL ON FUNCTION public.purge_recommendation_interests() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.purge_recommendation_interests() TO service_role;
SELECT cron.schedule('purge-recommendation-interests','17 3 * * *','select public.purge_recommendation_interests()');
CREATE FUNCTION public.home_recommendation_inputs() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 WITH saves AS MATERIALIZED (
  SELECT jsonb_build_object('item',to_jsonb(l),'at',s.created_at,'strength',1) v,l.category,lower(btrim(l.brand)) brand FROM public.listing_saves s JOIN public.listings l ON l.id=s.listing_id JOIN public.public_profiles p ON p.id=l.user_id WHERE s.user_id=(select auth.uid()) AND l.user_id<>(select auth.uid()) ORDER BY s.created_at DESC LIMIT 40
 ), likes AS MATERIALIZED (
  SELECT jsonb_build_object('item',to_jsonb(l),'at',s.created_at,'strength',1) v,l.category,lower(btrim(l.brand)) brand FROM public.listing_likes s JOIN public.listings l ON l.id=s.listing_id JOIN public.public_profiles p ON p.id=l.user_id WHERE s.user_id=(select auth.uid()) AND l.user_id<>(select auth.uid()) ORDER BY s.created_at DESC LIMIT 40
 ), interests AS MATERIALIZED (
 SELECT r.* FROM public.recommendation_interests r WHERE r.user_id=(select auth.uid()) AND public.recommendation_collection_enabled() AND r.last_interaction_at>now()-interval '30 days' ORDER BY r.last_interaction_at DESC LIMIT 80
 ), categories AS (SELECT category FROM saves UNION SELECT category FROM likes UNION SELECT intent->>'category' FROM interests WHERE intent ? 'category'), brands AS (SELECT brand FROM saves UNION SELECT brand FROM likes UNION SELECT lower(btrim(intent->>'brand')) FROM interests WHERE intent ? 'brand'),
 newest AS (SELECT l.* FROM public.listings l JOIN public.public_profiles p ON p.id=l.user_id WHERE l.status='active' AND NOT l.sold AND l.expires_at>now() ORDER BY l.created_at DESC,l.id LIMIT 80),
 category_pool AS (SELECT l.* FROM public.listings l JOIN public.public_profiles p ON p.id=l.user_id WHERE l.status='active' AND NOT l.sold AND l.expires_at>now() AND l.category IN (SELECT category FROM categories) ORDER BY l.created_at DESC,l.id LIMIT 80),
 brand_pool AS (SELECT l.* FROM public.listings l JOIN public.public_profiles p ON p.id=l.user_id WHERE l.status='active' AND NOT l.sold AND l.expires_at>now() AND lower(btrim(l.brand)) IN (SELECT brand FROM brands) ORDER BY l.created_at DESC,l.id LIMIT 80),
 discovery AS (SELECT x.* FROM (SELECT DISTINCT category FROM public.listings WHERE status='active' AND NOT sold) c CROSS JOIN LATERAL (SELECT l.* FROM public.listings l JOIN public.public_profiles p ON p.id=l.user_id WHERE l.category=c.category AND l.status='active' AND NOT l.sold AND l.expires_at>now() ORDER BY l.created_at DESC,l.id LIMIT 6) x),
 candidates AS (SELECT * FROM newest UNION SELECT * FROM category_pool UNION SELECT * FROM brand_pool UNION SELECT * FROM discovery)
 SELECT jsonb_build_object('candidates',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT * FROM candidates ORDER BY created_at DESC,id LIMIT 280) c),'[]'::jsonb),'saves',coalesce((SELECT jsonb_agg(v) FROM saves),'[]'::jsonb),'likes',coalesce((SELECT jsonb_agg(v) FROM likes),'[]'::jsonb),'interests',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM interests i),'[]'::jsonb))
 $$;
REVOKE ALL ON FUNCTION public.home_recommendation_inputs() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.home_recommendation_inputs() TO authenticated;
CREATE FUNCTION public.home_recommendation_popularity(_ids uuid[]) RETURNS TABLE(listing_id uuid,likes bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT l.id,count(k.listing_id) FROM public.listings l LEFT JOIN public.listing_likes k ON k.listing_id=l.id WHERE l.id=ANY(_ids[1:280]) AND l.status='active' AND NOT l.sold AND l.expires_at>now() GROUP BY l.id $$;
REVOKE ALL ON FUNCTION public.home_recommendation_popularity(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.home_recommendation_popularity(uuid[]) TO service_role;
REVOKE ALL ON FUNCTION public.record_recommendation_interest(text,uuid,jsonb,numeric) FROM authenticated,service_role;
COMMENT ON FUNCTION public.record_recommendation_interest(text,uuid,jsonb,numeric) IS 'DEPRECATED: use service-role-only recorder with verified server user ID';
CREATE FUNCTION public.record_recommendation_interest(_user_id uuid,_kind text,_listing_id uuid DEFAULT NULL,_intent jsonb DEFAULT '{}'::jsonb,_strength numeric DEFAULT 1) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := _user_id; sig text;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=uid AND NOT is_blocked) THEN RAISE EXCEPTION 'Invalid authenticated account'; END IF;
 IF NOT public.recommendation_collection_enabled() THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM public.admin_users WHERE user_id=uid) THEN RETURN false; END IF;
 IF _kind NOT IN ('search','explicit','view') OR jsonb_typeof(_intent)<>'object' OR octet_length(_intent::text)>1000 OR _strength IS NULL OR _strength<0 OR _strength>1 THEN RAISE EXCEPTION 'Invalid interest'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_object_keys(_intent) k WHERE k NOT IN ('category','subcategory','brand','size','gender','minPrice','maxPrice')) THEN RAISE EXCEPTION 'Unsupported interest'; END IF;
 IF _kind='view' THEN
  IF _listing_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.listings l JOIN public.profiles p ON p.id=l.user_id WHERE l.id=_listing_id AND l.user_id<>uid AND l.status='active' AND NOT l.sold AND l.expires_at>now() AND NOT p.is_blocked) THEN RETURN false; END IF;
  _intent := '{}'::jsonb;
 ELSE
  IF _intent='{}'::jsonb OR NOT EXISTS(SELECT 1 FROM public.listings l JOIN public.profiles p ON p.id=l.user_id WHERE l.status='active' AND NOT l.sold AND l.expires_at>now() AND NOT p.is_blocked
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
 WHERE recommendation_interests.last_interaction_at<now()-interval '30 minutes';
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.record_recommendation_interest(uuid,text,uuid,jsonb,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_recommendation_interest(uuid,text,uuid,jsonb,numeric) TO service_role;
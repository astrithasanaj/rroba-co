CREATE UNIQUE INDEX notifications_social_follow_unique ON public.notifications(user_id,(data->>'follower_id')) WHERE type='new_follower';
CREATE UNIQUE INDEX notifications_social_like_unique ON public.notifications(user_id,(data->>'liker_id'),(data->>'listing_id')) WHERE type='like';
CREATE OR REPLACE VIEW public.current_notifications WITH (security_invoker=true) AS SELECT n.*,CASE WHEN type IN ('new_follower','like') THEN created_at+interval '3 months' END expires_at FROM public.notifications n WHERE type NOT IN ('new_follower','like') OR created_at+interval '3 months'>now();
CREATE OR REPLACE FUNCTION public.notify_on_follow() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN INSERT INTO public.notifications(user_id,type,data,created_at) VALUES(NEW.following_id,'new_follower',jsonb_build_object('follower_id',NEW.follower_id),NEW.created_at) ON CONFLICT DO NOTHING; RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.notify_on_like() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE owner_id uuid; BEGIN SELECT user_id INTO owner_id FROM public.listings WHERE id=NEW.listing_id; IF owner_id IS NOT NULL AND owner_id<>NEW.user_id THEN INSERT INTO public.notifications(user_id,type,data,created_at) VALUES(owner_id,'like',jsonb_build_object('listing_id',NEW.listing_id,'liker_id',NEW.user_id),NEW.created_at) ON CONFLICT DO NOTHING; END IF; RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.guard_social_notification() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor text; listing text; started timestamptz;
BEGIN
 IF NEW.type NOT IN ('new_follower','like') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.user_id=OLD.user_id AND NEW.type=OLD.type AND NEW.data=OLD.data AND NEW.created_at=OLD.created_at THEN RETURN NEW; END IF;
 actor:=CASE WHEN NEW.type='new_follower' THEN NEW.data->>'follower_id' ELSE NEW.data->>'liker_id' END; listing:=NEW.data->>'listing_id';
 IF actor IS NULL OR actor !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RAISE EXCEPTION 'Invalid social notification actor'; END IF;
 actor:=actor::uuid::text;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor::uuid) THEN RETURN NULL; END IF;
 IF NEW.type='new_follower' THEN SELECT created_at INTO started FROM public.followers WHERE follower_id=actor::uuid AND following_id=NEW.user_id;
 ELSE
 IF listing IS NULL OR listing !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RAISE EXCEPTION 'Invalid social notification listing'; END IF;
 listing:=listing::uuid::text;
 SELECT k.created_at INTO started FROM public.listing_likes k JOIN public.listings l ON l.id=k.listing_id WHERE k.user_id=actor::uuid AND k.listing_id=listing::uuid AND l.user_id=NEW.user_id AND k.user_id<>l.user_id;
 END IF;
 IF started IS NULL OR started+interval '3 months'<=now() THEN RETURN NULL; END IF;
 NEW.created_at:=started;
 NEW.data:=NEW.data||CASE WHEN NEW.type='new_follower' THEN jsonb_build_object('follower_id',actor) ELSE jsonb_build_object('liker_id',actor,'listing_id',listing) END;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.user_id::text||NEW.type||actor||CASE WHEN NEW.type='like' THEN listing ELSE '' END,0));
 IF EXISTS(SELECT 1 FROM public.notifications n WHERE n.id<>NEW.id AND n.user_id=NEW.user_id AND n.type=NEW.type AND (CASE WHEN n.type='new_follower' THEN n.data->>'follower_id' ELSE n.data->>'liker_id' END)=actor AND (NEW.type<>'like' OR n.data->>'listing_id'=listing)) THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.remove_actor_social_notifications() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN DELETE FROM public.notifications WHERE (type='new_follower' AND data->>'follower_id'=OLD.id::text) OR (type='like' AND data->>'liker_id'=OLD.id::text); DELETE FROM public.notification_lifecycle_rollback WHERE user_id=OLD.id OR (type='new_follower' AND data->>'follower_id'=OLD.id::text) OR (type='like' AND data->>'liker_id'=OLD.id::text); RETURN OLD; END $$;
CREATE OR REPLACE FUNCTION public.purge_social_notifications() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN DELETE FROM public.notifications WHERE type IN ('new_follower','like') AND created_at+interval '3 months'<=now(); DELETE FROM public.notification_lifecycle_rollback WHERE archived_at+interval '30 days'<=now(); END $$;
REVOKE ALL ON FUNCTION public.purge_social_notifications() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.purge_social_notifications() TO service_role;
SELECT cron.schedule('notification-social-retention','23 3 * * *','SELECT public.purge_social_notifications()');
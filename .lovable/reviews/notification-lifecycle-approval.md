# Notification lifecycle approval

## Confirmed findings

The duplicates are stored in the database. The page replaces its notification list on each load and deduplicates record IDs; it does not append the same record repeatedly. There is one follower creation trigger and one listing-like creation trigger, and neither has a corresponding removal trigger. Each new follow/like creates another notification, while unfollow/unlike leaves the earlier notification behind. Notifications have no relationship-level uniqueness protection and no three-month retention job.

The unread badge subscribes only to inserts and updates. The page uses a filtered row-change subscription that cannot reliably handle deleted rows securely. Neither read path excludes expired activity notifications. There are no persisted follower/like preference controls in the inspected implementation; the current settings screen has only local offer/message switches. No preference changes are proposed.

## Read-only production audit

Counts use stable recipient, actor and listing IDs, never display names. Categories below overlap unless explicitly described as non-overlapping.

| Type | Total | Duplicate extras across history | Expired | Obsolete, including expired | Proposed deletion | Unread rows removed | Retained |
|---|---:|---:|---:|---:|---:|---:|---:|
| Follower | 19 | 9 | 17 | 10 | 17 | 0 | 2 |
| Listing like | 12 | 5 | 9 | 10 | 12 | 7 | 0 |
| Total | 31 | 14 | 26 | 20 | 29 | 7 | 2 |

Of the 29 deletion candidates, 26 are expired and 3 additional like notifications are obsolete but not expired. There are no additional duplicate survivors among current, non-expired relationship notifications. Two valid follower notifications remain, both unread. Existing save (1), message (17) and offer (5) notifications are outside this cleanup and remain unchanged. Aggregate unread rows go from 14 to 7 with the audited data; individual accounts' counts depend on their own rows. Actual follow and like records are not deleted or updated.

## Proposed database correction

- Keep the database as the sole social-notification creator.
- Create one current notification per recipient/actor/type; likes also include the listing ID.
- Preserve timestamps and read status on duplicate requests. An unfollow/unlike removes only its matching notification. A genuine refollow/relike creates a new unread notification at the current database timestamp.
- Enforce identity keys, required social IDs and source relationship validity. Add partial unique indexes after the approved cleanup.
- Keep an owner-scoped security-invoker read path that excludes expired social activity immediately using `created_at + interval '3 months'`, and leaves other types unchanged.
- Add one daily SQL cleanup at 03:38 UTC. It runs once per day; visible expiry is immediate, physical deletion can lag by up to 24 hours. No frontend polling.
- Use existing relationship cascades and targeted deletion handling to remove notifications for deleted actors/listings without changing account/listing deletion rules.
- Send data-free private per-recipient realtime events for inserts, updates and deletes. Refetch only the account-scoped inbox and unread state, including reconnect/background return. Preserve mark-as-read and all visual layout.
- Restrict new privileged trigger/cleanup functions, use fixed search paths and preserve existing owner RLS. No public notification access.

## Exact proposed cleanup criteria and SQL

For an active relationship, a notification older than the current relationship creation is obsolete. Among valid current non-expired duplicates, retain the most recent by creation timestamp then ID, unchanged including its read state. Do not create missing notifications retroactively.

The following deletion is proposed, not executed. Immediately before execution it will be re-audited. A private, RLS-protected rollback table would be created first with no application-user grants. The archive insert and deletion are one statement, so failure rolls both back.

```sql
WITH base AS (
  SELECT n.*,
    CASE WHEN type = 'new_follower' THEN data->>'follower_id'
         ELSE data->>'liker_id' END AS actor,
    data->>'listing_id' AS listing
  FROM public.notifications n
  WHERE type IN ('new_follower', 'like')
), flags AS (
  SELECT n.*,
    n.created_at + interval '3 months' <= now() AS expired,
    NOT EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id::text = n.actor
    ) AS missing_actor,
    CASE WHEN type = 'new_follower' THEN NOT EXISTS (
      SELECT 1 FROM public.followers f
      WHERE f.following_id = n.user_id
        AND f.follower_id::text = n.actor
        AND f.created_at <= n.created_at
    ) ELSE NOT EXISTS (
      SELECT 1 FROM public.listing_likes k
      JOIN public.listings l ON l.id = k.listing_id
      WHERE l.user_id = n.user_id
        AND k.user_id::text = n.actor
        AND k.listing_id::text = n.listing
        AND k.created_at <= n.created_at
    ) END AS obsolete
  FROM base n
), valid_rank AS (
  SELECT id,
    row_number() OVER (
      PARTITION BY user_id, type, actor,
        CASE WHEN type = 'like' THEN listing END
      ORDER BY created_at DESC, id DESC
    ) AS rank
  FROM flags
  WHERE NOT expired AND NOT obsolete AND NOT missing_actor
), candidates AS (
  SELECT f.id
  FROM flags f LEFT JOIN valid_rank r USING (id)
  WHERE f.expired OR f.obsolete OR f.missing_actor OR coalesce(r.rank, 0) > 1
), backup AS (
  INSERT INTO public.notification_lifecycle_rollback
    (id, user_id, type, read, data, created_at)
  SELECT n.id, n.user_id, n.type, n.read, n.data, n.created_at
  FROM public.notifications n JOIN candidates c ON c.id = n.id
  ON CONFLICT (id) DO NOTHING
  RETURNING id
)
DELETE FROM public.notifications n
USING backup b
WHERE n.id = b.id;
```

## Recovery

Keep the private rollback copy during verification. A privileged recovery can restore the exact original ID, timestamp and read state, but only after review: restoring obsolete/expired records would deliberately undo the lifecycle correction, and duplicates cannot be restored while uniqueness enforcement remains active. No customer data will be exported or shown. Removing the rollback copy after verification requires separate confirmation.

Schema changes and deletion have not been applied. Automated and isolated-account tests will follow approval. No physical TestFlight verification or publishing is proposed.

## Cross-app rule and checked paths

Rule: one current notification for each active follow or listing like; reversing that action removes only its notification; after three calendar months it leaves the inbox and unread count without changing the underlying relationship.

| Checked screen, flow or mechanism | Current result from code/schema inspection |
|---|---|
| Public profile follow/unfollow (`user.$id.index.tsx`) | Writes only the relationship, not a duplicate frontend notification. Database lacks removal lifecycle. |
| Explore user-search follow/unfollow (`search.tsx`) | Same source-only writes; same database lifecycle gap. |
| User directory (`users.tsx`) | Same source-only writes; same database lifecycle gap. |
| Followers/following lists (`FollowListPage.tsx`) | Same source-only writes; same database lifecycle gap. |
| Home, Explore, product, favorites and wardrobe like controls through `UserCollectionsProvider` | One shared like writer; unlike deletes the like but database leaves its notification. Bookmarks use a separate table and stay unchanged. |
| Follower and like database triggers/functions | One INSERT trigger each, unconditional creation; no DELETE counterpart or notification identity uniqueness. Fails lifecycle. |
| Njoftimet page/load/read/navigation (`notifications.tsx`) | Replaces rows and deduplicates record IDs, so no frontend append duplication. No expiry filter; deletion/reconnect/account refresh incomplete. |
| Home and own-profile unread bell (`useUnreadNotifications.ts`) | Shared unread query; no expiry filter or delete synchronization; async old-account responses are not guarded. |
| Permanent listing deletion (`listing.$id.manage.tsx`) | Existing listing-likes FK cascades delete source likes, but no notification-removal trigger exists. Preserve existing deletion flow. |
| Account deletion (`delete-account.functions.ts`) | Deletes the user's own inbox, likes, follows and listings; other recipients' actor notifications can remain. Preserve deletion flow, enforce notification removal at source. |
| Scheduled jobs (`cron.job`, read live) | Daily listing/rating and recommendation cleanup exist; no social-notification retention job. |
| Notification preferences (`NotificationsView` in profile) | Local offer/message switches only. No persisted follower/like setting found; preserve current behavior. |
| Administrative promotion/credit inserts (`admin.promotions.tsx`) | Separate non-social types; leave creation and retention untouched. |
| Message/offer/save notification types | Existing live rows are excluded from all proposed social cleanup criteria; no changes proposed. |
| Current toast host and push/email channels | Outside the inbox lifecycle request; leave unchanged. |

These are inspection findings, not runtime verification. Future correction is held for the approval requested in the brief.

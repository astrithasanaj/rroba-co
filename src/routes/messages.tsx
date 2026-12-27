import { DelayedLoading } from "@/components/marketplace/DelayedLoading";
import { usePageBack } from "@/hooks/usePageBack";
import { createFileRoute, Link, useHydrated, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, ArrowUp, MessageCircle, Search as SearchIcon, Trash2, Inbox, X } from "lucide-react";
import { MobileShell } from "@/components/marketplace/MobileShell";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { signPaths } from "@/lib/listings";
import { toast } from "sonner";
import { useTranslation } from "@/i18n";
import { useChatViewport } from "@/hooks/useChatViewport";
import { useChatDiagnostics } from "@/hooks/useChatDiagnostics";
import { draftAfterAcknowledgement, mergeChatMessages, pendingChatMessage, persistChatMessage, type PendingChatMessage } from "@/lib/chat-messages";
import "@/components/marketplace/messages.css";

// Design tokens (from src/styles.css)
const INK = "var(--brand-ink)";
const INK_SECONDARY = "var(--brand-ink-secondary)";
const SURFACE = "var(--brand-surface)";
const CREAM_SOFT = "var(--secondary)";
const DIVIDER = "var(--brand-border)";
const ROSE = "var(--brand-rose)";
// Documented specials — kept intentionally
const BRAND_BACKGROUND = "var(--primary)";

const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[color:var(--brand-rose)] focus-visible:ring-offset-[color:var(--brand-surface)]";

type View = "list" | "archive" | "new";
type MessagesSearch = { thread: string | undefined; view: View; tab: "all" | "buy" | "sell" };

export const Route = createFileRoute("/messages")({
  validateSearch: (s: Record<string, unknown>) => ({
    thread: typeof s.thread === "string" ? s.thread : undefined,
    view: (s.view === "archive" || s.view === "new" ? s.view : "list") as View,
    tab: (s.tab === "buy" || s.tab === "sell" ? s.tab : "all") as "all" | "buy" | "sell",
  }),
  component: MessagesPage,
});

type ThreadRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  last_message_at: string;
  archived_by_buyer: boolean;
  archived_by_seller: boolean;
  last_read_buyer_at: string | null;
  last_read_seller_at: string | null;
};

type ThreadView = {
  id: string;
  otherId: string;
  otherName: string;
  otherAvatar: string;
  listingId: string;
  listingTitle: string;
  listingPrice: number | null;
  listingCover: string;
  lastPreview: string;
  lastAt: string;
  unread: boolean;
  isBuyer: boolean;
  archived: boolean;
};

function MessagesPage() {
  const { thread, view, tab } = useSearch({ from: "/messages" });
  const navigate = useNavigate({ from: "/messages" });
  const { user, loading: authLoading } = useCurrentUser();
  const hydrated = useHydrated();
  const me = hydrated ? user?.id ?? null : null;
  const { t } = useTranslation();

  useEffect(() => {
    if (!authLoading && !user) navigate({ to: "/auth" });
  }, [navigate, authLoading, user]);

  if (!me) {
    return (
      <MobileShell>
        <DelayedLoading><div
          className="grid h-[60dvh] place-items-center"
          style={{ backgroundColor: SURFACE }}
          role="status"
          aria-live="polite"
        >
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: INK_SECONDARY }} aria-hidden="true" />
          <span className="sr-only">{t("common.loading")}</span>
        </div></DelayedLoading>
      </MobileShell>
    );
  }

  if (thread) return <Thread key={`${me}:${thread}`} id={thread} me={me} />;
  if (view === "archive") return <ConversationList me={me} mode="archive" tab={tab} />;
  if (view === "new") return <NewMessage me={me} />;
  return <ConversationList me={me} mode="inbox" tab={tab} />;
}

function InboxIcon({ size = 23, color = "var(--brand-ink)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 13l2-7h12l2 7M4 13v5a1 1 0 001 1h14a1 1 0 001-1v-5M4 13h5l1 2h4l1-2h5"
        stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 3v6m0 0l-2-2m2 2l2-2" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function ComposeIcon({ size = 23, color = "var(--brand-ink)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2v-7"
        stroke={color} strokeWidth="1.7" strokeLinecap="round"/>
      <path d="M18.5 2.5a2.121 2.121 0 113 3L12 15l-4 1 1-4 9.5-9.5z"
        stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function BackButton({ onClick, label = "Kthehu" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid h-11 w-11 place-items-center rounded-full transition-transform duration-150 active:scale-[0.97] ${FOCUS_RING}`}
      >
      <ChevronLeft size={24} strokeWidth={1.8} aria-hidden="true" style={{ color: "var(--brand-ink)" }} />
    </button>
  );
}

async function fetchThreads(me: string): Promise<ThreadView[]> {
  const { data: convs, error } = await supabase
    .from("conversations")
    .select("*")
    .or(`buyer_id.eq.${me},seller_id.eq.${me}`)
    .order("last_message_at", { ascending: false });
  if (error) throw error;
  const rows = (convs ?? []) as ThreadRow[];
  if (rows.length === 0) return [];
  const otherIds = Array.from(new Set(rows.map((r) => (r.buyer_id === me ? r.seller_id : r.buyer_id))));
  const listingIds = Array.from(new Set(rows.map((r) => r.listing_id)));
  const [profs, listings, lastMsgs] = await Promise.all([
    supabase.from("public_profiles").select("id,name,avatar_url").in("id", otherIds),
    supabase.from("listings").select("id,title,image_paths,price").in("id", listingIds),
    supabase.from("messages").select("conversation_id,content,created_at,sender_id").in("conversation_id", rows.map((r) => r.id)).order("created_at", { ascending: false }),
  ]);
  if (lastMsgs.error) throw lastMsgs.error;
  const profMap = new Map((profs.data ?? []).map((p) => [p.id, p]));
  const listingMap = new Map((listings.data ?? []).map((l) => [l.id, l]));
  const lastMap = new Map<string, { content: string; created_at: string; sender_id: string }>();
  for (const m of lastMsgs.data ?? []) {
    if (!lastMap.has(m.conversation_id)) lastMap.set(m.conversation_id, m);
  }
  const allCovers = (listings.data ?? []).flatMap((l) => l.image_paths?.[0] ? [l.image_paths[0]] : []);
  const urls = await signPaths(allCovers, { thumbnail: true });

  // Opening a product chat alone must not create an empty recipient inbox row.
  return rows.filter((r) => lastMap.has(r.id)).map((r) => {
    const isBuyer = r.buyer_id === me;
    const otherId = isBuyer ? r.seller_id : r.buyer_id;
    const prof = profMap.get(otherId);
    const listing = listingMap.get(r.listing_id);
    const cover = listing?.image_paths?.[0] ?? "";
    const last = lastMap.get(r.id);
    const lastReadAt = isBuyer ? r.last_read_buyer_at : r.last_read_seller_at;
    const unread = !!last && last.sender_id !== me && (!lastReadAt || new Date(last.created_at) > new Date(lastReadAt));
    const archived = isBuyer ? r.archived_by_buyer : r.archived_by_seller;
    return {
      id: r.id,
      otherId,
      otherName: prof?.name || "Përdorues",
      otherAvatar: prof?.avatar_url || `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(prof?.name || "U")}`,
      listingId: r.listing_id,
      listingTitle: listing?.title || "Artikull",
      listingPrice: listing?.price ?? null,
      listingCover: urls[cover] || "",
      lastPreview: last?.content || "Bisedë e re",
      lastAt: r.last_message_at,
      unread,
      isBuyer,
      archived,
    };
  });
}

function ConversationList({ me, mode, tab }: { me: string; mode: "inbox" | "archive"; tab: "all" | "buy" | "sell" }) {
  const goBack = usePageBack("/messages?view=list&tab=all");
  const navigate = useNavigate({ from: "/messages" });
  const queryClient = useQueryClient();
  const { t: tr, locale } = useTranslation();
  const queryKey = useMemo(() => ["messages-threads", me] as const, [me]);

  const {
    data: threads = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey,
    queryFn: () => fetchThreads(me),
    staleTime: 30_000,
    // Keep showing previous data while background refetching.
  });

  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [swipeId, setSwipeId] = useState<string | null>(null);
  const touchStartX = useRef(0);

  // Debounce realtime-triggered refetches to avoid parallel bursts.
  const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefetch = () => {
    if (refetchTimerRef.current) return;
    refetchTimerRef.current = setTimeout(() => {
      refetchTimerRef.current = null;
      queryClient.invalidateQueries({ queryKey });
    }, 300);
  };

  useEffect(() => {
    const ch = supabase
      .channel(`messages-list:${me}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, scheduleRefetch)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, scheduleRefetch)
      .subscribe();
    return () => {
      if (refetchTimerRef.current) {
        clearTimeout(refetchTimerRef.current);
        refetchTimerRef.current = null;
      }
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  // First-visit skeleton shows from the first frame; on cached returns
  // `threads` is already populated and skeleton never appears.
  const showInitialSkeleton = isPending && threads.length === 0;
  const loadError = isError && threads.length === 0;


  const filtered = useMemo(() => {
    let list = threads.filter((t) => (mode === "archive" ? t.archived : !t.archived));
    if (tab === "buy") list = list.filter((t) => t.isBuyer);
    else if (tab === "sell") list = list.filter((t) => !t.isBuyer);
    return list;
  }, [threads, mode, tab]);

  const setArchived = async (t: ThreadView, archived: boolean) => {
    const patch = t.isBuyer ? { archived_by_buyer: archived } : { archived_by_seller: archived };
    queryClient.setQueryData<ThreadView[]>(queryKey, (prev) =>
      (prev ?? []).map((x) => (x.id === t.id ? { ...x, archived } : x)),
    );
    const { error } = await supabase.from("conversations").update(patch).eq("id", t.id);
    if (error) {
      toast.error(tr("common.something_went_wrong"));
      refetch();
    } else {
      toast.success(archived ? tr("messages.archived_toast") : tr("messages.unarchived_toast"));
    }
  };

  const deleteThread = async (t: ThreadView) => {
    queryClient.setQueryData<ThreadView[]>(queryKey, (prev) =>
      (prev ?? []).filter((x) => x.id !== t.id),
    );
    const { error } = await supabase.from("conversations").delete().eq("id", t.id);
    if (error) { toast.error(tr("common.something_went_wrong")); refetch(); }
    else toast.success(tr("messages.deleted_toast"));
  };

  const startPress = (id: string, e: React.TouchEvent | React.MouseEvent) => {
    const pt = "touches" in e ? e.touches[0] : (e as React.MouseEvent);
    longPressRef.current = setTimeout(() => {
      if (navigator.vibrate) navigator.vibrate(10);
      setMenu({ id, x: pt.clientX, y: pt.clientY });
    }, 500);
  };
  const endPress = () => {
    if (longPressRef.current) clearTimeout(longPressRef.current);
  };

  const onTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchEnd = (id: string) => (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (dx < -60) setSwipeId(id);
    else if (dx > 30) setSwipeId(null);
  };

  const title = mode === "archive" ? tr("messages.title_archive") : tr("messages.title");
  const emptyMsg = mode === "archive" ? tr("messages.empty_archived") : tr("messages.empty_inbox");

  const openThread = (t: ThreadView) => {
    if (swipeId === t.id) { setSwipeId(null); return; }
    navigate({ to: "/messages", search: (prev: MessagesSearch) => ({ ...prev, thread: t.id }) });
  };

  return (
    <MobileShell fixed>
      <div
        className="messages-page"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          backgroundColor: SURFACE,
        }}
      >
        <header
          className="messages-inbox-header type-nav-header"
          style={{ backgroundColor: SURFACE, flexShrink: 0 }}
        >
          {mode === "archive" ? (
            <BackButton label={tr("common.back")} onClick={goBack} />
          ) : null}
          <h1 id="messages-inbox-title" style={{ color: INK }}>{title}</h1>
          {mode === "inbox" ? (
            <div className="messages-header-actions">
              <button
                type="button"
                onClick={() => navigate({ to: "/messages", search: (prev: MessagesSearch) => ({ ...prev, view: "archive", tab }) })}
                aria-label={tr("messages.title_archive")}
                className={`grid h-11 w-11 place-items-center rounded-full transition-transform active:scale-[0.97] ${FOCUS_RING}`}
              >
                <InboxIcon />
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: "/messages", search: (prev: MessagesSearch) => ({ ...prev, view: "new", tab }) })}
                aria-label={tr("messages.new_message")}
                className={`grid h-11 w-11 place-items-center rounded-full transition-transform active:scale-[0.97] ${FOCUS_RING}`}
              >
                <ComposeIcon />
              </button>
            </div>
          ) : <div className="w-11" aria-hidden="true" />}
        </header>

        {mode === "inbox" && (
          <div className="messages-filter-wrap">
            <div
              role="tablist"
              aria-label={tr("messages.filter_threads")}
              className="messages-segments"
            >
              {(["all", "buy", "sell"] as const).map((t) => {
                const active = tab === t;
                const label = t === "all" ? tr("messages.tab_all") : t === "buy" ? tr("messages.tab_buy") : tr("messages.tab_sell");
                return (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => navigate({ to: "/messages", replace: true, resetScroll: false, search: (prev: MessagesSearch) => ({ ...prev, tab: t, view: "list" }) })}
                    className={`messages-segment ${FOCUS_RING}`}
                    style={{
                      fontSize: "0.84375rem",
                      fontWeight: active ? 600 : 500,
                      color: active ? "var(--primary-foreground)" : INK_SECONDARY,
                      backgroundColor: active ? "var(--primary)" : "transparent",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          className="messages-list"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
            paddingBottom: 90,
          }}
        >
          {showInitialSkeleton ? (
            <DelayedLoading>
              <span className="sr-only" role="status" aria-live="polite">{tr("messages.loading_threads_sr")}</span>
              <ul aria-hidden="true">
                {Array.from({ length: 6 }).map((_, i) => (
                  <li
                    key={i}
                    className="messages-skeleton-row"
                  >
                    <div className="h-12 w-12 shrink-0 rounded-full" style={{ backgroundColor: CREAM_SOFT }} />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/2 rounded" style={{ backgroundColor: CREAM_SOFT }} />
                      <div className="h-3 w-3/4 rounded" style={{ backgroundColor: CREAM_SOFT }} />
                    </div>
                    <div className="messages-cover" style={{ backgroundColor: CREAM_SOFT }} />
                  </li>
                ))}
              </ul>
            </DelayedLoading>
          ) : loadError ? (
            <div
              role="alert"
              className="mx-5 mt-10 rounded-2xl border border-dashed p-8 text-center text-sm"
              style={{ borderColor: DIVIDER, color: INK_SECONDARY }}
            >
              <div className="mb-3">{tr("messages.load_error")}</div>
              <button
                type="button"
                onClick={() => { refetch(); }}
                className={`rounded-full px-4 py-2 text-sm font-semibold ${FOCUS_RING}`}
                style={{ background: BRAND_BACKGROUND, color: "var(--primary-foreground)" }}
              >
                {tr("common.retry")}
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div
              role="status"
              aria-live="polite"
              className="messages-empty"
              style={{ color: INK_SECONDARY }}
            >
              <MessageCircle size={34} strokeWidth={1.5} style={{ color: ROSE }} aria-hidden="true" />
              <h2>{mode === "inbox" ? tr("messages.empty_heading") : emptyMsg}</h2>
              {mode === "inbox" && <p>{tr("messages.empty_helper")}</p>}
            </div>
          ) : (
            <ul>
              {filtered.map((t) => (
                <li key={t.id} className="messages-thread-row relative overflow-hidden">
                  <button
                    type="button"
                    onClick={() => { setSwipeId(null); setArchived(t, mode !== "archive"); }}
                    aria-label={mode === "archive" ? tr("messages.unarchive_thread") : tr("messages.archive_thread")}
                    className="absolute right-0 top-0 flex h-full items-center justify-center px-6 text-sm font-semibold transition-opacity"
                    style={{ backgroundColor: ROSE, color: "var(--primary-foreground)", opacity: swipeId === t.id ? 1 : 0, pointerEvents: swipeId === t.id ? "auto" : "none" }}
                  >
                    {mode === "archive" ? tr("messages.unarchive") : tr("messages.archive")}
                  </button>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`${tr("messages.thread_with").replace("{name}", t.otherName)}${t.unread ? tr("messages.unread_suffix") : ""}`}
                    className={`messages-thread-content transition-transform duration-200 ease-out ${FOCUS_RING}`}
                    style={{
                      backgroundColor: SURFACE,
                      transform: swipeId === t.id ? "translateX(-100px)" : "translateX(0)",
                      minHeight: 88,
                    }}
                    onTouchStart={(e) => { onTouchStart(e); startPress(t.id, e); }}
                    onTouchEnd={(e) => { endPress(); onTouchEnd(t.id)(e); }}
                    onTouchMove={endPress}
                    onMouseDown={(e) => startPress(t.id, e)}
                    onMouseUp={endPress}
                    onMouseLeave={endPress}
                    onContextMenu={(e) => { e.preventDefault(); setMenu({ id: t.id, x: e.clientX, y: e.clientY }); }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openThread(t); }
                    }}
                    onClick={() => openThread(t)}
                  >
                    <div className="relative shrink-0" style={{ width: 48, height: 48 }}>
                      <img
                        src={t.otherAvatar}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={48}
                        height={48}
                        className="h-12 w-12 rounded-full object-cover"
                        style={{ backgroundColor: CREAM_SOFT }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="messages-participant"
                        style={{ color: INK, fontWeight: t.unread ? 700 : 600 }}
                      >
                        {t.unread && <span className="messages-unread" aria-label={tr("messages.unread")} />}
                        <span className="truncate">{t.otherName}</span>
                      </p>
                      <span className="sr-only">{t.listingTitle}</span>
                      <p
                        className="messages-preview truncate"
                        style={{
                          color: t.unread ? INK : INK_SECONDARY,
                          fontWeight: t.unread ? 500 : 400,
                          fontStyle: "normal",
                          marginTop: 2,
                        }}
                      >
                        {t.lastPreview}
                      </p>

                    </div>
                    <time className="messages-row-time" dateTime={t.lastAt}>{formatTime(t.lastAt, locale, tr("messages.yesterday"))}</time>
                    {t.listingCover && <img src={t.listingCover} alt={t.listingTitle} loading="lazy" decoding="async" width={52} height={52} className="messages-cover" />}

                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {menu && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} aria-hidden="true" />
            <div
              role="menu"
              className="fixed z-50 overflow-hidden rounded-xl shadow-2xl animate-scale-in"
              style={{
                top: Math.min(menu.y, window.innerHeight - 140),
                left: Math.min(menu.x, window.innerWidth - 200),
                backgroundColor: SURFACE,
                border: `1px solid ${DIVIDER}`,
                minWidth: 180,
              }}
            >
              <button
                type="button"
                role="menuitem"
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm ${FOCUS_RING}`}
                style={{ color: INK, minHeight: 44 }}
                onClick={() => { const t = threads.find((x) => x.id === menu.id); if (t) setArchived(t, !t.archived); setMenu(null); }}
              >
                <Inbox className="h-4 w-4" aria-hidden="true" />
                {mode === "archive" ? tr("messages.unarchive") : tr("messages.archive")}
              </button>
              <div style={{ height: 1, backgroundColor: DIVIDER }} />
              <button
                type="button"
                role="menuitem"
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm ${FOCUS_RING}`}
                style={{ color: ROSE, minHeight: 44 }}
                onClick={() => { const t = threads.find((x) => x.id === menu.id); if (t) deleteThread(t); setMenu(null); }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {tr("common.delete")}
              </button>
            </div>
          </>
        )}
      </div>

      <style>{`
        @keyframes pulse-soft { 0%,100% { opacity: 1 } 50% { opacity: .5 } }
        .animate-pulse-soft { animation: pulse-soft 2s ease-in-out infinite; }
      `}</style>
    </MobileShell>
  );
}


function formatTime(iso: string, locale: string, yesterday: string) {
  const d = new Date(iso);
  const now = new Date();
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.floor((startOfDay(now) - startOfDay(d)) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  if (diffDays === 1) return yesterday;
  if (diffDays < 7) return d.toLocaleDateString(locale, { weekday: "long" });
  return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

type ProfileResult = { id: string; name: string | null; avatar_url: string | null; username?: string | null; city?: string | null };

function NewMessage({ me }: { me: string }) {
  const goBack = usePageBack("/messages?view=list&tab=all");
  const navigate = useNavigate({ from: "/messages" });
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ProfileResult[]>([]);
  const [recent, setRecent] = useState<ProfileResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: convs } = await supabase
        .from("conversations")
        .select("buyer_id,seller_id,last_message_at")
        .or(`buyer_id.eq.${me},seller_id.eq.${me}`)
        .order("last_message_at", { ascending: false })
        .limit(20);
      const others = Array.from(new Set((convs ?? []).map((c) => (c.buyer_id === me ? c.seller_id : c.buyer_id)))).slice(0, 5);
      if (others.length) {
        const { data: profs } = await supabase.from("public_profiles").select("id,name,avatar_url").in("id", others);
        setRecent((profs ?? []) as ProfileResult[]);
      }
    })();
  }, [me]);

  useEffect(() => {
    if (!q.trim()) { setResults([]); return; }
    setLoading(true);
    const handle = setTimeout(async () => {
      const { data } = await supabase
        .from("public_profiles")
        .select("id,name,avatar_url")
        .neq("id", me)
        .ilike("name", `%${q.trim()}%`)
        .limit(20);
      setResults((data ?? []) as ProfileResult[]);
      setLoading(false);
    }, 200);
    return () => clearTimeout(handle);
  }, [q, me]);

  const startChat = async (otherId: string) => {
    const { data: existing } = await supabase
      .from("conversations")
      .select("id")
      .or(`and(buyer_id.eq.${me},seller_id.eq.${otherId}),and(buyer_id.eq.${otherId},seller_id.eq.${me})`)
      .order("last_message_at", { ascending: false })
      .limit(1);
    if (existing && existing.length > 0) {
      navigate({ to: "/messages", search: (prev: MessagesSearch) => ({ ...prev, thread: existing[0].id }) });
      return;
    }
    toast.error(t("messages.start_from_product"));
  };

  const list = q.trim() ? results : recent;

  return (
    <MobileShell fixed>
      <div
        className="messages-page"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          backgroundColor: SURFACE,
        }}
      >
        <header
          className="type-nav-header sticky top-0 z-30"
          style={{ backgroundColor: SURFACE }}
        >
          <button
            type="button"
            onClick={goBack}
            aria-label={t("common.close")}
            className={`grid h-11 w-11 place-items-center rounded-full ${FOCUS_RING}`}
            style={{ backgroundColor: CREAM_SOFT }}
          >
            <X className="h-5 w-5" style={{ color: INK }} aria-hidden="true" />
          </button>
          <h1 className="text-[18px] font-bold" style={{ color: INK }}>{t("messages.new_message")}</h1>
        </header>
        <div className="px-5 pb-3">
          <label className="sr-only" htmlFor="new-message-search">{t("messages.search_user_label")}</label>
          <div className="flex items-center gap-2 rounded-full px-4" style={{ backgroundColor: CREAM_SOFT, minHeight: 44 }}>
            <SearchIcon className="h-4 w-4" style={{ color: INK_SECONDARY }} aria-hidden="true" />
            <input
              id="new-message-search"
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("messages.search_user_placeholder")}
              className="flex-1 bg-transparent text-sm outline-none"
              style={{ color: INK, minHeight: 44 }}
              inputMode="search"
              enterKeyHint="search"
            />
          </div>
        </div>
        {!q.trim() && recent.length > 0 && (
          <p className="px-5 pb-2 pt-2 text-xs font-semibold" style={{ color: INK_SECONDARY }}>{t("messages.recent_contacts")}</p>
        )}
        {loading ? (
          <div className="grid place-items-center py-10" role="status" aria-live="polite">
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: INK_SECONDARY }} aria-hidden="true" />
            <span className="sr-only">{t("messages.searching")}</span>
          </div>
        ) : list.length === 0 ? (
          <p role="status" aria-live="polite" className="px-5 py-10 text-center text-sm" style={{ color: INK_SECONDARY }}>
            {q.trim() ? t("messages.no_users_found") : t("messages.no_contacts_yet")}
          </p>
        ) : (
          <ul>
            {list.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => startChat(p.id)}
                  className={`flex w-full items-center gap-3 px-5 py-3 text-left transition-transform active:scale-[0.98] ${FOCUS_RING}`}
                  style={{ borderBottom: `1px solid ${DIVIDER}`, minHeight: 60 }}
                >
                  <img
                    src={p.avatar_url || `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(p.name || "U")}`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-11 w-11 rounded-full object-cover"
                    style={{ backgroundColor: CREAM_SOFT }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" style={{ color: INK }}>{p.name || t("messages.user_fallback")}</p>
                    {p.city && <p className="truncate text-xs" style={{ color: INK_SECONDARY }}>{p.city}</p>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </MobileShell>
  );
}

type MessageRow = { id: string; sender_id: string; content: string; created_at: string };

function Thread({ id, me }: { id: string; me: string }) {
  const goBack = usePageBack("/messages?view=list&tab=all");
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const [info, setInfo] = useState<{
    otherName: string; otherAvatar: string; listingId: string; listingTitle: string; listingPrice: number | null; listingCover: string; isBuyer: boolean;
  } | null>(null);
  const [msgs, setMsgs] = useState<MessageRow[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputBarRef = useRef<HTMLFormElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const chatPageRef = useRef<HTMLDivElement>(null);
  const didInitialScroll = useRef(false);
  const nearBottomRef = useRef(true);
  const lastOwnSendRef = useRef(0);
  const sendLock = useRef(false);
  const pendingRef = useRef<PendingChatMessage | null>(null);
  const pointerSend = useRef(false);
  const diagnostics = useChatDiagnostics(chatPageRef);

  useEffect(() => {
    let active = true;
    let isBuyerCurrent: boolean | null = null;
    const load = async () => {
      const { data: conv, error: convErr } = await supabase.from("conversations").select("*").eq("id", id).maybeSingle();
      if (convErr || !conv) { if (active) { setLoading(false); setLoadError(!conv); } return; }
      const isBuyer = conv.buyer_id === me;
      isBuyerCurrent = isBuyer;
      const otherId = isBuyer ? conv.seller_id : conv.buyer_id;
      const [prof, listing, msgRes] = await Promise.all([
        supabase.from("public_profiles").select("name,avatar_url").eq("id", otherId).maybeSingle(),
        supabase.from("listings").select("title,price,image_paths").eq("id", conv.listing_id).maybeSingle(),
        supabase.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: true }),
      ]);
      const cover = listing.data?.image_paths?.[0] ?? "";
      const urls = cover ? await signPaths([cover], { thumbnail: true }) : {};
      if (!active) return;
      setInfo({
        otherName: prof.data?.name || t("messages.other_user_fallback"),
        otherAvatar: prof.data?.avatar_url || `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(prof.data?.name || "U")}`,
        listingId: conv.listing_id,
        listingTitle: listing.data?.title || t("messages.listing_fallback"),
        listingPrice: listing.data?.price ?? null,
        listingCover: urls[cover] || "",
        isBuyer,
      });
      if (msgRes.error) { setLoadError(true); setLoading(false); return; }
      setLoadError(false);
      const loaded = (msgRes.data ?? []) as MessageRow[];
      setMsgs((prev) => mergeChatMessages(prev, loaded));
      setLoading(false);

      const readPatch = isBuyer
        ? { last_read_buyer_at: new Date().toISOString() }
        : { last_read_seller_at: new Date().toISOString() };
      supabase.from("conversations").update(readPatch).eq("id", id).then(() => {
        queryClient.invalidateQueries({ queryKey: ["messages-threads", me] });
      });
      supabase
        .from("messages")
        .update({ read: true })
        .eq("conversation_id", id)
        .neq("sender_id", me)
        .eq("read", false)
        .then(() => {});
    };
    load();
    const ch = supabase
      .channel(`thread-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` },
        (payload) => {
          const next = payload.new as MessageRow;
          setMsgs((prev) => mergeChatMessages(prev, [next]));
          if (next.sender_id !== me) {
            supabase.from("messages").update({ read: true }).eq("id", next.id).neq("sender_id", me).then(() => {});
            if (isBuyerCurrent !== null) supabase.from("conversations").update(isBuyerCurrent ? { last_read_buyer_at: next.created_at } : { last_read_seller_at: next.created_at }).eq("id", id).then(() => {});
          }
          queryClient.invalidateQueries({ queryKey: ["messages-threads", me] });
        })
      .subscribe((status) => { if (status === "SUBSCRIBED") load(); });
    const reconnect = () => { if (document.visibilityState === "visible") load(); };
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => { active = false; window.removeEventListener("online", reconnect); document.removeEventListener("visibilitychange", reconnect); supabase.removeChannel(ch); };
  }, [id, me]);

  // Track scroll position to avoid forcing users to bottom while reading history
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      nearBottomRef.current = distance < 120;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Scroll to bottom: instant on first paint; on new messages only if user is near bottom or just sent
  useEffect(() => {
    if (loading) return;
    const el = scrollRef.current;
    if (!el) return;
    if (!didInitialScroll.current) {
      el.scrollTop = el.scrollHeight;
      didInitialScroll.current = true;
      nearBottomRef.current = true;
      return;
    }
    const justSent = Date.now() - lastOwnSendRef.current < 1500;
    if (nearBottomRef.current || justSent) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [msgs, loading]);

  useChatViewport(chatPageRef, scrollRef, inputBarRef, nearBottomRef, diagnostics.record);

  useEffect(() => { diagnostics.record("rendered", { count: msgs.length }); }, [msgs, diagnostics.record]);

  // Expand only the composer, never the document or whole application.
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(127, Math.max(46, el.scrollHeight))}px`;
  }, [input]);


  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    diagnostics.record("submit");
    // Capture the textarea itself at activation, including iOS input updates
    // that may not yet have committed a React render.
    const draft = composerRef.current?.value ?? input;
    const pending = pendingChatMessage(pendingRef.current, draft, id, me, () => crypto.randomUUID());
    if (!pending || sendLock.current) { diagnostics.record("submit-blocked", { locked: sendLock.current, empty: !pending }); return; }
    if (loading || loadError || !info) { setSendError(true); diagnostics.record("submit-blocked", { loading, loadError, hasInfo: !!info }); return; }
    sendLock.current = true;
    pendingRef.current = pending;
    setSending(true);
    setSendError(false);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      const authenticated = !sessionError && session?.user.id === me;
      diagnostics.record("session", { authenticated });
      if (!authenticated) throw new Error("Chat session unavailable");
      const saved = await persistChatMessage({
        insert: (message) => {
          diagnostics.record("request");
          return supabase.from("messages").insert(message).select("id,sender_id,content,created_at").abortSignal(controller.signal).single().then((result) => {
            diagnostics.record("response", { status: result.status, hasData: !!result.data, failed: !!result.error });
            return result;
          });
        },
        find: (messageId) => {
          diagnostics.record("reconciliation");
          return supabase.from("messages").select("id,sender_id,content,created_at").eq("id", messageId).eq("conversation_id", id).abortSignal(controller.signal).maybeSingle();
        },
      }, pending);
      diagnostics.record("acknowledged");
      lastOwnSendRef.current = Date.now();
      setMsgs((prev) => mergeChatMessages(prev, [saved]));
      setInput((current) => draftAfterAcknowledgement(current, draft));
      pendingRef.current = null;
      queryClient.invalidateQueries({ queryKey: ["messages-threads", me] });
    } catch (error) {
      diagnostics.record("send-error", { aborted: controller.signal.aborted });
      setSendError(true);
    } finally {
      clearTimeout(timeout);
      sendLock.current = false;
      setSending(false);
    }
  };

  return (
    <MobileShell fixed>
      <div
        ref={chatPageRef}
        className="chat-page rroba-chat"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          backgroundColor: SURFACE,
        }}
      >
        <header
          className="messages-chat-header"
          style={{
            backgroundColor: SURFACE,
            borderBottom: `1px solid ${DIVIDER}`,
            flexShrink: 0,
          }}
        >
          <BackButton label={t("common.back")} onClick={goBack} />
          {info ? (
            <>
              <img
                src={info.otherAvatar}
                alt=""
                loading="eager"
                decoding="async"
                className="h-9 w-9 rounded-full object-cover"
                style={{ backgroundColor: CREAM_SOFT }}
              />
              <div className="min-w-0 flex-1">
                <p className="messages-chat-name truncate" style={{ color: INK }} onClick={diagnostics.enableFromHeader}>{info.otherName}</p>
              </div>

            </>
          ) : (
            <>
              <div className="h-9 w-9 rounded-full" style={{ backgroundColor: CREAM_SOFT }} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="h-3 w-24 rounded" style={{ backgroundColor: CREAM_SOFT }} aria-hidden="true" />
              </div>
              <div className="h-9 w-9 rounded-lg" style={{ backgroundColor: CREAM_SOFT }} aria-hidden="true" />
            </>
          )}
        </header>

        <div className="messages-product-context">
          {info?.listingId ? (
            <Link
              to="/product/$id"
              params={{ id: info.listingId }}
              aria-label={t("messages.listing_aria").replace("{title}", info.listingTitle)}
              className={`messages-product-row ${FOCUS_RING}`}
            >
              {info.listingCover ? (
                <img
                  src={info.listingCover}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="messages-product-image"
                  style={{ backgroundColor: DIVIDER }}
                />
              ) : (
                <div className="messages-product-image" style={{ backgroundColor: CREAM_SOFT }} aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="messages-product-title truncate" style={{ color: INK }}>{info.listingTitle}</p>
                {info.listingPrice != null && <p className="text-sm" style={{ color: INK_SECONDARY }}>{info.listingPrice} €</p>}
              </div>
              <ChevronRight size={20} strokeWidth={1.7} aria-hidden="true" />
            </Link>
          ) : loading ? (
            <div
              aria-hidden="true"
              className="messages-product-row"
              style={{ backgroundColor: CREAM_SOFT, height: 72 }}
            >
              <div className="h-12 w-12 rounded-lg" style={{ backgroundColor: DIVIDER }} />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-2/3 rounded" style={{ backgroundColor: DIVIDER }} />
                <div className="h-3 w-1/4 rounded" style={{ backgroundColor: DIVIDER }} />
              </div>
            </div>
          ) : null}
        </div>

        <div
          ref={scrollRef}
          className="messages-history"
          role="log"
          aria-live="polite"
          aria-label={t("messages.messages_thread_aria")}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
            padding: "12px 16px 16px",
          }}
        >
          {loading ? (
            <div className="grid flex-1 place-items-center" role="status" aria-live="polite">
              <Loader2 className="h-6 w-6 animate-spin" style={{ color: INK_SECONDARY }} aria-hidden="true" />
              <span className="sr-only">{t("messages.loading_sr")}</span>
            </div>
          ) : loadError ? (
            <div role="alert" className="grid flex-1 place-items-center px-6 text-center text-sm" style={{ color: INK_SECONDARY }}>
              {t("messages.thread_not_found")}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {msgs.map((m, i) => {
                const mine = m.sender_id === me;
                const showTime = i === msgs.length - 1 || new Date(msgs[i + 1].created_at).getTime() - new Date(m.created_at).getTime() > 5 * 60 * 1000;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                    <div
                      className="messages-bubble"
                      style={{
                        backgroundColor: mine ? "var(--primary)" : CREAM_SOFT,
                        color: mine ? "var(--primary-foreground)" : INK,
                        borderRadius: 20,
                        overflowWrap: "anywhere",
                        wordBreak: "break-word",
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      <span className="sr-only">{mine ? `${t("messages.you_prefix")} ` : `${info?.otherName ?? t("messages.other_user_fallback")}: `}</span>
                      {m.content}
                    </div>
                    {showTime && (
                      <span className="mt-1 px-1 text-[12px]" style={{ color: INK_SECONDARY }}>
                        <time dateTime={m.created_at}>{formatTime(m.created_at, locale, t("messages.yesterday"))}</time>
                      </span>
                    )}
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <form
          ref={inputBarRef}
          onSubmit={send}
          aria-busy={sending}
          className="messages-composer"
        >
          {sendError && <p id="chat-send-error" role="alert" className="messages-send-error">{t("messages.send_failed")}</p>}
          <label htmlFor="thread-composer" className="sr-only">{t("messages.write_aria")}</label>
          <div className="messages-input-shell">
            <textarea
              ref={composerRef}
              rows={1}
              id="thread-composer"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("messages.write_placeholder")}
              aria-label={t("messages.write_aria")}
              enterKeyHint="send"
              aria-describedby={sendError ? "chat-send-error" : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  inputBarRef.current?.requestSubmit();
                }
              }}
              className="messages-text-input"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending || loading || loadError || !info}
              aria-label={t("messages.send_aria")}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                pointerSend.current = true;
                // Prevent blur, but do not rely on WebKit synthesizing a click
                // after a cancelled pointerdown (the previous implementation did).
                e.preventDefault();
              }}
              onPointerUp={(e) => {
                if (!e.isPrimary || e.button !== 0 || !pointerSend.current) return;
                e.preventDefault();
                const bounds = e.currentTarget.getBoundingClientRect();
                if (e.clientX >= bounds.left && e.clientX <= bounds.right && e.clientY >= bounds.top && e.clientY <= bounds.bottom) {
                  inputBarRef.current?.requestSubmit();
                }
              }}
              onPointerCancel={() => { pointerSend.current = false; }}
              onClick={(e) => {
                // Pointer release already activated the form. Only native
                // keyboard/assistive activation retains the default submit.
                if (pointerSend.current || e.detail > 0) e.preventDefault();
              }}
              onKeyDown={() => { pointerSend.current = false; }}
              className={`messages-send ${FOCUS_RING}`}
            >
              {sending
                ? <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--primary-foreground)" }} aria-hidden="true" />
                : <ArrowUp className="h-5 w-5" style={{ color: "var(--primary-foreground)" }} aria-hidden="true" />}
            </button>
          </div>
          {diagnostics.enabled && <details className="messages-diagnostics">
            <summary>Chat diagnostics (development only)</summary>
            <button type="button" onClick={diagnostics.refresh}>Refresh diagnostics</button>
            <button type="button" onClick={() => {
              const result = diagnostics.refresh();
              void navigator.clipboard?.writeText(result).catch(() => {
                // Manual selection remains available if the WebView denies clipboard access.
              });
            }}>Copy diagnostics</button>
            <textarea aria-label="Diagnostic result" readOnly value={diagnostics.report} />
          </details>}
        </form>
      </div>
    </MobileShell>
  );
}

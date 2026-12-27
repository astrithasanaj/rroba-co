import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getListingClock } from "@/lib/listing-clock.functions";
import { useSheetBack } from "./useSheetBack";
import { Download, Link2, Share2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTranslation } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { applyListingAvailability } from "@/lib/listing-availability";
import { hydrateListings, type ListingRow } from "@/lib/listings";
import { fetchPublicProfile } from "@/lib/profile-queries";
import { SHARE_COLORS, availableShareTemplates, profileHandle, publicProfileLink, shareableListings, type ShareTemplate } from "@/lib/profile-sharing";
import { downloadShareCard, loadShareImage, renderProfileShareCard } from "@/lib/profile-share-renderer";
import { ProfileShareSocialIcon } from "./ProfileShareSocialIcon";
import "./profile-sharing.css";

export function ShareProfileSheet({ open, onOpenChange, profileId }: {
  open: boolean; onOpenChange: (open: boolean) => void; profileId: string;
}) {
  const { close, handleOpenChange } = useSheetBack(open, onOpenChange);
  return <Sheet open={open} onOpenChange={handleOpenChange}>
    <SheetContent side="bottom" hideClose className="profile-share-modal" overlayClassName="profile-share-overlay" aria-describedby="profile-share-description">
      {open && <ProfileShareExperience key={profileId} profileId={profileId} close={() => close()} />}
    </SheetContent>
  </Sheet>;
}
function ProfileShareExperience({ profileId, close }: { profileId: string; close: () => void }) {
  const { t, language } = useTranslation();
  const { user } = useCurrentUser();
  const viewer = user?.id ?? "anonymous";
  const readClock = useServerFn(getListingClock);
  const [tick, setTick] = useState(0);
  const [color, setColor] = useState(0);
  const [template, setTemplate] = useState<ShareTemplate>("classic");
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const carousel = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const native = useRef<((command: string) => unknown) | null>(null);
  const [prepared, setPrepared] = useState<{ key: string; cards: Partial<Record<ShareTemplate, { file: File; url: string }>> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadedImages, setLoadedImages] = useState<{ key: string; images: Map<string, HTMLImageElement>; products: string[] } | null>(null);
  const profileQuery = useQuery({ queryKey: ["share-public-profile", profileId, viewer], queryFn: () => fetchPublicProfile(profileId), staleTime: 0, gcTime: 0 });
  const listingsQuery = useQuery({ queryKey: ["share-public-inventory", profileId, viewer], queryFn: async () => {
    const clock = await readClock();
    const receivedAt = performance.now();
    const { data, error } = await applyListingAvailability(supabase.from("marketplace_listings").select("*").eq("user_id", profileId))
      .order("created_at", { ascending: false }).order("id").limit(6);
    if (error) throw error;
    return { rows: await hydrateListings((data ?? []) as ListingRow[], { thumbnail: false }), now: clock.now, receivedAt };
  }, staleTime: 0, gcTime: 0, refetchInterval: 30_000 });
  const profile = profileQuery.data;
  const handle = profileHandle(profile?.username ?? null, profileId);
  const inventoryData = listingsQuery.data;
  const inventory = inventoryData ? shareableListings(inventoryData.rows, profileId, inventoryData.now + performance.now() - inventoryData.receivedAt) : [];
  useEffect(() => {
    if (!inventoryData) return;
    const now = inventoryData.now + performance.now() - inventoryData.receivedAt;
    const deadlines = inventoryData.rows.map(row => Date.parse(row.expires_at ?? "")).filter(at => at > now);
    if (!deadlines.length) return;
    const timer = window.setTimeout(() => setTick(value => value + 1), Math.max(1, Math.min(...deadlines) - now + 5));
    return () => window.clearTimeout(timer);
  }, [inventoryData, tick]);
  const imageKey = JSON.stringify([profileId, viewer, profile?.avatar_url, inventory.map(row => [row.id, row.coverUrl])]);
  const loaded = loadedImages?.key === imageKey ? loadedImages : null;
  const templates = availableShareTemplates(loaded?.products.length ?? 0);
  const active = templates.includes(template) ? template : "classic";
  const renderKey = JSON.stringify([imageKey, color, language, profile?.name, handle, loaded?.products]);
  const cards = prepared?.key === renderKey ? prepared.cards : null;
  const selected = cards?.[active];
  useEffect(() => {
    document.body.classList.add("profile-share-open");
    if (navigator.userAgent.toLowerCase().includes("despia")) {
      let alive = true;
      void import("despia-native").then(module => { if (alive) native.current = module.default; });
      return () => { alive = false; document.body.classList.remove("profile-share-open"); };
    }
    return () => document.body.classList.remove("profile-share-open");
  }, []);
  useEffect(() => {
    if (!profile || listingsQuery.isPending) return;
    let alive = true;
    const sources = [...new Set([profile.avatar_url, ...inventory.map(row => row.coverUrl)].filter((url): url is string => !!url))];
    void Promise.all(sources.map(async url => {
      try { return [url, await loadShareImage(url)] as const; } catch { return null; }
    })).then(results => {
      if (!alive) return;
      const images = new Map(results.filter((result): result is NonNullable<typeof result> => result !== null));
      setLoadedImages({ key: imageKey, images, products: inventory.map(row => row.coverUrl).filter(url => images.has(url)) });
    });
    return () => { alive = false; };
  // Content identity controls this work; no repeated downloads for the same URLs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageKey, !!profile, listingsQuery.isPending]);
  useEffect(() => {
    if (!loaded || !profile) return;
    let alive = true;
    const urls: string[] = [];
    setFailed(false);
    const available = availableShareTemplates(loaded.products.length);
    void Promise.all(available.map(async kind => {
      const blob = await renderProfileShareCard({ handle, name: profile.name, avatar: profile.avatar_url, images: loaded.products,
        wardrobeHeading: t("profile_sharing.wardrobe"), collageHeading: t("profile_sharing.collage") }, kind, color, loaded.images);
      if (!alive) return null;
      const url = URL.createObjectURL(blob); urls.push(url);
      return [kind, { file: new File([blob], `rroba-${profileId}-${kind}.png`, { type: "image/png" }), url }] as const;
    })).then(results => {
      if (alive) setPrepared({ key: renderKey, cards: Object.fromEntries(results.filter(result => result !== null)) });
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderKey, !!loaded]);
  useLayoutEffect(() => {
    // A newly opened modal always starts on Classic, even when the browser restores scrollers.
    const node = carousel.current;
    if (node) node.scrollLeft = 0;
  }, []);
  useEffect(() => {
    const node = carousel.current;
    if (!node) return;
    const observer = new IntersectionObserver(entries => {
      const entry = entries.find(item => item.isIntersecting && item.intersectionRatio >= .7);
      const kind = entry?.target.getAttribute("data-template") as ShareTemplate | null;
      if (kind) setTemplate(kind);
    }, { root: node, threshold: .7 });
    node.querySelectorAll("[data-template]").forEach(card => observer.observe(card));
    // Adding wardrobe templates must not move the selected profile card.
    const index = templates.indexOf(active);
    const slide = node.querySelector<HTMLElement>(`[data-template="${active}"]`);
    if (slide && index >= 0) node.scrollLeft = slide.offsetLeft - (node.clientWidth - slide.clientWidth) / 2;
    return () => observer.disconnect();
  }, [templates.join(",")]);
  const choose = (kind: ShareTemplate) => {
    setTemplate(kind);
    carousel.current?.querySelector(`[data-template="${kind}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  };
  const copy = async () => {
    if (lock.current) return;
    lock.current = true;
    try { await navigator.clipboard.writeText(publicProfileLink(profileId)); toast.success(t("profile_sharing.copied")); }
    catch { toast.error(t("profile_sharing.copy_error")); }
    finally { lock.current = false; }
  };
  const deliver = async (kind: "save" | "share" | "instagram" | "snapchat") => {
    if (!selected || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const file = selected.file;
      const url = publicProfileLink(profileId);
      if (kind === "instagram" || kind === "snapchat") toast.info(t("profile_sharing.social_fallback"));
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: "Rroba", ...(kind === "save" ? {} : { text: url }) });
      } else if (kind === "share" && native.current) {
        native.current(`shareapp://message?=${encodeURIComponent("Rroba")}&url=${encodeURIComponent(url)}`);
        toast.info(t("profile_sharing.link_only"));
      } else {
        downloadShareCard(file);
        toast.info(t("profile_sharing.download_started"));
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error(t("profile_sharing.share_error"));
    } finally { lock.current = false; setBusy(false); }
  };
  return <>
    <div className="profile-share-header" onPointerDown={event => { gesture.current = { x: event.clientX, y: event.clientY }; }}
      onPointerUp={event => { const start = gesture.current; gesture.current = null; if (start && event.clientY - start.y > 70 && Math.abs(event.clientX - start.x) < 80) close(); }}
      onPointerCancel={() => { gesture.current = null; }}>
      <span className="profile-share-handle" aria-hidden="true" />
      <span /> <SheetTitle>{t("profile_sharing.title")}</SheetTitle>
      <button type="button" className="profile-share-close" onClick={close}>{t("profile_sharing.close")}</button>
    </div>
    <SheetDescription id="profile-share-description" className="sr-only">{t("profile_sharing.description")}</SheetDescription>
    <div className="profile-share-stage">
      <div className="profile-share-carousel" ref={carousel} aria-label={t("profile_sharing.templates")} data-no-swipe-back>
        {templates.map(kind => <div className="profile-share-slide" key={kind} data-template={kind}>
          <div className="profile-share-card">
            {cards?.[kind] ? <img src={cards[kind]?.url} width={1080} height={1920} alt={`${t(`profile_sharing.${kind}_label`)} · ${handle}`} /> :
              <div role="status" className="profile-share-preparing">{failed || (profileQuery.isFetched && !profile) ? t("profile_sharing.prepare_error") : <><Loader2 size={24} className="animate-spin" />{t("profile_sharing.preparing")}</>}</div>}
            {guide && <span className="profile-share-link-guide">{t("profile_sharing.place_link")}</span>}
          </div>
        </div>)}
      </div>
    </div>
    <div className="profile-share-controls">
      <div className="profile-share-colors" aria-label={t("profile_sharing.colors")}>
        {SHARE_COLORS.map((option, index) => <button type="button" key={option.key} aria-label={t(`profile_sharing.color_${option.key}`)} aria-pressed={color === index} onClick={() => setColor(index)}><span style={{ backgroundColor: option.background, color: option.ink }}><i /></span></button>)}
      </div>
      <div className="profile-share-dots">{templates.map(kind => <button type="button" key={kind} aria-label={t(`profile_sharing.${kind}_label`)} aria-pressed={active === kind} onClick={() => choose(kind)}><span /></button>)}</div>
      <label className="profile-share-guide-toggle"><input type="checkbox" checked={guide} onChange={event => setGuide(event.target.checked)} />{t("profile_sharing.link_guide")}</label>
    </div>
    <div className="profile-share-footer">
      <h3>{t("profile_sharing.title")}</h3>
      <div className="profile-share-actions">
        <ShareAction label="Instagram Story" kind="instagram" disabled={!selected || busy} icon={<ProfileShareSocialIcon kind="instagram" />} action={() => deliver("instagram")} />
        <ShareAction label="Snapchat" kind="snapchat" disabled={!selected || busy} icon={<ProfileShareSocialIcon kind="snapchat" />} action={() => deliver("snapchat")} />
        <ShareAction label={t("profile_sharing.save")} disabled={!selected || busy} icon={<Download />} action={() => deliver("save")} />
        <ShareAction label={t("profile_sharing.share_via")} disabled={!selected || busy} icon={busy ? <Loader2 className="animate-spin" /> : <Share2 />} action={() => deliver("share")} />
        <ShareAction label={t("profile_sharing.copy")} disabled={!profile || busy} icon={<Link2 />} action={copy} />
      </div>
    </div>
  </>;
}
function ShareAction({ label, icon, action, disabled, kind = "neutral" }: { label: string; icon: React.ReactNode; action: () => void; disabled: boolean; kind?: string }) {
  return <button type="button" disabled={disabled} onClick={action} className="profile-share-action" aria-label={label}><span className={`profile-share-action-icon profile-share-action-icon--${kind}`}>{icon}</span><span>{label}</span></button>;
}

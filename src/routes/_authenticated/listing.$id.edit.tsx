import { SPORTS_EQUIPMENT_TYPES } from "@/lib/category-taxonomy";
import { ClientOnly } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { PhotoStrip } from "@/components/marketplace/create-listing/PhotoStrip";
import { PhotoUploadNotice, PhotoInstructions } from "@/components/marketplace/create-listing/PhotoUploadNotice";
import { LISTING_PHOTO_LIMITS, prepareListingPhotos, reorderPhotos, type PhotoFailures } from "@/components/marketplace/create-listing/photo-management";
import { releasePhoto, type PendingImage, type PhotoEdit } from "@/components/marketplace/create-listing/photo-editing";
import { useSheetBack } from "@/components/marketplace/useSheetBack";
import { usePageBack } from "@/hooks/usePageBack";
import { hasListingEditChanges, type ListingEditState } from "@/lib/listing-edit-state";
import { createFileRoute, useBlocker, useNavigate, useParams } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Camera, Images, Loader2, X, Grid3x3 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CityPicker } from "@/components/marketplace/CityPicker";
import {
  SizePickerSheet,
  resolveSizeKind,
  sizeKindHidden,
} from "@/components/marketplace/SizePickerSheet";
import { ColorPickerSheet, COLOR_OPTIONS } from "@/components/marketplace/ColorPickerSheet";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SellBrandPicker } from "@/components/marketplace/SellBrandPicker";
import { useTranslation } from "@/i18n";
import { tCategory } from "@/i18n/tCategory";
import { SwipeBackWrapper } from "@/components/SwipeBackWrapper";
import { compressImage, PRODUCT_IMAGE_OPTIONS } from "@/utils/compressImage";

export const Route = createFileRoute("/_authenticated/listing/$id/edit")({
  head: () => ({ meta: [{ title: "Edit listing · Rroba" }, { name: "description", content: "Edit your listing and manage its photos on Rroba." }, { property: "og:title", content: "Edit listing · Rroba" }, { property: "og:description", content: "Manage your listing on Rroba." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (
    <SwipeBackWrapper>
      <EditListingPage />
    </SwipeBackWrapper>
  ),
});

// Brand tokens — mirror sell.tsx so create + edit share the same visual language.
const PAGE = "var(--brand-surface)";
const CARD = "var(--brand-surface)";
const INK = "var(--brand-ink)";
const MUTED = "var(--brand-ink-muted)";
const CORAL_GRADIENT = "linear-gradient(120deg, var(--brand-coral), var(--brand-rose))";
const DIVIDER = "var(--brand-border)";
const ROSE = "var(--brand-rose)";
// Single source for keyboard focus-ring styling across edit.tsx (matches sell.tsx).
const FOCUS_CLASS = "focus:outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ring)_35%,transparent)]";
const SAFE_BOTTOM = "calc(1.5rem + env(safe-area-inset-bottom))";
const OVERLAY_GLYPH = "#ffffff"; // intentional white glyph on dark/gradient badges & CTAs
const OVERLAY_MUTED = "rgba(255,255,255,0.72)"; // muted glyph on gradient (condition subtitle)
const MAX_PHOTOS = LISTING_PHOTO_LIMITS.count;
const PhotoEditor = lazy(() => import("@/components/marketplace/create-listing/PhotoEditor"));

const CONDITIONS = [
  { value: "I ri", subtitle: "Kurrë i përdorur" },
  { value: "Mirë përdorur", subtitle: "Shenja të lehta përdorimi" },
  { value: "Përdorur", subtitle: "Shenja të dukshme përdorimi" },
  { value: "Shumë përdorur", subtitle: "Shenja të forta përdorimi" },
];

type GenderMode = "adult" | "kids" | false;
type Category = { id: string; label: string; genderMode: GenderMode };

const CATEGORIES: Category[] = [
  { id: "Veshje", label: "Veshje", genderMode: "adult" },
  { id: "Këpucë", label: "Këpucë", genderMode: "adult" },
  { id: "Çanta", label: "Çanta", genderMode: "adult" },
  { id: "Aksesorë", label: "Aksesorë", genderMode: "adult" },
  { id: "Fëmijë & bebe", label: "Fëmijë & bebe", genderMode: "kids" },
  { id: "Outdoor & sport", label: "Sport & pajisje", genderMode: false },
  { id: "Art & dizajn", label: "Art & dizajn", genderMode: false },
  { id: "Elektronikë & zë", label: "Elektronikë & zë", genderMode: false },
  { id: "Interier & mobilie", label: "Interier & mobilie", genderMode: false },
];

const ADULT_GENDERS = ["Femra", "Meshkuj", "Uniseks"];
const KIDS_GENDERS = ["Vajza", "Djem", "Të dyja"];

function getSubcategories(category: string, gender: string): string[] {
  switch (category) {
    case "Veshje":
      if (gender === "Femra")
        return [
          "Bluza",
          "Fustane",
          "T-shirt",
          "Këmisha",
          "Pantallona",
          "Funde",
          "Xhaketa",
          "Pallto",
          "Triko",
          "Shorte",
          "Kostume banje",
          "Pizhame",
          "Veshje sportive",
        ];
      if (gender === "Meshkuj")
        return [
          "Bluza",
          "T-shirt",
          "Këmisha",
          "Pantallona",
          "Xhaketa",
          "Pallto",
          "Triko",
          "Shorte",
          "Kostume banje",
          "Pizhame",
          "Veshje sportive",
        ];
      return ["Bluza", "T-shirt", "Pantallona", "Xhaketa", "Triko", "Shorte", "Pizhame", "Veshje sportive"];
    case "Këpucë":
      if (gender === "Femra")
        return ["Të përditshme", "Sportet", "Me taka", "Sandale", "Çizme", "Të tjera"];
      if (gender === "Meshkuj")
        return ["Të përditshme", "Sportet", "Elegante", "Sandale", "Çizme", "Të tjera"];
      return ["Të përditshme", "Sportet", "Sandale", "Çizme", "Të tjera"];
    case "Çanta":
      return ["Çanta dore", "Çanta shpine", "Portofol", "Çanta udhëtimi", "Të tjera"];
    case "Aksesorë":
      return ["Kapele", "Shall & doreza", "Rripa", "Syze", "Bizhuteri", "Ora", "Të tjera"];
    case "Fëmijë & bebe":
      return ["Veshje", "Këpucë", "Lodra", "Karrocë", "Aksesorë bebeje", "Të tjera"];
    case "Outdoor & sport":
      return [...SPORTS_EQUIPMENT_TYPES];
    case "Art & dizajn":
      return ["Pikturë", "Print & poster", "Fotografi", "Skulpturë", "Dekor", "Të tjera"];
    case "Elektronikë & zë":
      return ["Telefona", "Kompjuterë", "Audio", "Kamera", "Aksesorë", "Të tjera"];
    case "Interier & mobilie":
      return ["Mobilje", "Dekor", "Ndriçim", "Kuzhinë", "Tekstil", "Të tjera"];
    default:
      return [];
  }
}

// City list moved to DB — see CityPicker/useCities
const DELIVERY = ["Takim", "Dorëzim në shtëpi"];

type ExistingPhoto = { kind: "existing"; id: string; path: string; url: string; source?: PendingImage };
type NewPhoto = PendingImage & { kind: "new" };
type Photo = ExistingPhoto | NewPhoto;

function EditListingPage() {
  const goBack = usePageBack();
  const { id } = useParams({ from: "/_authenticated/listing/$id/edit" });
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const processingRef = useRef(false);
  const [processing, setProcessing] = useState(false);
  const [photoFailures, setPhotoFailures] = useState<PhotoFailures>({});
  const [editorId, setEditorId] = useState<string | null>(null);
  const editorNavigation = useSheetBack(editorId !== null, open => { if (!open) setEditorId(null); });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const [photos, setPhotos] = useState<Photo[]>([]);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => { photosRef.current.forEach(photo => { if (photo.kind === "new") releasePhoto(photo); else if (photo.source) releasePhoto(photo.source); }); }, []);
  const [removedPaths, setRemovedPaths] = useState<string[]>([]);

  const [catCategory, setCatCategory] = useState("");
  const [catGender, setCatGender] = useState("");
  const [catSub, setCatSub] = useState("");
  const [condition, setCondition] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [brand, setBrand] = useState("");
  const [size, setSize] = useState("");
  const [color, setColor] = useState<string[]>([]);
  const [price, setPrice] = useState("");
  const [city, setCity] = useState("");
  const [cityId, setCityId] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<string[]>([]);
  const [original, setOriginal] = useState<ListingEditState | null>(null);
  const hasChanges = hasListingEditChanges(original, {
    category: catCategory, gender: catGender, subcategory: catSub, condition,
    title, description, brand, size, color, price, city, cityId, delivery,
    // A confirmed replacement is new; opening/cancelling its editor is not.
    photos: photos.map(photo => photo.kind === "existing" ? photo.path : `new:${photo.id}`),
  });

  const [sizeSheet, setSizeSheet] = useState(false);
  const [brandSheet, setBrandSheet] = useState(false);
  const { t } = useTranslation();
  const [colorSheet, setColorSheet] = useState(false);
  const [catSheet, setCatSheet] = useState<null | "category" | "gender" | "subcategory">(null);

  useSheetBack(brandSheet, setBrandSheet);
  useSheetBack(catSheet !== null, open => { if (!open) setCatSheet(null); });
  const cancelNavigation = useSheetBack(confirmCancel, setConfirmCancel);

  // History back (browser, Android or native swipe) asks the same question as
  // the arrow. Sheets and the dialog itself stay on this path and pass through.
  const leavingRef = useRef(false);
  const confirmQueuedRef = useRef(false);
  useBlocker({
    shouldBlockFn: ({ current, next, action }) => {
      if (leavingRef.current || loading || !hasChanges || next.pathname === current.pathname) return false;
      if (action === "PUSH" || action === "REPLACE") {
        setConfirmCancel(true);
      } else if (!confirmQueuedRef.current) {
        // Wait until the blocked entry is restored before the dialog adds its own.
        confirmQueuedRef.current = true;
        window.addEventListener("popstate", () => {
          confirmQueuedRef.current = false;
          setConfirmCancel(true);
        }, { once: true });
      }
      return true;
    },
    enableBeforeUnload: false,
  });

  useEffect(() => {
    (async () => {
      const { data: row } = await supabase.from("listings").select("*").eq("id", id).maybeSingle();
      if (!row || row.user_id !== user.id) {
        leavingRef.current = true;
        navigate({ to: "/profile" });
        return;
      }
      const paths: string[] = row.image_paths ?? [];
      const filtered = paths.filter((p) => p && !/^https?:\/\//i.test(p));
      const { data: signed } = await supabase.storage
        .from("photos")
        .createSignedUrls(filtered, 3600);
      const map: Record<string, string> = {};
      for (const s of signed ?? []) if (s.path && s.signedUrl) map[s.path] = s.signedUrl;
      setPhotos(
        paths.map<Photo>((p) => ({
          kind: "existing",
          id: crypto.randomUUID(),
          path: p,
          url: /^https?:\/\//i.test(p) ? p : (map[p] ?? ""),
        })),
      );
      setCatCategory(row.category ?? "");
      setCatGender(row.gender && row.gender !== "Unisex" ? row.gender : (row.gender ?? ""));
      setCatSub(row.subcategory ?? "");
      setCondition(row.condition ?? "");
      setTitle(row.title ?? "");
      setDescription(row.description ?? "");
      setBrand(row.brand ?? "");
      setSize(row.size ?? "");
      setColor(
        (row.color ?? "")
          .split(",")
          .map((c: string) => c.trim())
          .filter(Boolean),
      );
      setPrice(String(row.price ?? ""));
      setCity(row.city ?? "");
      setCityId((row as unknown as { city_id?: string | null }).city_id ?? null);
      // Drop "Posta" if previously saved
      setDelivery(((row.delivery ?? []) as string[]).filter((d) => d !== "Posta"));
      setOriginal({
        category: row.category ?? "", gender: row.gender ?? "", subcategory: row.subcategory ?? "",
        condition: row.condition ?? "", title: row.title ?? "", description: row.description ?? "",
        brand: row.brand ?? "", size: row.size ?? "",
        color: (row.color ?? "").split(",").map((c: string) => c.trim()).filter(Boolean),
        price: String(row.price ?? ""), city: row.city ?? "",
        cityId: (row as unknown as { city_id?: string | null }).city_id ?? null,
        delivery: ((row.delivery ?? []) as string[]).filter(d => d !== "Posta"),
        photos: [...paths],
      });
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const selectedCategory = useMemo(
    () => CATEGORIES.find((c) => c.id === catCategory),
    [catCategory],
  );
  const sizeKind = resolveSizeKind(catCategory, catGender, catSub);
  const sizeHidden = sizeKindHidden(sizeKind);

  const onPickAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length || processingRef.current) return;
    processingRef.current = true;
    setProcessing(true);
    try {
      const { added, failures } = await prepareListingPhotos(files, MAX_PHOTOS - photosRef.current.length);
      setPhotos(prev => [...prev, ...added.map(photo => ({ ...photo, kind: "new" as const }))]);
      setPhotoFailures(failures);
    } finally {
      processingRef.current = false;
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  };
  const removePhoto = (photoId: string) => {
    const removed = photosRef.current.find(photo => photo.id === photoId);
    if (!removed) return;
    if (removed.kind === "existing") {
      setRemovedPaths(prev => [...new Set([...prev, removed.path])]);
      if (removed.source) releasePhoto(removed.source);
    } else releasePhoto(removed);
    setPhotos(prev => prev.filter(photo => photo.id !== photoId));
  };
  const openEditor = async (photoId: string) => {
    if (processingRef.current || saving) return;
    const photo = photosRef.current.find(photo => photo.id === photoId);
    if (!photo) return;
    if (photo.kind === "new" || photo.source) { setEditorId(photoId); return; }
    processingRef.current = true;
    setProcessing(true);
    try {
      const response = await fetch(photo.url);
      if (!response.ok) throw new Error("photo");
      const blob = await response.blob();
      const file = new File([blob], "photo", { type: blob.type });
      const originalUrl = URL.createObjectURL(file);
      const source: PendingImage = { id: photoId, originalFile: file, originalUrl, file, previewUrl: originalUrl, mime: file.type };
      if (!photosRef.current.some(item => item.id === photoId)) { releasePhoto(source); return; }
      setPhotos(prev => prev.map(item => item.id === photoId && item.kind === "existing" ? { ...item, source } : item));
      setEditorId(photoId);
    } catch { setPhotoFailures({ decode: 1 }); }
    finally { processingRef.current = false; setProcessing(false); }
  };
  const savePhoto = (photoId: string, file: File, edit: PhotoEdit) => {
    const photo = photosRef.current.find(item => item.id === photoId);
    const source = photo?.kind === "new" ? photo : photo?.source;
    if (!photo || !source) return;
    if (photo.kind === "existing") setRemovedPaths(prev => [...new Set([...prev, photo.path])]);
    if (source.previewUrl !== source.originalUrl) URL.revokeObjectURL(source.previewUrl);
    const next: NewPhoto = { ...source, kind: "new", file, mime: file.type, previewUrl: URL.createObjectURL(file), edit };
    setPhotos(prev => prev.map(item => item.id === photoId ? next : item));
    editorNavigation.close();
  };
  const selectedPhoto = photos.find(photo => photo.id === editorId);
  const editorPhoto = selectedPhoto?.kind === "new" ? selectedPhoto : selectedPhoto?.source;

  const toggleDelivery = (opt: string) =>
    setDelivery((d) => (d.includes(opt) ? d.filter((x) => x !== opt) : [...d, opt]));

  const handleCancel = () => { if (hasChanges) setConfirmCancel(true); else goBack(); };

  const handleSave = async () => {
    if (saving || processing) return;
    const priceNum = Number(price.replace(",", "."));
    if (!title.trim()) return toast.error("Shto titullin");
    if (!catCategory) return toast.error("Zgjidh kategorinë");
    if (!Number.isFinite(priceNum) || priceNum < 0) return toast.error("Çmim i pavlefshëm");
    if (photos.length < 1) return toast.error("Duhet të paktën 1 foto");

    setSaving(true);
    try {
      // Upload any new photos
      const finalPaths: string[] = [];
      for (const ph of photos) {
        if (ph.kind === "existing") {
          finalPaths.push(ph.path);
        } else {
          const compressed = await compressImage(ph.file, PRODUCT_IMAGE_OPTIONS);
          const ext = compressed.type === "image/webp" ? "webp" : "jpg";
          const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
          const { error } = await supabase.storage
            .from("photos")
            .upload(path, compressed, { contentType: compressed.type, upsert: false });
          if (error) { setPhotoFailures({ upload: photos.length - finalPaths.length }); throw new Error("photo-upload"); }
          finalPaths.push(path);
        }
      }

      // Verify every path resolves in storage before saving — drop broken references
      // so no listing goes live with an unresolvable cover image.
      const toVerify = finalPaths.filter((p) => !/^https?:\/\//i.test(p));
      const verified = new Set<string>(finalPaths.filter((p) => /^https?:\/\//i.test(p)));
      if (toVerify.length) {
        const { data: signed } = await supabase.storage
          .from("photos")
          .createSignedUrls(toVerify, 60);
        for (const s of signed ?? []) {
          if (s.path && s.signedUrl && !s.error) verified.add(s.path);
        }
      }
      const cleanPaths = finalPaths.filter((p) => verified.has(p));
      if (cleanPaths.length < 1) {
        throw new Error("Duhet të paktën 1 foto e vlefshme");
      }

      const { data: updated, error } = await supabase
        .from("listings")
        .update({
          title: title.trim(),
          brand: brand.trim(),
          category: catCategory,
          subcategory: catSub || null,
          gender: catGender || "Unisex",
          size: size || "",
          condition: condition || "I mirë",
          color: color.join(", "),
          city,
          city_id: cityId,
          price: priceNum,
          description: description.trim(),
          image_paths: cleanPaths,
          delivery,
          updated_at: new Date().toISOString(),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any)
        .eq("id", id)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!updated) throw new Error("Nuk u lejua të ruash këtë artikull.");

      // Clean up removed storage objects (best-effort)
      if (removedPaths.length) {
        await supabase.storage.from("photos").remove(removedPaths);
      }

      // Confirmed photo order must refresh every cached product/feed representation.
      for (const query of queryClient.getQueryCache().getAll()) {
        const key = query.queryKey[0];
        if (typeof key === "string" && /listing|wardrobe|recommend|feed|favorite|saved|search|explore|profile|home|category/.test(key)) {
          void queryClient.invalidateQueries({ queryKey: query.queryKey });
        }
      }
      toast.success("Ndryshimet u ruajtën! Artikulli është duke u rishikuar.");
      leavingRef.current = true;
      setTimeout(() => {
        navigate({ to: "/listing/$id/manage", params: { id } });
      }, 1000);
    } catch (err) {
      if (!(err instanceof Error && err.message === "photo-upload")) toast.error(t("create.failed"));
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div
        className="fixed inset-0 grid place-items-center"
        style={{ background: PAGE, height: "100dvh" }}
        aria-busy="true"
        aria-live="polite"
      >
        <Loader2 className="h-6 w-6 animate-spin" style={{ color: MUTED }} aria-hidden="true" />
        <span className="sr-only">Duke ngarkuar…</span>
      </div>
    );
  }

  const fullCategoryLabel = [catCategory === "Outdoor & sport" ? tCategory(catCategory, t) : catCategory, catGender, catSub].filter(Boolean).join(" / ");
  const priceInvalid = price !== "" && !Number.isFinite(Number(price.replace(",", ".")));

  return (
    <div
      className="rroba-safe-viewport fixed inset-0 flex justify-center"
      style={{ background: PAGE, height: "calc(100dvh - var(--rroba-safe-top))", overflow: "hidden" }}
    >
      <div
        className="relative flex h-full w-full max-w-[480px] flex-col"
        style={{ background: PAGE }}
      >
        {/* Header — mirrors sell.tsx TopBar */}
        <header
          className="type-nav-header sticky top-0 z-10 flex items-center justify-between px-4 py-3"
          style={{ background: PAGE }}
        >
          <div className="flex w-20 justify-start">
            <button
              type="button"
              onClick={handleCancel}
              aria-label="Kthehu"
              className={`grid h-11 w-11 place-items-center rounded-full transition-transform duration-150 active:scale-[0.97] ${FOCUS_CLASS}`}
            >
              <ChevronLeft
                size={24}
                strokeWidth={1.8}
                aria-hidden="true"
                style={{ color: "var(--brand-ink)" }}
              />
            </button>
          </div>
          <h1 className="text-[15px] font-semibold" style={{ color: INK }}>
            Ndrysho
          </h1>
          <div className="w-20" />
        </header>

        <div className="flex-1 overflow-y-auto px-5 pb-36">
          {/* Shared photo management; the rest of the editor is unchanged. */}
          <div className="mt-2 grid grid-cols-2 gap-3">
            <button type="button" disabled={processing || saving || photos.length >= MAX_PHOTOS} onClick={() => fileRef.current?.click()} className="flex min-h-20 items-center justify-center gap-2 rounded-xl bg-muted text-sm font-medium text-primary"><Images size={22} />{t("create.choose_photos")}</button>
            <button type="button" disabled={processing || saving || photos.length >= MAX_PHOTOS} onClick={() => cameraRef.current?.click()} className="flex min-h-20 items-center justify-center gap-2 rounded-xl bg-muted text-sm font-medium text-primary"><Camera size={22} />{t("create.camera")}</button>
          </div>
          <PhotoUploadNotice failures={photoFailures} onDismiss={() => setPhotoFailures({})} />
          {processing && <p role="status" className="mt-3 text-sm text-muted-foreground">{t("create.processing")}</p>}
          <p className="mt-4 text-sm text-muted-foreground">{t("create.photo_count", { count: photos.length, max: MAX_PHOTOS })}</p>
          <PhotoStrip large images={photos.map(photo => ({ id: photo.id, previewUrl: photo.kind === "existing" ? photo.url : photo.previewUrl }))}
            onAdd={() => fileRef.current?.click()} onEdit={photoId => void openEditor(photoId)} onRemove={removePhoto}
            onReorder={(from, to) => setPhotos(prev => reorderPhotos(prev, from, to))} disabled={saving} />
          <PhotoInstructions count={photos.length} />

          {/* Section 2: Category */}
          <Label htmlFor="edit-category-trigger">Kategoria</Label>
          <button
            id="edit-category-trigger"
            type="button"
            onClick={() => setCatSheet("category")}
            className={`flex min-h-[52px] w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm transition active:scale-[0.99] ${FOCUS_CLASS}`}
            style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Grid3x3 className="h-4 w-4 shrink-0" style={{ color: MUTED }} aria-hidden="true" />
              <span className="truncate" style={{ color: fullCategoryLabel ? INK : MUTED }}>
                {fullCategoryLabel || "Zgjidh kategorinë"}
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0"
              style={{ color: MUTED }}
              aria-hidden="true"
            />
          </button>
          {fullCategoryLabel && (
            <button
              type="button"
              onClick={() => {
                setCatCategory("");
                setCatGender("");
                setCatSub("");
              }}
              className={`mt-2 inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition active:scale-[0.97] ${FOCUS_CLASS}`}
              style={{ borderColor: ROSE, color: ROSE, background: "transparent" }}
              aria-label={`Hiq kategorinë: ${fullCategoryLabel}`}
            >
              <span className="truncate">{fullCategoryLabel}</span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}

          {/* Section 3: Condition */}
          <Label>Gjendja</Label>
          <div
            role="radiogroup"
            aria-label="Gjendja e artikullit"
            className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1"
          >
            {CONDITIONS.map((c) => {
              const active = condition === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCondition(c.value)}
                  className={`flex w-[150px] shrink-0 flex-col items-start gap-1 rounded-2xl px-3 py-3 text-left transition active:scale-[0.98] ${FOCUS_CLASS}`}
                  style={{
                    background: active ? CORAL_GRADIENT : CARD,
                    color: active ? OVERLAY_GLYPH : INK,
                    border: active ? "1px solid transparent" : `1px solid ${DIVIDER}`,
                  }}
                >
                  <span className="text-[13px] font-semibold leading-tight">{c.value}</span>
                  <span
                    className="text-[11px] leading-tight"
                    style={{ color: active ? OVERLAY_MUTED : MUTED }}
                  >
                    {c.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Section 4: Title + description */}
          <Label htmlFor="edit-title">Titulli</Label>
          <input
            id="edit-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Titulli"
            autoComplete="off"
            enterKeyHint="next"
            className={`h-[52px] w-full rounded-2xl px-4 text-sm placeholder:text-[color:var(--brand-ink-muted)] ${FOCUS_CLASS}`}
            style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
          />
          <Label htmlFor="edit-description">Përshkrimi i artikullit</Label>
          <textarea
            id="edit-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={5}
            placeholder="Përshkrimi i artikullit"
            className={`w-full resize-none rounded-2xl px-4 py-3.5 text-sm placeholder:text-[color:var(--brand-ink-muted)] ${FOCUS_CLASS}`}
            style={{
              background: CARD,
              color: INK,
              border: `1px solid ${DIVIDER}`,
              minHeight: 120,
            }}
          />
          <p className="mt-1.5 text-[11px]" style={{ color: MUTED }}>
            Përshkruaj formën, defektet dhe mangësitë eventuale
          </p>

          {/* Section 5: Size */}
          {!sizeHidden && (
            <>
              <Label htmlFor="edit-size-trigger">Madhësia</Label>
              <button
                id="edit-size-trigger"
                type="button"
                onClick={() => setSizeSheet(true)}
                className={`flex min-h-[52px] w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm transition active:scale-[0.99] ${FOCUS_CLASS}`}
                style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
              >
                <span style={{ color: size ? INK : MUTED }}>{size || "Zgjidh madhësinë"}</span>
                <ChevronRight className="h-4 w-4" style={{ color: MUTED }} aria-hidden="true" />
              </button>
            </>
          )}

          {/* Section 6: Color */}
          <Label htmlFor="edit-color-trigger">Ngjyra</Label>
          <button
            id="edit-color-trigger"
            type="button"
            onClick={() => setColorSheet(true)}
            className={`flex min-h-[52px] w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm transition active:scale-[0.99] ${FOCUS_CLASS}`}
            style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
          >
            <span className="flex min-w-0 items-center gap-2">
              {color.length === 0 ? (
                <span style={{ color: MUTED }}>Zgjidh ngjyrën</span>
              ) : (
                <>
                  <span className="flex -space-x-1.5" aria-hidden="true">
                    {color.map((c) => {
                      const opt = COLOR_OPTIONS.find((o) => o.name === c);
                      if (!opt) return null;
                      const bg =
                        opt.inner === "rainbow"
                          ? "conic-gradient(from 0deg, #b33830, #c39338, #ffe93b, #4ade80, #22d3ee, #6366f1, #d946ef, #b33830)"
                          : opt.inner;
                      return (
                        <span
                          key={c}
                          className="h-4 w-4 shrink-0 rounded-full border"
                          style={{ borderColor: DIVIDER, background: bg }}
                        />
                      );
                    })}
                  </span>
                  <span className="truncate" style={{ color: INK }}>
                    {color.join(", ")}
                  </span>
                </>
              )}
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0"
              style={{ color: MUTED }}
              aria-hidden="true"
            />
          </button>

          {/* Section 7: Brand */}
          <Label htmlFor="edit-brand-trigger">Marka</Label>
          <button
            id="edit-brand-trigger"
            type="button"
            onClick={() => setBrandSheet(true)}
            className={`flex min-h-[52px] w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm transition active:scale-[0.99] ${FOCUS_CLASS}`}
            style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
          >
            <span className="min-w-0 truncate" style={{ color: brand.trim() ? INK : MUTED }}>
              {brand.trim() || t("brand_picker.none")}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0" style={{ color: MUTED }} aria-hidden="true" />
          </button>

          {/* Section 8: Price + city */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="edit-price">Çmimi (€)</Label>
              <div
                className={`flex h-[52px] w-full items-center rounded-2xl px-4 ${
                  priceInvalid ? "" : ""
                }`}
                style={{
                  background: CARD,
                  border: `1px solid ${priceInvalid ? "var(--brand-danger)" : DIVIDER}`,
                }}
              >
                <span
                  aria-hidden="true"
                  className="mr-2 text-sm font-semibold"
                  style={{ color: MUTED }}
                >
                  €
                </span>
                <input
                  id="edit-price"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="45"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  enterKeyHint="done"
                  aria-invalid={priceInvalid || undefined}
                  className="no-spinner w-full bg-transparent text-sm focus:outline-none"
                  style={{ color: INK }}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="edit-city">Qyteti</Label>
              <CityPicker
                value={cityId}
                onChange={(id, c) => {
                  setCityId(id);
                  setCity(c.name);
                }}
              />
            </div>
          </div>

          {/* Section 9: Delivery */}
          <Label>Dorëzimi</Label>
          <div role="group" aria-label="Opsionet e dorëzimit" className="flex flex-wrap gap-2">
            {DELIVERY.map((d) => {
              const active = delivery.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDelivery(d)}
                  className={`min-h-11 rounded-full px-4 text-sm transition active:scale-[0.97] ${FOCUS_CLASS}`}
                  style={{
                    background: active ? CORAL_GRADIENT : CARD,
                    color: active ? OVERLAY_GLYPH : INK,
                    border: active ? "1px solid transparent" : `1px solid ${DIVIDER}`,
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sticky save button — matches sell.tsx CTA */}
        <div
          className="sticky bottom-0 px-5 pt-3"
          style={{
            background: `linear-gradient(to top, var(--brand-surface) 70%, transparent)`,
            paddingBottom: SAFE_BOTTOM,
          }}
        >
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || processing}
            aria-busy={saving || undefined}
            className={`relative inline-flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold transition enabled:active:scale-[0.98] disabled:active:scale-100 disabled:opacity-70 ${FOCUS_CLASS}`}
            style={{ background: CORAL_GRADIENT, color: OVERLAY_GLYPH }}
          >
            <span
              className="inline-flex items-center gap-2"
              style={{ visibility: saving ? "hidden" : "visible" }}
            >
              Ruaj ndryshimet
            </span>
            {saving && (
              <span
                className="absolute inset-0 inline-flex items-center justify-center gap-2"
                aria-hidden="true"
              >
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Duke ruajtur…</span>
              </span>
            )}
          </button>
        </div>

        {/* Hidden inputs — HEIC/HEIF accepted (normalized in compressImage) */}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={onPickAdd}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          className="hidden"
          capture="environment"
          onChange={onPickAdd}
        />

        {editorPhoto && <ClientOnly><Suspense fallback={<div role="status" className="fixed inset-0 z-[100000] grid place-items-center bg-background"><Loader2 size={24} className="animate-spin" /></div>}>
          <PhotoEditor key={editorPhoto.id} photo={editorPhoto} isMain={photos[0]?.id === editorPhoto.id}
            onCancel={() => editorNavigation.close()} onSave={(file, edit) => savePhoto(editorPhoto.id, file, edit)}
            onDelete={() => { removePhoto(editorPhoto.id); editorNavigation.close(); }} />
        </Suspense></ClientOnly>}
        {/* Category picker sheets */}
        <Sheet open={catSheet !== null} onOpenChange={(o) => !o && setCatSheet(null)}>
          <SheetContent
            side="bottom"
            hideClose
            className="border-0 p-0"
            style={{ background: PAGE }}
          >
            <div className="flex items-center gap-3 px-5 pb-3 pt-4">
              <button
                type="button"
                onClick={() => setCatSheet(null)}
                aria-label="Kthehu"
                className={`grid h-11 w-11 place-items-center rounded-full transition-transform duration-150 active:scale-[0.97] ${FOCUS_CLASS}`}
              >
                <ChevronLeft
                  size={24}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  style={{ color: "var(--brand-ink)" }}
                />
              </button>
              <SheetTitle style={{ color: INK }}>
                {catSheet === "category"
                  ? "Zgjidh kategorinë"
                  : catSheet === "gender"
                    ? "Për kend është?"
                    : "Nënkategoria"}
              </SheetTitle>
            </div>
            <div
              className="overflow-y-auto px-5 pb-6 pt-2"
              style={{ height: "calc(100dvh - var(--rroba-safe-top) - 76px)" }}
            >
              {catSheet === "category" && (
                <div className="grid grid-cols-2 gap-3">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCatCategory(c.id);
                        setCatGender("");
                        setCatSub("");
                        if (c.genderMode === false) setCatSheet("subcategory");
                        else setCatSheet("gender");
                      }}
                      className={`min-h-[52px] rounded-2xl px-3 py-4 text-[13px] font-bold transition active:scale-[0.98] ${FOCUS_CLASS}`}
                      style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
                    >
                      {c.id === "Outdoor & sport" ? tCategory(c.label, t) : c.label}
                    </button>
                  ))}
                </div>
              )}
              {catSheet === "gender" && selectedCategory && (
                <div className="grid grid-cols-3 gap-2.5">
                  {(selectedCategory.genderMode === "kids" ? KIDS_GENDERS : ADULT_GENDERS).map(
                    (g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setCatGender(g);
                          setCatSheet("subcategory");
                        }}
                        className={`min-h-11 rounded-full px-2 py-3 text-[12px] font-semibold transition active:scale-[0.97] ${FOCUS_CLASS}`}
                        style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
                      >
                        {g}
                      </button>
                    ),
                  )}
                </div>
              )}
              {catSheet === "subcategory" && selectedCategory && (
                <div className="grid grid-cols-3 gap-2.5">
                  {getSubcategories(selectedCategory.id, catGender).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setCatSub(s);
                        setCatSheet(null);
                      }}
                      className={`min-h-11 rounded-full px-2 py-3 text-[12px] font-semibold transition active:scale-[0.97] ${FOCUS_CLASS}`}
                      style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </SheetContent>
        </Sheet>

        <Sheet open={brandSheet} onOpenChange={setBrandSheet}>
          <SheetContent side="bottom" hideClose className="border-0 p-0" aria-describedby={undefined}>
            <SheetTitle className="sr-only">{t("brand_picker.title")}</SheetTitle>
            <SellBrandPicker
              value={brand}
              category={catCategory}
              subcategory={catSub}
              gender={catGender}
              onBack={() => setBrandSheet(false)}
              onSelect={(value) => {
                setBrand(value);
                setBrandSheet(false);
              }}
            />
          </SheetContent>
        </Sheet>

        <SizePickerSheet
          open={sizeSheet}
          onOpenChange={setSizeSheet}
          value={size}
          onChange={setSize}
          kind={sizeKind}
        />
        <ColorPickerSheet
          open={colorSheet}
          onOpenChange={setColorSheet}
          value={color}
          onChange={setColor}
        />

        {/* Cancel confirm */}
        <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
          <AlertDialogContent style={{ background: PAGE, borderColor: DIVIDER }}>
            <AlertDialogHeader>
              <AlertDialogTitle style={{ color: INK }}>A je i sigurt?</AlertDialogTitle>
              <AlertDialogDescription style={{ color: MUTED }}>
                Ndryshimet nuk do të ruhen.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                className={`rounded-full border-0 ${FOCUS_CLASS}`}
                style={{ background: CARD, color: INK, border: `1px solid ${DIVIDER}` }}
              >
                Kthehu
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={event => { event.preventDefault(); leavingRef.current = true; cancelNavigation.close(goBack); }}
                className={`rounded-full ${FOCUS_CLASS}`}
                style={{ background: CORAL_GRADIENT, color: OVERLAY_GLYPH }}
              >
                Po, largohu
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

function Label({
  children,
  className = "",
  htmlFor,
}: {
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={`mb-2 mt-5 block text-[11px] font-semibold ${className}`}
      style={{ color: MUTED }}
    >
      {children}
    </label>
  );
}

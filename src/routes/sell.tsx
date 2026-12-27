import { usePageBack } from "@/hooks/usePageBack";
import "@/components/marketplace/create-listing/create-listing.css";
import { ClientOnly, createFileRoute, useBlocker, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Camera, Images, Info, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUser } from "@/hooks/useCurrentUser";
import { CONDITIONS } from "@/lib/listings";
import { useTranslation } from "@/i18n";
import { createValueLabel } from "@/components/marketplace/create-listing/createLabels";
import { compressImage, normalizeFile, PRODUCT_IMAGE_OPTIONS } from "@/utils/compressImage";
import {
  resolveSizeKind,
  isSizeRequired,
  sizeKindHidden,
} from "@/components/marketplace/SizePickerSheet";
import {
  CreateHeader,
  CreateAction,
  PhotoStrip,
  PhotoGuide,
  SelectionRow,
  InlineError,
  inputClass,
  type PendingImage,
} from "@/components/marketplace/create-listing/CreateListingUI";
import { SellBrandPicker } from "@/components/marketplace/SellBrandPicker";
import { CreateCategoryPicker } from "@/components/marketplace/create-listing/CreateCategoryPicker";
import {
  CreateAttributeSheet,
  ColorSwatch,
} from "@/components/marketplace/create-listing/CreateAttributeSheet";
import { useCreateNavigation } from "@/components/marketplace/create-listing/useCreateNavigation";
import { changePhoto, releasePhoto, type PhotoEdit } from "@/components/marketplace/create-listing/photo-editing";
import { createDetailErrors, createPriceValid } from "@/lib/create-listing-validation";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/sell")({
  component: SellPage,
  head: () => ({
    meta: [
      { title: "Create listing · Rroba" },
      { name: "description", content: "Add photos, describe your item and publish on Rroba." },
      { property: "og:title", content: "Create listing · Rroba" },
      { property: "og:description", content: "Sell your items on Rroba." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
const MAX_PHOTOS = 8;
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const PhotoEditor = lazy(() => import("@/components/marketplace/create-listing/PhotoEditor"));
function SellPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const nav = useCreateNavigation();
  const { screen } = nav;
  const [userId, setUserId] = useState<string | null>(null);
  const [images, setImages] = useState<PendingImage[]>([]);
  const imageRef = useRef(images);
  imageRef.current = images;
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const processingRef = useRef(false);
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
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const leavingRef = useRef(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [viewportHeight, setViewportHeight] = useState<number>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const dirty =
    images.length > 0 ||
    !!(
      title ||
      description ||
      catCategory ||
      brand ||
      price ||
      cityId ||
      condition ||
      color.length ||
      delivery.length
    );
  const blocker = useBlocker({
    shouldBlockFn: ({ next, current }) =>
      !leavingRef.current && dirty && next.pathname !== current.pathname,
    enableBeforeUnload: dirty && !leavingRef.current,
    withResolver: true,
  });
  useEffect(() => {
    getCurrentUser().then((user) => {
      if (!user) navigate({ to: "/auth" });
      else setUserId(user.id);
    });
  }, [navigate]);
  useEffect(() => () => imageRef.current.forEach(releasePhoto), []);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      setViewportHeight(vv.height);
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && scrollRef.current?.contains(active))
          active.scrollIntoView({ block: "nearest" });
      });
    };
    update();
    vv.addEventListener("resize", update);
    return () => vv.removeEventListener("resize", update);
  }, []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [screen.step, screen.picker]);
  const sizeKind = resolveSizeKind(catCategory, catGender, catSub);
  const sizeHidden = sizeKindHidden(sizeKind);
  const sizeRequired = isSizeRequired(sizeKind);
  const priceNum = Number(price.replace(",", "."));
  const detailErrors = createDetailErrors({
    category: catCategory,
    subcategory: catSub,
    condition,
    title,
    size,
    sizeRequired,
  });
  const finalValid = detailErrors.length === 0 && createPriceValid(price) && !!cityId;
  const clearError = (key: string) => setErrors((prev) => prev.filter((e) => e !== key));
  const pageBack = usePageBack("/");
  const requestLeave = () => {
    if (dirty) setDiscardOpen(true);
    else {
      leavingRef.current = true;
      pageBack();
    }
  };
  const openPicker = (picker: NonNullable<typeof screen.picker>) =>
    nav.go({ step: screen.step, picker, path: [], depth: 1 });
  const onBack = () => {
    if (screen.picker) nav.back();
    else if (screen.step > 1) nav.back();
    else requestLeave();
  };
  const pickFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || processingRef.current) return;
    const list = Array.from(files).slice(0, MAX_PHOTOS - imageRef.current.length);
    processingRef.current = true;
    setProcessing(true);
    try {
      const added: PendingImage[] = [];
      for (const file of list) {
        if (!ALLOWED.includes(file.type) && !/\.(heic|heif)$/i.test(file.name)) {
          toast.error(t("create.invalid_format", { name: file.name }));
          continue;
        }
        if (file.size === 0 || file.size > MAX_BYTES) {
          toast.error(t("create.invalid_size", { name: file.name }));
          continue;
        }
        try {
          const source = await normalizeFile(file);
          const originalUrl = URL.createObjectURL(source);
          added.push({ id: crypto.randomUUID(), originalFile: source, originalUrl, file: source, previewUrl: originalUrl, mime: source.type });
        } catch {
          toast.error(t("create.invalid_image", { name: file.name }));
        }
      }
      if (added.length) {
        setImages((prev) => [...prev, ...added]);
        clearError("photos");
      }
    } finally {
      processingRef.current = false;
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  };
  const removePhoto = (id: string) => {
    const removed = imageRef.current.find((item) => item.id === id);
    if (removed) releasePhoto(removed);
    setImages((prev) => changePhoto(prev, { type: "remove", id }));
  };
  const removeImage = (idx: number) => {
    const photo = imageRef.current[idx];
    if (photo) removePhoto(photo.id);
  };
  const editorPhoto = images.find((item) => item.id === screen.photoId);
  const savePhoto = (id: string, file: File, edit: PhotoEdit) => {
    const previous = imageRef.current.find((item) => item.id === id);
    if (!previous) return;
    const previewUrl = URL.createObjectURL(file);
    if (previous.previewUrl !== previous.originalUrl) URL.revokeObjectURL(previous.previewUrl);
    setImages((prev) => changePhoto(prev, { type: "confirm", id, file, previewUrl, edit }));
    nav.back();
  };
  const continueDetails = () => {
    if (images.length < 1) {
      setErrors(["photos"]);
      nav.go({ step: 1 });
      return;
    }
    setErrors(detailErrors);
    if (detailErrors.length) {
      const key = detailErrors[0];
      scrollRef.current
        ?.querySelector(`[data-field="${key}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    nav.go({ step: 3 });
  };
  const attemptPublish = () => {
    const next = [
      ...detailErrors,
      ...(!createPriceValid(price) ? ["price"] : []),
      ...(!cityId ? ["city"] : []),
    ];
    setErrors(next);
    if (next.length) {
      scrollRef.current
        ?.querySelector(`[data-field="${next[0]}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    void publish();
  };
  const publish = async () => {
    if (!userId || submittingRef.current || !finalValid) return;
    if (images.length < 1) {
      toast.error(t("create.need_photo"));
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    const uploaded: string[] = [];
    try {
      for (const img of images) {
        const compressed = await compressImage(img.file, PRODUCT_IMAGE_OPTIONS);
        const ext = compressed.type === "image/webp" ? "webp" : "jpg";
        const path = `${userId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage
          .from("photos")
          .upload(path, compressed, { contentType: compressed.type, upsert: false });
        if (error) throw new Error(error.message);
        uploaded.push(path);
      }
      const insertPayload: Record<string, unknown> = {
        user_id: userId,
        title: title.trim(),
        brand: brand.trim(),
        category: catCategory,
        subcategory: catSub,
        size,
        condition,
        color: color.length ? color.join(", ") : "",
        city,
        city_id: cityId,
        gender: catGender,
        price: priceNum,
        description: description.trim(),
        image_paths: uploaded,
        delivery,
        status: "active",
      };
      const { data, error } = await supabase
        .from("listings")
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .insert(insertPayload as any)
        .select("id")
        .single();
      if (error) {
        await supabase.storage.from("photos").remove(uploaded);
        throw new Error(error.message);
      }
      leavingRef.current = true;
      toast.success(t("create.success"));
      navigate({ to: "/product/$id", params: { id: data.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("create.failed"));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const label = (value: string) => createValueLabel(value, t);
  const photos = (
    <PhotoStrip
      images={images}
      onAdd={() => fileRef.current?.click()}
      onRemove={removeImage}
      onEdit={(photoId) => nav.go({ ...screen, photoId })}
    />
  );
  const invalid = (key: string) => errors.includes(key);
  const conditionKey = (
    {
      "I ri": "new",
      "Mirë përdorur": "good",
      Përdorur: "used",
      "Shumë përdorur": "heavy",
    } as Record<string, string>
  )[condition];
  return (
    <div
      className="rroba-safe-viewport create-listing fixed inset-0 z-40 flex justify-center bg-background text-foreground"
      style={{ height: `calc(${viewportHeight ? `${viewportHeight}px` : "100dvh"} - var(--rroba-safe-top))` }}
    >
      <div className="relative flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-background">
        <div
          className="flex min-h-0 flex-1 flex-col"
          inert={!!screen.picker || !!screen.photoId}
          aria-hidden={!!screen.picker || !!screen.photoId}
        >
          <CreateHeader step={screen.step} onBack={onBack} onClose={requestLeave} />
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-6"
            onFocus={(e) => {
              e.target.scrollIntoView({ block: "nearest" });
            }}
          >
            <h1 className="type-creation-title">
              {t(
                screen.step === 1
                  ? "create.title"
                  : screen.step === 2
                    ? "create.details"
                    : "create.price_publish",
              )}
            </h1>
            {screen.step === 1 && (
              <>
                <h2 className="text-xl font-semibold">{t("create.start_photos")}</h2>
                <p className="mb-4 mt-1.5 text-sm text-muted-foreground">
                  {t("create.choose_help")}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    disabled={processing || images.length >= 8}
                    onClick={() => fileRef.current?.click()}
                    className="flex h-[120px] flex-col items-center justify-center gap-3 rounded-2xl bg-primary/8 text-base font-semibold text-primary disabled:opacity-50"
                  >
                    <Images size={31} strokeWidth={1.6} />
                    {t("create.choose_photos")}
                  </button>
                  <button
                    disabled={processing || images.length >= 8}
                    onClick={() => cameraRef.current?.click()}
                    className="flex h-[120px] flex-col items-center justify-center gap-3 rounded-2xl bg-muted text-base font-semibold disabled:opacity-50"
                  >
                    <Camera size={31} strokeWidth={1.6} className="text-primary" />
                    {t("create.camera")}
                  </button>
                </div>
                {processing && (
                  <p role="status" className="mt-3 flex gap-2 text-sm text-muted-foreground">
                    <Loader2 size={18} className="animate-spin" />
                    {t("create.processing")}
                  </p>
                )}
                {images.length > 0 && (
                  <div className="mt-4">
                    <p className="text-sm text-muted-foreground">
                      {t("create.photo_count", { count: images.length, max: MAX_PHOTOS })}
                    </p>
                    {photos}
                    <p className="text-[13px] text-muted-foreground">{t("create.main_tip")}</p>
                  </div>
                )}
                <InlineError show={invalid("photos")} text={t("create.need_photo")} />
                <PhotoGuide />
              </>
            )}
            {screen.step === 2 && (
              <>
                {photos}
                <div data-field="title" className="mt-5">
                  <label htmlFor="sell-title" className="mb-2 block text-base font-semibold">
                    {t("create.title_field")}
                  </label>
                  <input
                    id="sell-title"
                    className={`${inputClass} h-[50px]`}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      clearError("title");
                    }}
                    placeholder={t("create.title_placeholder")}
                    maxLength={120}
                    aria-invalid={invalid("title")}
                    autoComplete="off"
                  />
                  <InlineError show={invalid("title")} text={t("create.title_error")} />
                </div>
                <div data-field="category" className="mt-3">
                  <SelectionRow
                    label={t("create.category")}
                    value={[catGender, catCategory, catSub].filter(Boolean).map(label).join(" · ")}
                    onClick={() => openPicker("category")}
                  />
                  <InlineError show={invalid("category")} text={t("create.category_error")} />
                </div>
                <SelectionRow
                  label={t("create.brand")}
                  value={brand || t("brand_picker.none")}
                  onClick={() => openPicker("brand")}
                />
                {!sizeHidden && (
                  <div data-field="size">
                    <SelectionRow
                      label={t("create.size")}
                      value={label(size)}
                      onClick={() => openPicker("size")}
                    />
                    <InlineError show={invalid("size")} text={t("create.size_error")} />
                  </div>
                )}
                <SelectionRow
                  label={t("create.color")}
                  value={color.map(label).join(", ")}
                  swatch={color.map((name) => (
                    <ColorSwatch key={name} name={name} />
                  ))}
                  onClick={() => openPicker("color")}
                />
                <section data-field="condition" className="mt-5">
                  <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                    {t("create.condition")}
                    <Info size={17} className="text-muted-foreground" />
                  </h2>
                  <div
                    role="radiogroup"
                    aria-label={t("create.condition")}
                    className="grid grid-cols-2 gap-2"
                  >
                    {CONDITIONS.map((value) => (
                      <button
                        key={value}
                        role="radio"
                        aria-checked={condition === value}
                        onClick={() => {
                          setCondition(value);
                          clearError("condition");
                        }}
                        className={`min-h-11 rounded-xl border px-2 py-2 text-sm font-medium ${condition === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"}`}
                      >
                        {label(value)}
                      </button>
                    ))}
                  </div>
                  {conditionKey && (
                    <p className="mt-2 text-[13px] text-muted-foreground">
                      {t(`create.condition_${conditionKey}`)}
                    </p>
                  )}
                  <InlineError show={invalid("condition")} text={t("create.condition_error")} />
                </section>
                <div className="mt-5">
                  <label htmlFor="sell-description" className="mb-2 block text-base font-semibold">
                    {t("create.description_optional")}
                  </label>
                  <textarea
                    id="sell-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={2000}
                    rows={4}
                    placeholder={t("create.description_placeholder")}
                    className={`${inputClass} min-h-[112px] resize-y py-3`}
                  />
                  <p className="mt-1 text-right text-[13px] text-muted-foreground">
                    {description.length}/2000
                  </p>
                </div>
              </>
            )}
            {screen.step === 3 && (
              <>
                <div data-field="price">
                  <label htmlFor="sell-price" className="mb-2 block text-lg font-semibold">
                    {t("create.price")}
                  </label>
                  <div className="flex h-[60px] items-center rounded-xl border border-border px-4 focus-within:border-primary">
                    <input
                      id="sell-price"
                      data-price
                      value={price}
                      onChange={(e) => {
                        setPrice(e.target.value);
                        clearError("price");
                      }}
                      inputMode="decimal"
                      autoComplete="off"
                      className="min-w-0 flex-1 bg-transparent text-[28px] font-semibold outline-none"
                      aria-invalid={invalid("price")}
                    />
                    <span className="text-2xl">€</span>
                  </div>
                  <InlineError show={invalid("price")} text={t("create.price_error")} />
                </div>
                <div data-field="city" className="mt-3">
                  <SelectionRow
                    label={t("create.city")}
                    value={city}
                    onClick={() => openPicker("city")}
                  />
                  <InlineError show={invalid("city")} text={t("create.city_error")} />
                </div>
                <section className="mt-4">
                  <h2 className="mb-2 text-base font-medium">{t("create.delivery")}</h2>
                  <button
                    aria-pressed={delivery.includes("Takim")}
                    onClick={() => setDelivery((prev) => (prev.includes("Takim") ? [] : ["Takim"]))}
                    className={`min-h-11 rounded-xl border px-4 text-sm ${delivery.includes("Takim") ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                  >
                    {t("create.meeting")}
                  </button>
                </section>
                <section className="mt-6">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-lg font-semibold">{t("create.preview")}</h2>
                    <button
                      onClick={() => nav.back()}
                      className="flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
                    >
                      <Pencil size={18} />
                      {t("create.edit")}
                    </button>
                  </div>
                  <div className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-xl bg-muted">
                    {images.map((image, i) => (
                      <figure
                        key={image.id}
                        className="relative w-full shrink-0 snap-center"
                      >
                        <img
                          src={image.previewUrl}
                          alt={t("create.photo_number", { number: i + 1 })}
                          width={440}
                          height={550}
                          className="aspect-[4/5] w-full bg-background object-contain"
                        />
                        {images.length > 1 && (
                          <span className="absolute bottom-3 right-3 rounded-full bg-background/90 px-3 py-1 text-sm">
                            {i + 1} / {images.length}
                          </span>
                        )}
                      </figure>
                    ))}
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-3">
                    <h3 className="min-w-0 break-words text-lg font-semibold">{title}</h3>
                    <span className="shrink-0 text-lg font-semibold">
                      {price ? `${price} €` : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {[!sizeHidden ? label(size) : "", ...color.map(label), label(condition)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {description && (
                    <p className="mt-3 whitespace-pre-wrap break-words text-base">{description}</p>
                  )}
                </section>
              </>
            )}
          </div>
          <CreateAction
            onClick={
              screen.step === 1
                ? () => {
                    if (images.length && !processing) nav.go({ step: 2 });
                  }
                : screen.step === 2
                  ? continueDetails
                  : attemptPublish
            }
            disabled={screen.step === 1 && (!images.length || processing)}
            busy={submitting}
          >
            {submitting ? (
              <>
                <Loader2 size={19} className="animate-spin" />
                {t("create.publishing")}
              </>
            ) : (
              t(screen.step === 3 ? "create.publish" : "create.continue")
            )}
          </CreateAction>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={pickFiles}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={pickFiles}
        />
        {screen.picker === "category" && (
          <div className="absolute inset-0 z-20 bg-background">
            <CreateCategoryPicker
              path={screen.path ?? []}
              onBack={nav.back}
              onDeeper={(path) => nav.go({ ...screen, path, depth: (screen.depth ?? 1) + 1 })}
              onPick={(selection) => {
                const nextKind = resolveSizeKind(
                  selection.category,
                  selection.gender,
                  selection.subcategory,
                );
                if (nextKind !== sizeKind) {
                  setSize(nextKind === "accessory" ? "Universal" : "");
                  if (size) toast.message(t("create.size_cleared"));
                }
                setCatCategory(selection.category);
                setCatGender(selection.gender);
                setCatSub(selection.subcategory);
                clearError("category");
                nav.closePicker();
              }}
            />
          </div>
        )}
        {screen.picker === "brand" && (
          <div className="absolute inset-0 z-20 bg-background">
            <SellBrandPicker
              value={brand}
              category={catCategory}
              subcategory={catSub}
              gender={catGender}
              onBack={nav.closePicker}
              onSelect={(value) => {
                setBrand(value);
                nav.closePicker();
              }}
            />
          </div>
        )}
        {screen.picker && screen.picker !== "category" && screen.picker !== "brand" && (
          <CreateAttributeSheet
            key={screen.picker}
            kind={screen.picker}
            onClose={nav.closePicker}
            size={size}
            onSize={(value) => {
              setSize(value);
              clearError("size");
            }}
            sizeKind={sizeKind}
            colors={color}
            onColors={setColor}
            cityId={cityId}
            onCity={(id, name) => {
              setCityId(id);
              setCity(name);
              clearError("city");
            }}
          />
        )}
        {editorPhoto && <ClientOnly><Suspense fallback={<div className="fixed inset-0 z-[100000] grid place-items-center bg-background" role="status"><Loader2 size={24} className="animate-spin text-primary" /></div>}>
          <PhotoEditor key={editorPhoto.id} photo={editorPhoto} isMain={images[0]?.id === editorPhoto.id}
            onCancel={nav.back} onSave={(file, edit) => savePhoto(editorPhoto.id, file, edit)}
            onDelete={() => { removePhoto(editorPhoto.id); nav.back(); }}
            onMain={() => setImages((prev) => changePhoto(prev, { type: "main", id: editorPhoto.id }))} />
        </Suspense></ClientOnly>}
        <AlertDialog
          open={discardOpen || blocker.status === "blocked"}
          onOpenChange={(open) => {
            if (!open) {
              setDiscardOpen(false);
              if (blocker.status === "blocked") blocker.reset();
            }
          }}
        >
          <AlertDialogContent className="max-w-[calc(100vw-32px)] rounded-2xl sm:max-w-sm">
            <AlertDialogHeader>
              <AlertDialogTitle>{t("create.leave_title")}</AlertDialogTitle>
              <AlertDialogDescription>{t("create.leave_description")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                onClick={() => {
                  setDiscardOpen(false);
                  if (blocker.status === "blocked") blocker.reset();
                }}
              >
                {t("create.keep_editing")}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  leavingRef.current = true;
                  setDiscardOpen(false);
                  if (blocker.status === "blocked") blocker.proceed();
                  else pageBack();
                }}
              >
                {t("create.discard")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

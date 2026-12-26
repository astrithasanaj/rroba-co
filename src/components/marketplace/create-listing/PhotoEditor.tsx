import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import Cropper from "react-easy-crop";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crop, Loader2, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "@/i18n";
import { exportPhotoCrop } from "./export-photo-crop";
import type { CropArea, PendingImage, PhotoEdit } from "./photo-editing";
import "./photo-editor.css";

type Props = {
  photo: PendingImage;
  isMain: boolean;
  onCancel: () => void;
  onSave: (file: File, edit: PhotoEdit) => void;
  onDelete: () => void;
  onMain: () => void;
};

export default function PhotoEditor({ photo, isMain, onCancel, onSave, onDelete, onMain }: Props) {
  const { t } = useTranslation();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(photo.edit?.zoom ?? 1);
  const [initialArea, setInitialArea] = useState(photo.edit?.area);
  const [resetKey, setResetKey] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [controls, setControls] = useState(false);
  const area = useRef<CropArea | null>(null);
  const saving = useRef(false);
  const mounted = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  const [frameNode, setFrameNode] = useState<HTMLDivElement | null>(null);
  const attachFrame = useCallback((node: HTMLDivElement | null) => {
    frame.current = node;
    setFrameNode(node);
  }, []);
  const [cropSize, setCropSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!frameNode) return;
    const measure = () => setCropSize({ width: frameNode.clientWidth, height: frameNode.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frameNode);
    return () => observer.disconnect();
  }, [frameNode]);
  const reset = () => {
    setInitialArea(undefined);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setError("");
    setReady(false);
    setFailed(false);
    area.current = null;
    setResetKey((value) => value + 1);
  };
  const done = async () => {
    if (saving.current || !ready || !area.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    const edit = { area: { ...area.current }, zoom };
    let confirmed = false;
    try {
      const file = await exportPhotoCrop(photo, edit.area);
      if (mounted.current) {
        confirmed = true;
        onSave(file, edit);
      }
    } catch {
      if (mounted.current) setError(t("create.photo_editor_error"));
    } finally {
      // Keep successful Done locked until history closes the editor; failures remain retryable.
      if (!confirmed) {
        saving.current = false;
        if (mounted.current) setBusy(false);
      }
    }
  };
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="photo-editor-backdrop" />
        <Dialog.Content className="photo-editor" data-main={isMain} aria-describedby="photo-editor-instruction" data-no-swipe-back
          onPointerDownOutside={(event) => event.preventDefault()}>
          <div className="photo-editor-layout">
            <header className="photo-editor-header">
              <button className="photo-editor-pill" onClick={onCancel}>{t("create.photo_cancel")}</button>
              <Dialog.Title className="photo-editor-title">{t("create.photo_edit")}</Dialog.Title>
              <button className="photo-editor-pill" onClick={reset} disabled={busy}>{t("create.photo_reset")}</button>
            </header>
            <div className="photo-editor-body">
              <div ref={attachFrame} className="photo-editor-frame" data-testid="photo-crop-frame" data-zoom={zoom.toFixed(3)} data-crop={JSON.stringify(crop)}>
                {!!cropSize.width && !failed && (
                  <Cropper key={resetKey} image={photo.originalUrl} crop={crop} zoom={zoom}
                    aspect={4 / 5} cropSize={cropSize} objectFit="cover" minZoom={1} maxZoom={4}
                    showGrid={false} restrictPosition zoomWithScroll={false} keyboardStep={10}
                    initialCroppedAreaPercentages={initialArea}
                    onCropChange={setCrop} onZoomChange={setZoom}
                    onCropAreaChange={(value) => { area.current = value; }}
                    onCropComplete={(value) => { area.current = value; }}
                    onMediaLoaded={() => setReady(true)}
                    onTouchRequest={() => !saving.current}
                    cropperProps={{ tabIndex: 0, "aria-label": t("create.photo_adjust"), role: "group" }}
                    mediaProps={{ alt: t("create.photo_edit"), draggable: false, fetchPriority: "high", onError: () => { setFailed(true); setReady(false); } }}
                    style={{ containerStyle: { borderRadius: 16, pointerEvents: busy ? "none" : "auto" }, mediaStyle: { willChange: "transform" }, cropAreaStyle: { border: "none", boxShadow: "none" } }} />
                )}
                {(!ready || busy) && !failed && <span className="photo-editor-loading" role="status"><Loader2 size={24} className="animate-spin" /><span className="sr-only">{t("create.processing")}</span></span>}
                {failed && <p className="photo-editor-load-error" role="alert">{t("create.photo_editor_error")}</p>}
              </div>
              <p id="photo-editor-instruction" className="photo-editor-instruction"><Crop size={18} aria-hidden />{t("create.photo_gesture")}</p>
              <button className="photo-editor-controls-toggle" aria-label={t("create.photo_controls")} aria-expanded={controls} onClick={() => setControls(!controls)}><SlidersHorizontal size={18} /></button>
              {controls && <div className="photo-editor-controls">
                <label htmlFor="photo-zoom">{t("create.photo_zoom")}</label>
                <input id="photo-zoom" type="range" min={1} max={4} step={0.01} value={zoom} disabled={busy} onChange={(event) => setZoom(Number(event.target.value))} />
                <div className="photo-editor-directions">
                  {([
                    ["left", ArrowLeft, "ArrowRight"], ["up", ArrowUp, "ArrowDown"],
                    ["down", ArrowDown, "ArrowUp"], ["right", ArrowRight, "ArrowLeft"],
                  ] as const).map(([key, Icon, arrow]) => <button key={key} disabled={busy} aria-label={t(`create.photo_move_${key}`)} onClick={() => {
                    // Reuse the cropper's bounded keyboard implementation for single-tap movement.
                    const target = frame.current?.querySelector('[role="group"]');
                    target?.dispatchEvent(new KeyboardEvent("keydown", { key: arrow, bubbles: true, cancelable: true }));
                    target?.dispatchEvent(new KeyboardEvent("keyup", { key: arrow, bubbles: true, cancelable: true }));
                  }}><Icon size={18} /></button>)}
                </div>
              </div>}
            </div>
            <footer className="photo-editor-footer">
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {!isMain && <button className="photo-editor-main" disabled={busy} onClick={onMain}>{t("create.photo_set_main")}</button>}
              <button className="photo-editor-done" disabled={busy || !ready} aria-busy={busy} onClick={() => void done()}>{busy && <Loader2 size={18} className="animate-spin" />}{t("create.photo_done")}</button>
              <button className="photo-editor-delete" disabled={busy} onClick={onDelete}>{t("create.photo_delete")}</button>
            </footer>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
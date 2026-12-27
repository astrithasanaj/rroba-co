import { useEffect, useRef, useState } from "react";
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus, X } from "lucide-react";
import { useTranslation } from "@/i18n";
import "./photo-management.css";

type Thumbnail = { id: string; previewUrl: string };
type Props = {
  images: Thumbnail[];
  onAdd: () => void;
  onRemove: (id: string) => void;
  onEdit: (id: string) => void;
  onReorder: (fromId: string, toId: string) => void;
  disabled?: boolean;
  large?: boolean;
};
function SortablePhoto({ image, index, onEdit, onRemove, blocked, disabled }: {
  image: Thumbnail; index: number; onEdit: Props["onEdit"]; onRemove: Props["onRemove"];
  blocked: React.RefObject<boolean>; disabled: boolean;
}) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: image.id, disabled });
  return <div ref={setNodeRef} data-photo-id={image.id} data-dragging={isDragging} className="photo-thumbnail" style={{ transform: CSS.Transform.toString(transform), transition }}>
    <button type="button" {...attributes} {...listeners} disabled={disabled} aria-roledescription={t("create.photo_sortable")}
      aria-label={t("create.photo_edit_number", { number: index + 1 })} className="photo-thumbnail-edit" style={{ WebkitTouchCallout: "none" }}
      onPointerDown={() => { blocked.current = false; }}
      onClick={() => { if (!blocked.current) onEdit(image.id); }}
      onContextMenu={event => event.preventDefault()}>
      <img src={image.previewUrl} alt={t("create.photo_number", { number: index + 1 })} draggable={false} width={84} height={105} />
    </button>
    <button type="button" disabled={disabled} aria-label={t("create.remove_photo", { number: index + 1 })} className="photo-thumbnail-delete"
      onPointerDown={event => event.stopPropagation()} onTouchStart={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()}
      onClick={event => { event.stopPropagation(); onRemove(image.id); }}>
      <span><X size={14} aria-hidden /></span>
    </button>
  </div>;
}
export function PhotoStrip({ images, onAdd, onRemove, onEdit, onReorder, disabled = false, large = false }: Props) {
  const { t } = useTranslation();
  const [activeId, setActiveId] = useState<string | null>(null);
  const blocked = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  useEffect(() => {
    if (!activeId) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const stopScroll = (event: TouchEvent) => { if (event.cancelable) event.preventDefault(); };
    document.addEventListener("touchmove", stopScroll, { passive: false });
    return () => { document.body.style.overflow = overflow; document.removeEventListener("touchmove", stopScroll); };
  }, [activeId]);
  const active = images.find(image => image.id === activeId);
  const finish = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onReorder(String(active.id), String(over.id));
    setActiveId(null);
  };
  return <div data-no-swipe-back className="photo-management" data-large={large}>
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={event => { blocked.current = true; setActiveId(String(event.active.id)); }}
      onDragEnd={finish} onDragCancel={() => setActiveId(null)}
      accessibility={{ screenReaderInstructions: { draggable: t("create.photo_keyboard") }, announcements: {
        onDragStart: () => t("create.photo_drag_start"),
        onDragOver: ({ over }) => over ? t("create.photo_drag_position", { number: images.findIndex(image => image.id === over.id) + 1 }) : undefined,
        onDragEnd: () => t("create.photo_drag_end"), onDragCancel: () => t("create.photo_drag_cancel"),
      } }}>
      <div className="no-scrollbar photo-strip" aria-label={t("create.photos")}>
        <SortableContext items={images.map(image => image.id)} strategy={rectSortingStrategy}>
          {images.map((image, index) => <SortablePhoto key={image.id} image={image} index={index} onEdit={onEdit} onRemove={onRemove} blocked={blocked} disabled={disabled} />)}
        </SortableContext>
        {images.length < 8 && <button type="button" disabled={disabled || !!activeId} aria-label={t("create.add_photo")} onClick={onAdd} className="photo-add"><Plus size={27} aria-hidden /></button>}
      </div>
      <DragOverlay style={{ pointerEvents: "none" }} dropAnimation={{ duration: 180, easing: "ease-out" }}>
        {active && <div className="photo-thumbnail photo-thumbnail-lifted" data-large={large}><img src={active.previewUrl} alt="" draggable={false} width={large ? 100 : 84} height={large ? 125 : 105} /></div>}
      </DragOverlay>
    </DndContext>
  </div>;
}

/** Local create-only photo identity and non-destructive confirmed framing. */
export type CropArea = { x: number; y: number; width: number; height: number };
export type PhotoEdit = { area: CropArea; zoom: number };
export type PendingImage = {
  id: string;
  originalFile: File;
  originalUrl: string;
  file: File;
  previewUrl: string;
  mime: string;
  edit?: PhotoEdit;
};
export type PhotoChange =
  | { type: "remove"; id: string }
  | { type: "main"; id: string }
  | { type: "confirm"; id: string; file: File; previewUrl: string; edit: PhotoEdit };

export function changePhoto(images: PendingImage[], action: PhotoChange): PendingImage[] {
  const image = images.find((item) => item.id === action.id);
  if (!image) return images;
  if (action.type === "remove") return images.filter((item) => item.id !== action.id);
  if (action.type === "main") return [image, ...images.filter((item) => item.id !== action.id)];
  return images.map((item) => item.id === action.id
    ? { ...item, file: action.file, previewUrl: action.previewUrl, mime: action.file.type, edit: action.edit }
    : item);
}

/** Percentages are relative to the orientation-correct decoded original, not the thumbnail. */
export function originalCropRect(area: CropArea, width: number, height: number): CropArea {
  if (![area.x, area.y, area.width, area.height, width, height].every(Number.isFinite)
    || area.width <= 0 || area.height <= 0 || width <= 0 || height <= 0) {
    throw new Error("Invalid crop");
  }
  // Reconcile library floating-point/rounding noise without stretching the output.
  const cropWidth = Math.min(area.width * width / 100, area.height * height / 100 * 4 / 5, width, height * 4 / 5);
  const cropHeight = cropWidth * 5 / 4;
  const centerX = (area.x + area.width / 2) * width / 100;
  const centerY = (area.y + area.height / 2) * height / 100;
  return {
    x: Math.max(0, Math.min(width - cropWidth, centerX - cropWidth / 2)),
    y: Math.max(0, Math.min(height - cropHeight, centerY - cropHeight / 2)),
    width: cropWidth,
    height: cropHeight,
  };
}

export function cropOutputSize(rect: CropArea, maxWidth: number, maxHeight: number) {
  const width = Math.max(4, Math.floor(Math.min(rect.width, maxWidth, maxHeight * 4 / 5) / 4) * 4);
  return { width, height: width * 5 / 4 };
}

export function releasePhoto(image: PendingImage) {
  URL.revokeObjectURL(image.originalUrl);
  if (image.previewUrl !== image.originalUrl) URL.revokeObjectURL(image.previewUrl);
}
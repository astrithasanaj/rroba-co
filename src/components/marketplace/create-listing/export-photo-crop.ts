import { PRODUCT_IMAGE_OPTIONS } from "@/utils/compressImage";
import { cropOutputSize, originalCropRect, type CropArea, type PendingImage } from "./photo-editing";

/** Lossless local crop; the unchanged publisher applies its normal lossy compression once. */
export async function exportPhotoCrop(photo: PendingImage, area: CropArea): Promise<File> {
  const image = new Image();
  image.src = photo.originalUrl;
  const canvas = document.createElement("canvas");
  try {
    // Browser decoding honors JPEG EXIF orientation; HEIC is already normalized by selection.
    await image.decode();
    const rect = originalCropRect(area, image.naturalWidth, image.naturalHeight);
    const output = cropOutputSize(rect, PRODUCT_IMAGE_OPTIONS.maxWidth ?? 1200, PRODUCT_IMAGE_OPTIONS.maxHeight ?? 1200);
    canvas.width = output.width;
    canvas.height = output.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, output.width, output.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (value) => value ? resolve(value) : reject(new Error("Crop failed")), "image/png",
    ));
    return new File([blob], photo.originalFile.name.replace(/\.[^.]+$/, "") + "-crop.png", { type: "image/png" });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    image.src = "";
  }
}
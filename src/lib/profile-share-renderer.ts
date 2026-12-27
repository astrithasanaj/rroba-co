import { SHARE_COLORS, type ShareTemplate } from "./profile-sharing";

export type ShareCardData = {
  handle: string;
  name: string;
  avatar: string | null;
  images: string[];
  wardrobeHeading: string;
  collageHeading: string;
};
export async function loadShareImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  await image.decode();
  return image;
}
function imageInBox(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number, cover = false) {
  const scale = (cover ? Math.max : Math.min)(w / image.naturalWidth, h / image.naturalHeight);
  const dw = image.naturalWidth * scale, dh = image.naturalHeight * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
export async function renderProfileShareCard(data: ShareCardData, template: ShareTemplate, colorIndex: number, images: Map<string, HTMLImageElement>): Promise<Blob> {
  await document.fonts.load('400 96px "Instrument Serif"');
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const color = SHARE_COLORS[colorIndex] ?? SHARE_COLORS[0];
  ctx.fillStyle = color.background; ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = color.ink; ctx.strokeStyle = color.ink;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const pill = (y: number) => {
    ctx.font = "500 34px system-ui, sans-serif";
    const width = Math.min(920, ctx.measureText(data.handle).width + 106);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(540 - width / 2, y - 34, width, 68, 34); ctx.stroke();
    ctx.font = 'italic 42px "Instrument Serif", Georgia, serif';
    ctx.fillText("R", 540 - width / 2 + 34, y + 1);
    ctx.font = "500 34px system-ui, sans-serif";
    ctx.fillText(data.handle, 560, y + 1, width - 84);
  };
  const brand = (y: number, size = 100) => {
    ctx.font = `italic ${size}px "Instrument Serif", Georgia, serif`;
    ctx.fillText("Rroba", 540, y);
  };
  if (template === "classic" || template === "minimal") {
    const diameter = template === "classic" ? 314 : 420;
    const y = template === "classic" ? 850 : 810;
    ctx.save(); ctx.beginPath(); ctx.arc(540, y, diameter / 2, 0, Math.PI * 2); ctx.clip();
    const avatar = data.avatar ? images.get(data.avatar) : null;
    if (avatar) imageInBox(ctx, avatar, 540 - diameter / 2, y - diameter / 2, diameter, diameter, true);
    else {
      ctx.globalAlpha = .13; ctx.fillRect(540 - diameter / 2, y - diameter / 2, diameter, diameter); ctx.globalAlpha = 1;
      ctx.font = "500 120px system-ui, sans-serif"; ctx.fillText((data.name.trim()[0] ?? "R").toUpperCase(), 540, y);
    }
    ctx.restore();
    pill(y + diameter / 2 + 110);
    brand(y + diameter / 2 + 280, template === "minimal" ? 80 : 110);
  } else {
    ctx.font = "600 76px system-ui, sans-serif";
    const heading = template === "wardrobe" ? data.wardrobeHeading : data.collageHeading;
    const words = heading.split(" "); const middle = Math.ceil(words.length / 2);
    ctx.fillText(words.slice(0, middle).join(" "), 540, 320, 900);
    ctx.fillText(words.slice(middle).join(" "), 540, 414, 900);
    const urls = data.images.slice(0, template === "wardrobe" ? 4 : 6);
    const columns = urls.length === 1 ? 1 : 2;
    const rows = Math.ceil(urls.length / columns);
    const boxW = columns === 1 ? 760 : 422;
    const boxH = Math.min(420, 960 / rows - 24);
    const totalW = columns * boxW + (columns - 1) * 24;
    urls.forEach((url, i) => {
      const image = images.get(url); if (!image) throw new Error("Product image unavailable");
      const x = (1080 - totalW) / 2 + (i % columns) * (boxW + 24);
      const y = 560 + Math.floor(i / columns) * (boxH + 24);
      ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, boxW, boxH, 24); ctx.clip();
      imageInBox(ctx, image, x, y, boxW, boxH); ctx.restore();
    });
    pill(1640); brand(1780, 90);
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Export unavailable")), "image/png"));
}
export function downloadShareCard(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a"); link.href = url; link.download = file.name;
  document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

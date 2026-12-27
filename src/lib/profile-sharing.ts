import { isListingAvailable } from "@/lib/listing-availability";
import type { ListingView } from "@/lib/listings";

export const SHARE_COLORS = [
  { key: "cream", background: "#F7F1E9", ink: "#542C43" },
  { key: "deep", background: "#351724", ink: "#FFF7F2" },
  { key: "signature", background: "#5A2E4A", ink: "#FFFFFF" },
  { key: "rose", background: "#E8D5DC", ink: "#442033" },
  { key: "coral", background: "#ED8D91", ink: "#351724" },
  { key: "white", background: "#FFFFFF", ink: "#351724" },
] as const;
export type ShareTemplate = "classic" | "wardrobe" | "collage" | "minimal";
export function publicProfileLink(id: string): string {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error("Invalid profile identifier");
  return `https://rroba.co/user/${encodeURIComponent(id)}`;
}
export function shareableListings(rows: ListingView[], profileId: string, now: number) {
  return rows.filter(row => row.user_id === profileId && isListingAvailable(row, now) && !!row.coverUrl).slice(0, 6);
}
export function availableShareTemplates(count: number): ShareTemplate[] {
  return count > 0 ? ["classic", "wardrobe", "collage", "minimal"] : ["classic", "minimal"];
}
export function profileHandle(username: string | null, id: string) {
  return username ? `@${username.replace(/^@/, "")}` : `@user_${id.slice(0, 8)}`;
}

import {
  emptyHistory,
  type Candidate,
  type History,
  type Signal,
} from "../lib/recommendation-ranking";
export const NOW = Date.parse("2026-12-25T12:00:00Z");
const groups = [
  ["Veshje", "Xhaketa", "Zara", "M", "Femra"],
  ["Këpucë", "Sportet", "Adidas", "42", "Meshkuj"],
  ["Interier & mobilie", "Mobilje", "IKEA", "", "Unisex"],
  ["Fëmijë & bebe", "Veshje", "H&M", "3-4 vjeç", "Vajza"],
  ["Elektronikë & zë", "Audio", "Apple", "", "Unisex"],
  ["Art & dizajn", "Pikturë", "", "", "Unisex"],
  ["Hobi", "Libra", "", "", "Unisex"],
  ["Outdoor & sport", "Kampim", "", "", "Unisex"],
] as const;
export function fixture(i: number): Candidate {
  const g = groups[Math.floor(i / 8) % groups.length]!;
  const brand =
    i % 2 === 1 && g[2] === "Zara" ? "Mango" : i % 2 === 1 && g[2] === "Adidas" ? "Nike" : g[2];
  return {
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    user_id: `10000000-0000-4000-8000-${String((i % 8) + 1).padStart(12, "0")}`,
    title: `${brand || g[0]} ${g[1]} ${i + 1}`,
    category: g[0],
    subcategory: g[1],
    brand,
    size: g[3],
    gender: g[4],
    price: 35 + (i % 8) * 5,
    description: "Isolated recommendation fixture",
    image_paths: [],
    sold: false,
    status: "active",
    condition: "Mirë",
    color: "",
    city: "Prishtinë",
    created_at: new Date(NOW - (i % 8) * 86400000).toISOString(),
    expires_at: new Date(NOW + 86400000 * 30).toISOString(),
  };
}
export const INVENTORY = Array.from({ length: 64 }, (_, i) => fixture(i));
export function signal(item: Partial<Candidate>, days = 0): Signal {
  return { item, at: new Date(NOW - days * 86400000).toISOString(), strength: 1 };
}
export function profile(group: number): History {
  const h = emptyHistory();
  const items = INVENTORY.slice(group * 8, group * 8 + 6);
  h.saves = items.slice(0, 3).map((item) => signal(item));
  h.likes = items.slice(3, 6).map((item) => signal(item));
  return h;
}
export const PROFILES: Record<string, History> = {
  new: emptyHistory(),
  women: profile(0),
  sneakers: profile(1),
  furniture: profile(2),
  children: profile(3),
  mixed: {
    ...emptyHistory(),
    saves: [
      signal(INVENTORY[0]!),
      signal(INVENTORY[8]!),
      signal(INVENTORY[16]!),
      signal(INVENTORY[32]!),
    ],
    likes: [signal(INVENTORY[1]!), signal(INVENTORY[9]!)],
  },
  searches: {
    ...emptyHistory(),
    search: [
      signal({ brand: "Zara" }),
      signal({ brand: "Mango" }),
      signal({ category: "Veshje", subcategory: "Xhaketa" }),
      signal({ category: "Veshje", size: "M" }),
    ],
  },
  views: { ...emptyHistory(), views: INVENTORY.slice(16, 22).map((item) => signal(item)) },
};

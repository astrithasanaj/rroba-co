// Single inventory-independent selling catalogue. Shopping uses these identities,
// never these counts: its options still come exclusively from available listings.
export type BrandGroup = "fashion" | "sport" | "electronics" | "interior" | "kids" | "art" | "watches" | "jewellery";

/** The brief's 200 slots, with verified replacements; stable normalized identities. */
export const PREDEFINED_BRANDS: readonly string[] = [
  "Zara",
  "H&M",
  "Mango",
  "Bershka",
  "Pull&Bear",
  "Stradivarius",
  "Massimo Dutti",
  "Oysho",
  "Reserved",
  "Sinsay",
  "New Yorker",
  "Primark",
  "Uniqlo",
  "SHEIN",
  "ASOS",
  "C&A",
  "GAP",
  "Levi's",
  "Diesel",
  "Replay",
  "Tommy Hilfiger",
  "Calvin Klein",
  "Ralph Lauren",
  "Lacoste",
  "GANT",
  "Guess",
  "Superdry",
  "Jack & Jones",
  "ONLY",
  "Vero Moda",
  "Selected",
  "Esprit",
  "United Colors of Benetton",
  "Desigual",
  "COS",
  "& Other Stories",
  "Hollister",
  "Abercrombie & Fitch",
  "Victoria's Secret",
  "Next",
  "Nike",
  "adidas",
  "Puma",
  "Reebok",
  "New Balance",
  "Jordan",
  "Under Armour",
  "ASICS",
  "Converse",
  "Vans",
  "Skechers",
  "FILA",
  "Champion",
  "The North Face",
  "Columbia",
  "Patagonia",
  "Arc'teryx",
  "Salomon",
  "Helly Hansen",
  "Timberland",
  "Dr. Martens",
  "UGG",
  "Birkenstock",
  "Crocs",
  "HOKA",
  "On",
  "Jack Wolfskin",
  "Napapijri",
  "Ellesse",
  "Kappa",
  "Louis Vuitton",
  "Gucci",
  "Chanel",
  "Dior",
  "Prada",
  "Versace",
  "Balenciaga",
  "Saint Laurent",
  "Burberry",
  "Hermès",
  "Fendi",
  "Dolce & Gabbana",
  "Givenchy",
  "Valentino",
  "Moncler",
  "Stone Island",
  "Canada Goose",
  "Palm Angels",
  "Off-White",
  "Balmain",
  "Giorgio Armani",
  "Emporio Armani",
  "BOSS",
  "HUGO",
  "Michael Kors",
  "Coach",
  "Bottega Veneta",
  "Miu Miu",
  "Loro Piana",
  "Brunello Cucinelli",
  "LC Waikiki",
  "Koton",
  "DeFacto",
  "Mavi",
  "Colin's",
  "LTB",
  "Penti",
  "FLO",
  "Kiğılı",
  "D'S Damat",
  "Damat Tween",
  "Beymen",
  "İpekyol",
  "Twist",
  "OVS",
  "Terranova",
  "Tally Weijl",
  "Calliope",
  "Piazza Italia",
  "LCW Kids",
  "U.S. Polo Assn.",
  "Pierre Cardin",
  "Antony Morato",
  "Liu Jo",
  "Pinko",
  "Pepe Jeans",
  "Scotch & Soda",
  "Tudors",
  "Lindex",
  "Gatta",
  "Rolex",
  "Omega",
  "Cartier",
  "Patek Philippe",
  "Audemars Piguet",
  "TAG Heuer",
  "Breitling",
  "Tissot",
  "Longines",
  "Tudor",
  "Seiko",
  "Casio",
  "Citizen",
  "Fossil",
  "Swatch",
  "Hublot",
  "IWC Schaffhausen",
  "Richard Mille",
  "Daniel Wellington",
  "Festina",
  "Pandora",
  "Swarovski",
  "Tiffany & Co.",
  "Bvlgari",
  "Chopard",
  "Zara Kids",
  "H&M Kids",
  "Name It",
  "Carter's",
  "Chicco",
  "Mayoral",
  "Mothercare",
  "Petit Bateau",
  "Stokke",
  "Disney",
  "LEGO",
  "Fisher-Price",
  "Cybex",
  "Bugaboo",
  "Pampers",
  "Apple",
  "Samsung",
  "Xiaomi",
  "Huawei",
  "Sony",
  "LG",
  "Lenovo",
  "HP",
  "Dell",
  "ASUS",
  "Acer",
  "JBL",
  "Bose",
  "Philips",
  "Nintendo",
  "IKEA",
  "JYSK",
  "Zara Home",
  "H&M Home",
  "KARE Design",
  "Koçtaş",
  "Bellona",
  "İstikbal",
  "Enza Home",
  "Doğtaş",
  "Kelebek",
  "Bosch",
  "Siemens",
  "Electrolux",
  "Dyson"
];

const GROUP_BRANDS: Record<BrandGroup, readonly string[]> = {
  "fashion": [
    "Zara",
    "H&M",
    "Mango",
    "Bershka",
    "Pull&Bear",
    "Stradivarius",
    "Massimo Dutti",
    "SHEIN",
    "ASOS",
    "Uniqlo",
    "Nike",
    "adidas",
    "Puma",
    "New Balance",
    "Reebok",
    "Under Armour",
    "The North Face",
    "Columbia",
    "Patagonia",
    "Champion",
    "Converse",
    "Vans",
    "Timberland",
    "UGG",
    "Skechers",
    "Dr. Martens",
    "Birkenstock",
    "Salomon",
    "ASICS",
    "Jordan",
    "Tommy Hilfiger",
    "Calvin Klein",
    "Ralph Lauren",
    "Lacoste",
    "Guess",
    "Levi's",
    "Diesel",
    "Michael Kors",
    "Armani Exchange",
    "Gucci",
    "Louis Vuitton",
    "Prada",
    "Chanel",
    "Dior",
    "Balenciaga",
    "Burberry",
    "Versace",
    "Saint Laurent",
    "Fendi",
    "LC Waikiki",
    "Koton",
    "DeFacto",
    "New Yorker",
    "Terranova",
    "Calliope",
    "Kiabi",
    "Sinsay",
    "Reserved",
    "Cropp",
    "House",
    "Mohito",
    "Mavi",
    "Colin's",
    "Penti",
    "Deichmann",
    "BOSS",
    "Emporio Armani",
    "Superdry",
    "Ellesse",
    "Oysho",
    "Primark",
    "C&A",
    "GAP",
    "Replay",
    "GANT",
    "Jack & Jones",
    "ONLY",
    "Vero Moda",
    "Selected",
    "Esprit",
    "United Colors of Benetton",
    "Desigual",
    "COS",
    "& Other Stories",
    "Hollister",
    "Abercrombie & Fitch",
    "Victoria's Secret",
    "Next",
    "Hermès",
    "Dolce & Gabbana",
    "Givenchy",
    "Valentino",
    "Moncler",
    "Stone Island",
    "Canada Goose",
    "Palm Angels",
    "Off-White",
    "Balmain",
    "Giorgio Armani",
    "HUGO",
    "Coach",
    "Bottega Veneta",
    "Miu Miu",
    "Loro Piana",
    "Brunello Cucinelli",
    "LTB",
    "FLO",
    "Kiğılı",
    "D'S Damat",
    "Damat Tween",
    "Beymen",
    "İpekyol",
    "Twist",
    "OVS",
    "Tally Weijl",
    "Piazza Italia",
    "U.S. Polo Assn.",
    "Pierre Cardin",
    "Antony Morato",
    "Liu Jo",
    "Pinko",
    "Pepe Jeans",
    "Scotch & Soda",
    "Tudors",
    "Lindex",
    "Gatta",
    "Helly Hansen",
    "Arc'teryx",
    "Decathlon",
    "Quechua",
    "Wilson",
    "Head",
    "Babolat",
    "Garmin",
    "Speedo",
    "Umbro",
    "Lotto",
    "Mammut",
    "Jack Wolfskin",
    "Merrell",
    "Mizuno",
    "HOKA",
    "On",
    "FILA",
    "Crocs",
    "Napapijri",
    "Kappa"
  ],
  "sport": [
    "Nike",
    "adidas",
    "Puma",
    "Under Armour",
    "The North Face",
    "Columbia",
    "Patagonia",
    "Salomon",
    "Helly Hansen",
    "Arc'teryx",
    "Decathlon",
    "Quechua",
    "Wilson",
    "Head",
    "Babolat",
    "Garmin",
    "Speedo",
    "Umbro",
    "Lotto",
    "Mammut",
    "Jack Wolfskin",
    "Merrell",
    "Mizuno",
    "HOKA",
    "On",
    "New Balance",
    "Reebok",
    "Champion",
    "ASICS",
    "Jordan",
    "Converse",
    "Vans",
    "Skechers",
    "FILA",
    "Timberland",
    "Dr. Martens",
    "UGG",
    "Birkenstock",
    "Crocs",
    "Napapijri",
    "Ellesse",
    "Kappa"
  ],
  "electronics": [
    "Apple",
    "Samsung",
    "Sony",
    "LG",
    "Xiaomi",
    "Huawei",
    "Lenovo",
    "HP",
    "Dell",
    "ASUS",
    "Acer",
    "Microsoft",
    "Canon",
    "Nikon",
    "JBL",
    "Bose",
    "Philips",
    "Panasonic",
    "Logitech",
    "Nintendo",
    "Google",
    "OnePlus",
    "Motorola",
    "Nokia",
    "DJI",
    "GoPro",
    "Beats",
    "Sennheiser",
    "Anker",
    "Hisense"
  ],
  "interior": [
    "IKEA",
    "JYSK",
    "Zara Home",
    "H&M Home",
    "English Home",
    "Madame Coco",
    "KARE Design",
    "BoConcept",
    "Natuzzi",
    "Bellona",
    "İstikbal",
    "Doğtaş",
    "Enza Home",
    "Koçtaş",
    "Villeroy & Boch",
    "Philips",
    "Bosch",
    "Beko",
    "Gorenje",
    "Electrolux",
    "Kelebek",
    "Siemens",
    "Dyson",
    "Apple",
    "Samsung",
    "Sony",
    "LG"
  ],
  "kids": [
    "Zara Kids",
    "H&M Kids",
    "LC Waikiki",
    "Nike",
    "adidas",
    "Chicco",
    "Cybex",
    "Bugaboo",
    "Maxi-Cosi",
    "Joie",
    "Stokke",
    "BabyBjörn",
    "Philips Avent",
    "LEGO",
    "Fisher-Price",
    "Barbie",
    "Disney",
    "Playmobil",
    "Pampers",
    "Carter's",
    "Name It",
    "Mayoral",
    "Mothercare",
    "Petit Bateau",
    "Zara",
    "H&M",
    "Next",
    "Sinsay",
    "Lindex",
    "LCW Kids"
  ],
  "art": [
    "LEGO",
    "Ravensburger",
    "Hasbro",
    "Mattel",
    "Faber-Castell",
    "STAEDTLER",
    "Winsor & Newton",
    "Yamaha",
    "Fender",
    "Casio",
    "Gibson",
    "Roland",
    "Pokémon",
    "Funko",
    "Cricut"
  ],
  "watches": [
    "Rolex",
    "Omega",
    "Cartier",
    "Patek Philippe",
    "Audemars Piguet",
    "TAG Heuer",
    "Breitling",
    "Tissot",
    "Longines",
    "Tudor",
    "Seiko",
    "Casio",
    "Citizen",
    "Fossil",
    "Swatch",
    "Hublot",
    "IWC Schaffhausen",
    "Richard Mille",
    "Daniel Wellington",
    "Festina",
    "Emporio Armani",
    "Michael Kors",
    "Apple",
    "Samsung",
    "Bvlgari",
    "Chopard"
  ],
  "jewellery": [
    "Pandora",
    "Swarovski",
    "Tiffany & Co.",
    "Bvlgari",
    "Chopard",
    "Cartier"
  ]
};

const ALIASES: Record<string, readonly string[]> = {
  "LC Waikiki": ["LCW", "LCWAIKIKI"],
  "LCW Kids": ["Waikiki Kids", "LC Waikiki Kids"],
  "Next": ["NEXT Baby", "Next Kids"],
  "Louis Vuitton": ["LV"],
  "BOSS": ["Hugo Boss"],
  "HUGO": ["Hugo Boss"],
  "Dolce & Gabbana": ["Dolce Gabbana", "D&G"],
  "The North Face": ["North Face", "TNF"],
  "Saint Laurent": ["YSL", "Yves Saint Laurent"],
  "Calvin Klein": ["CK"],
  "Ralph Lauren": ["Polo Ralph Lauren"],
  "Dr. Martens": ["Doc Martens", "Dr Martens", "Doc Marten"],
  "Under Armour": ["Under Armor", "UA"],
  "New Balance": ["NB"],
  "Jordan": ["Air Jordan"],
  "Levi's": ["Levi Strauss"],
  "Tommy Hilfiger": ["Tommy"],
  "HOKA": ["Hoka One One"],
  "On": ["On Running"],
  "Dior": ["Christian Dior"],
  "Michael Kors": ["MK"],
  "Massimo Dutti": ["Massimo"],
  "HP": ["Hewlett Packard"],
};

/** Product lines stay discoverable; parent association does not rewrite legacy listings. */
const PARENTS: Record<string, string> = { "Zara Kids": "Zara", "H&M Kids": "H&M", "LCW Kids": "LC Waikiki", "Zara Home": "Zara", "H&M Home": "H&M" };
export const BRAND_MAX_LENGTH = 60;

const SPECIAL_LETTERS: Record<string, string> = { "ı": "i", "ø": "o", "ß": "ss", "æ": "ae", "œ": "oe", "đ": "d", "ł": "l" };

function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ıøßæœđł]/g, (ch) => SPECIAL_LETTERS[ch] ?? ch);
}

/** Display form: trimmed, inner whitespace collapsed, spelling and case untouched. */
export function cleanBrandName(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ");
}

/**
 * Identity used to compare brands: case, accents, spaces and punctuation are ignored,
 * and "&" equals "and" ("H&M" = "hm" = "H M", "Pull and Bear" = "Pull&Bear", "Levis" = "Levi's").
 */
export function brandMatchKey(raw: string | null | undefined): string {
  const folded = foldText(cleanBrandName(raw));
  const plain = folded.replace(/[^a-z0-9\u0370-\uffff]+/g, "");
  const withoutAnd = folded.replace(/\band\b|&|\+/g, " ").replace(/[^a-z0-9\u0370-\uffff]+/g, "");
  return withoutAnd || plain;
}

export type CatalogBrand = { name: string; key: string; groups: BrandGroup[]; aliasKeys: string[]; words: string[]; parentName: string | null };

function build(): CatalogBrand[] {
  const byKey = new Map<string, CatalogBrand>();
  for (const group of Object.keys(GROUP_BRANDS) as BrandGroup[]) {
    for (const name of GROUP_BRANDS[group]) {
      const key = brandMatchKey(name);
      const existing = byKey.get(key);
      if (existing) {
        if (!existing.groups.includes(group)) existing.groups.push(group);
      } else byKey.set(key, { name, key, groups: [group], aliasKeys: (ALIASES[name] ?? []).map(brandMatchKey), words: foldText(name).split(/[^a-z0-9]+/).filter(Boolean), parentName: PARENTS[name] ?? null });
    }
  }
  return [...byKey.values()].sort((a, b) => foldText(a.name).localeCompare(foldText(b.name)));
}
export const BRAND_CATALOG: readonly CatalogBrand[] = build();
const BY_KEY = new Map<string, CatalogBrand>();
// Canonical names always take precedence over an ambiguous searchable alias.
for (const brand of BRAND_CATALOG) BY_KEY.set(brand.key, brand);
for (const brand of BRAND_CATALOG) for (const alias of brand.aliasKeys) if (!BY_KEY.has(alias)) BY_KEY.set(alias, brand);

export function canonicalBrand(input: string | null | undefined): string | null {
  return BY_KEY.get(brandMatchKey(input))?.name ?? null;
}
export function brandSearchTerms(input: string): string[] {
  const name = canonicalBrand(input) ?? cleanBrandName(input);
  return [name, ...(ALIASES[name] ?? [])];
}
export function isSameBrand(a: string | null | undefined, b: string | null | undefined): boolean {
  const key = brandMatchKey(canonicalBrand(a) ?? a);
  return key !== "" && key === brandMatchKey(canonicalBrand(b) ?? b);
}
const CATEGORY_GROUP: Record<string, BrandGroup> = { "Veshje": "fashion", "Këpucë": "fashion", "Çanta": "fashion", "Aksesorë": "fashion", "Outdoor & sport": "sport", "Elektronikë & zë": "electronics", "Interier & mobilie": "interior", "Fëmijë & bebe": "kids", "Art & dizajn": "art", "Hobi": "art" };
export function brandGroupForCategory(category: string | null | undefined): BrandGroup { return CATEGORY_GROUP[category ?? ""] ?? "fashion"; }
export function brandsInGroup(group: BrandGroup): CatalogBrand[] { return BRAND_CATALOG.filter(b => b.groups.includes(group)); }

export type BrandContext = { category?: string | null; subcategory?: string | null; gender?: string | null };
export type BrandProduct = "womenswear" | "menswear" | "clothing" | "shoes" | "bags" | "watches" | "jewellery" | "accessories" | "kidsClothing" | "babyEquipment" | "toys" | "phones" | "computers" | "audio" | "cameras" | "electronics" | "furniture" | "decor" | "appliances" | "interior" | "sport" | "art" | "hobby" | "music" | "books" | "pets" | "tickets" | "lighting" | "cycling" | "camping" | "ski" | "fitness" | "kidsShoes";
export function brandProductFor(context: BrandContext): BrandProduct {
  const { category, subcategory, gender } = context;
  if (category === "Veshje") return gender === "Meshkuj" ? "menswear" : gender === "Femra" ? "womenswear" : "clothing";
  if (category === "Këpucë") return "shoes";
  if (category === "Çanta") return "bags";
  if (category === "Aksesorë") return subcategory === "Ora" ? "watches" : subcategory === "Bizhuteri" ? "jewellery" : "accessories";
  if (category === "Fëmijë & bebe") return subcategory === "Këpucë" ? "kidsShoes" : subcategory === "Lodra" ? "toys" : subcategory === "Karrocë" || subcategory === "Aksesorë bebeje" ? "babyEquipment" : "kidsClothing";
  if (category === "Elektronikë & zë") return subcategory === "Telefona" ? "phones" : subcategory === "Kompjuterë" ? "computers" : subcategory === "Audio" ? "audio" : subcategory === "Kamera" ? "cameras" : "electronics";
  if (category === "Interier & mobilie") return subcategory === "Ndriçim" ? "lighting" : subcategory === "Mobilje" ? "furniture" : subcategory === "Dekor" || subcategory === "Tekstil" ? "decor" : subcategory === "Kuzhinë" ? "appliances" : "interior";
  if (category === "Outdoor & sport") return subcategory === "Bicikletë" ? "cycling" : subcategory === "Kampim" ? "camping" : subcategory === "Ski & dëborë" ? "ski" : subcategory === "Fitness" ? "fitness" : subcategory === "Këpucë sportive" ? "shoes" : "sport";
  if (category === "Art & dizajn") return subcategory === "Fotografi" ? "cameras" : "art";
  if (category === "Hobi") return subcategory === "Muzikë & instrumente" ? "music" : subcategory === "Libra" ? "books" : subcategory === "Kafshë shtëpiake" ? "pets" : subcategory === "Bileta koncerti & ngjarje" ? "tickets" : subcategory === "Foto & kamera" ? "cameras" : subcategory === "Lojra tavoline & kartela" ? "toys" : subcategory === "Krijime me duar" ? "art" : "hobby";
  return "clothing";
}
const RECOMMENDED: Record<BrandProduct, readonly string[]> = {
 music: ["Yamaha", "Fender", "Gibson", "Roland", "Casio", "Sony", "JBL", "Bose"],
 books: [], pets: [], tickets: [],
 lighting: ["Philips", "IKEA", "JYSK", "KARE Design", "Xiaomi"],
 cycling: ["Decathlon", "Garmin", "Quechua"],
 camping: ["The North Face", "Columbia", "Patagonia", "Salomon", "Jack Wolfskin", "Quechua", "Decathlon", "Mammut", "Helly Hansen"],
 ski: ["Salomon", "The North Face", "Columbia", "Helly Hansen", "Patagonia", "Head", "Mammut", "Decathlon"],
 fitness: ["Nike", "adidas", "Puma", "Under Armour", "Reebok", "Decathlon", "Garmin", "New Balance", "Champion", "ASICS"],
 kidsShoes: ["Nike", "adidas", "New Balance", "Puma", "Converse", "Vans", "Skechers", "Crocs", "Chicco", "Next", "Zara Kids", "H&M Kids"],
 womenswear: ["Zara", "H&M", "Mango", "Bershka", "Stradivarius", "SHEIN", "LC Waikiki", "Koton", "Reserved", "Sinsay", "DeFacto", "Guess", "Calvin Klein", "Gucci", "Prada"],
 menswear: ["Zara", "H&M", "Nike", "adidas", "Tommy Hilfiger", "Calvin Klein", "BOSS", "Lacoste", "Ralph Lauren", "Jack & Jones", "LC Waikiki", "Mavi", "Diesel", "Stone Island", "Moncler"],
 clothing: ["Zara", "H&M", "Mango", "LC Waikiki", "Nike", "adidas", "Bershka", "Pull&Bear", "New Yorker", "Koton", "Reserved", "Sinsay"],
 shoes: ["Nike", "adidas", "Jordan", "New Balance", "Puma", "ASICS", "Converse", "Vans", "Skechers", "Timberland", "UGG", "HOKA", "Salomon", "Gucci", "Balenciaga"],
 bags: ["Michael Kors", "Guess", "Zara", "Coach", "Louis Vuitton", "Gucci", "Prada", "Chanel", "Dior", "Hermès", "Saint Laurent", "Bottega Veneta", "Pinko", "Liu Jo"],
 watches: ["Rolex", "Omega", "Cartier", "Tissot", "Casio", "Seiko", "Fossil", "TAG Heuer", "Breitling", "Patek Philippe", "Audemars Piguet", "Hublot", "Emporio Armani", "Apple", "Samsung"],
 jewellery: ["Pandora", "Swarovski", "Cartier", "Tiffany & Co.", "Bvlgari", "Chopard"],
 accessories: ["Zara", "H&M", "Gucci", "Prada", "Ray-Ban", "Michael Kors", "Guess", "Calvin Klein", "BOSS", "Emporio Armani", "Louis Vuitton", "Burberry"],
 kidsClothing: ["Zara Kids", "H&M Kids", "LC Waikiki", "Name It", "Chicco", "Carter's", "Next", "Mayoral", "Disney", "Nike", "adidas", "Sinsay", "LCW Kids", "Petit Bateau", "Lindex"],
 babyEquipment: ["Cybex", "Bugaboo", "Chicco", "Fisher-Price", "Mothercare", "Stokke", "Maxi-Cosi", "Joie", "BabyBjörn", "Philips Avent", "Pampers"],
 toys: ["LEGO", "Fisher-Price", "Disney", "Barbie", "Playmobil", "Hasbro", "Mattel", "Ravensburger", "Pokémon", "Funko"],
 phones: ["Apple", "Samsung", "Xiaomi", "Huawei", "Google", "OnePlus", "Motorola", "Nokia", "Sony"],
 computers: ["Apple", "Lenovo", "HP", "Dell", "ASUS", "Acer", "Microsoft", "Samsung", "Huawei", "LG"],
 audio: ["Apple", "Samsung", "Sony", "JBL", "Bose", "Philips", "Beats", "Sennheiser", "Anker", "Panasonic"],
 cameras: ["Canon", "Nikon", "Sony", "Panasonic", "DJI", "GoPro", "Logitech"],
 electronics: ["Apple", "Samsung", "Sony", "LG", "Xiaomi", "Huawei", "Lenovo", "HP", "Dell", "ASUS", "Acer", "JBL", "Bose", "Philips", "Nintendo"],
 furniture: ["IKEA", "JYSK", "Bellona", "İstikbal", "KARE Design", "Enza Home", "Doğtaş", "Kelebek", "BoConcept", "Natuzzi", "Koçtaş"],
 decor: ["IKEA", "JYSK", "Zara Home", "H&M Home", "KARE Design", "English Home", "Madame Coco", "Villeroy & Boch", "Koçtaş", "BoConcept"],
 appliances: ["Bosch", "Siemens", "Samsung", "LG", "Philips", "Electrolux", "Dyson", "Beko", "Gorenje", "Hisense"],
 interior: ["IKEA", "JYSK", "Zara Home", "H&M Home", "KARE Design", "Bellona", "İstikbal", "Enza Home", "Doğtaş", "Kelebek", "Philips"],
 sport: ["Nike", "adidas", "Puma", "Under Armour", "The North Face", "Columbia", "Patagonia", "Salomon", "Helly Hansen", "Arc'teryx", "Decathlon", "Wilson", "Head", "Garmin", "Jack Wolfskin"],
 art: ["Faber-Castell", "STAEDTLER", "Winsor & Newton", "Cricut", "LEGO", "Ravensburger", "Canon", "Nikon", "Yamaha", "Fender"],
 hobby: ["LEGO", "Ravensburger", "Hasbro", "Mattel", "Yamaha", "Fender", "Casio", "Gibson", "Roland", "Pokémon", "Funko", "Cricut"],
};
export function suggestedBrands(category?: string | null, subcategory?: string | null, gender?: string | null): string[] {
  return RECOMMENDED[brandProductFor({ category, subcategory, gender })].filter(n => canonicalBrand(n) !== null);
}
export function relevantBrands(context: BrandContext): CatalogBrand[] {
  if (!context.category) return [...BRAND_CATALOG];
  const product = brandProductFor(context);
  const names = RECOMMENDED[product];
  if (product === "kidsClothing") return BRAND_CATALOG.filter(b => names.includes(b.name) || b.name === "Mothercare");
  if (["phones", "computers", "audio", "cameras", "furniture", "decor", "appliances", "toys", "babyEquipment", "music", "books", "pets", "tickets", "lighting", "cycling", "camping", "ski", "fitness", "kidsShoes"].includes(product)) return BRAND_CATALOG.filter(b => names.includes(b.name));
  const group: BrandGroup = product === "watches" ? "watches" : product === "jewellery" ? "jewellery" : brandGroupForCategory(context.category);
  return brandsInGroup(group);
}
export type RecentBrandRow = { brand: string | null; category: string | null; subcategory: string | null; gender: string | null };
/** Rows are already ordered newest first, scoped to the authenticated owner. */
export function recentRelevantBrands(rows: RecentBrandRow[], context: BrandContext): string[] {
  const relevant = new Set(relevantBrands(context).map(b => b.key));
  const found = new Map<string, string>();
  for (const row of rows) {
    if (context.category && brandProductFor(row) !== brandProductFor(context)) continue;
    const name = canonicalBrand(row.brand) ?? cleanBrandName(row.brand);
    const key = brandMatchKey(name);
    if (!key || isNoBrandText(name) || (canonicalBrand(name) && !relevant.has(key))) continue;
    if (!found.has(key)) found.set(key, name);
    if (found.size === 5) break;
  }
  return [...found.values()];
}

/** Ways of writing "no brand"; the stored representation is the existing empty value. */
const NO_BRAND_KEYS = new Set(["pamarke", "nobrand", "na", "none", "unbranded", "asnje", "skamarke"]);
export function isNoBrandText(input: string | null | undefined): boolean {
  const clean = cleanBrandName(input);
  if (clean === "" ) return false;
  return /^[-–—.]+$/.test(clean) || NO_BRAND_KEYS.has(brandMatchKey(clean));
}

/** Local, instant search: exact first, then prefix, then partial; relevant category breaks ties. */
export function searchBrands(query: string, category?: string | null, subcategory?: string | null, gender?: string | null): CatalogBrand[] {
  const q = brandMatchKey(query);
  if (!q) return [];
  const relevant = new Set(relevantBrands({ category, subcategory, gender }).map(b => b.key));
  const scored: { brand: CatalogBrand; score: number }[] = [];
  for (const brand of BRAND_CATALOG) {
    let score = 0;
    if (brand.key === q || brand.aliasKeys.includes(q)) score = 100;
    else if (brand.key.startsWith(q)) score = 80;
    else if (q.length >= 2 && brand.aliasKeys.some((a) => a.startsWith(q))) score = 70;
    else if (brand.words.some((_, i) => i > 0 && brand.words.slice(i).join("").startsWith(q))) score = 60;
    else if (q.length >= 2 && brand.key.includes(q)) score = 40;
    // A longer custom name that begins with a curated brand ("Nike Vintage Studio") still shows that brand.
    else if (brand.key.length >= 3 && q.startsWith(brand.key)) score = 30;
    if (score > 0) scored.push({ brand, score });
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(relevant.has(b.brand.key)) - Number(relevant.has(a.brand.key)) ||
        a.brand.name.localeCompare(b.brand.name),
    )
    .map((s) => s.brand);
}

const URL_LIKE = /(https?:|ftp:|www\.|:\/\/|\.(com|net|org|info|biz|shop|store|online|site|xyz|ru|al|ks|mk|io|co)(\/|\b))/i;
const EMAIL_LIKE = /\S+@\S+\.\S+/;
const PHONE_LIKE = /(\+?\d[\s().-]?){7,}/;

/** A brand a seller typed themselves, cleaned; null when it cannot be accepted. */
export function validateCustomBrand(input: string | null | undefined): string | null {
  const clean = cleanBrandName(input);
  if (clean === "" || clean.length > BRAND_MAX_LENGTH) return null;
  if (/[<>{}\\`]|[\u0000-\u001f\u007f]/.test(clean)) return null;
  if (!/[\p{L}\p{N}]/u.test(clean)) return null;
  if (URL_LIKE.test(clean) || EMAIL_LIKE.test(clean) || PHONE_LIKE.test(clean)) return null;
  if (/(.)\1{5,}/u.test(clean)) return null;
  return clean;
}

export type BrandChoice =
  | { kind: "none" }
  | { kind: "catalog"; name: string }
  | { kind: "custom"; name: string }
  | { kind: "invalid" };

/** What a typed value means: no brand, a curated brand (never a duplicate spelling), a custom brand, or rejected. */
export function resolveBrandInput(input: string | null | undefined): BrandChoice {
  const clean = cleanBrandName(input);
  if (clean === "" || isNoBrandText(clean)) return { kind: "none" };
  const canonical = canonicalBrand(clean);
  if (canonical) return { kind: "catalog", name: canonical };
  const custom = validateCustomBrand(clean);
  return custom ? { kind: "custom", name: custom } : { kind: "invalid" };
}

import type { CatalogColor, Category, Spec } from "../db/schema.js";

/**
 * Starter Apple catalog, inserted the first time the catalog table is empty.
 * It's a starting point: names, storage/colour options and headline specs only. Edit or add models in
 * Admin → Catalog (new releases included); photos come from products that already use the model or from uploads.
 */

/** Approximate finishes for Apple colour names, shown as the swatch next to the colour. */
export const COLOR_HEX: Record<string, string> = {
  black: "#1d1d1f",
  white: "#f4f4f2",
  silver: "#e3e4e6",
  gold: "#e8d5b5",
  "rose gold": "#e6c7c2",
  "space gray": "#5e5e62",
  "space black": "#2b2b2d",
  "jet black": "#1d1d1f",
  graphite: "#4a4a4c",
  midnight: "#232a35",
  starlight: "#efe8dc",
  "(product)red": "#c8102e",
  blue: "#a9bfd9",
  "sierra blue": "#a7c1d9",
  "pacific blue": "#2f4f63",
  "deep blue": "#2e3a52",
  "mist blue": "#a8b9cc",
  "sky blue": "#c7d6e4",
  ultramarine: "#5b6fd6",
  teal: "#7fb6b0",
  green: "#c9d8c5",
  "alpine green": "#4c5c4b",
  sage: "#b9c3a8",
  yellow: "#f5e39a",
  purple: "#cfc4dd",
  "deep purple": "#4f4458",
  lavender: "#d8cfe6",
  pink: "#f2d4d7",
  orange: "#f2a35e",
  "black titanium": "#3b3b3d",
  "white titanium": "#e9e7e2",
  "natural titanium": "#c9c2b6",
  "desert titanium": "#bfa48f",
  "blue titanium": "#4a5463",
  "cosmic orange": "#d9773b",
  "light gold": "#e8dcc5",
  "cloud white": "#f2f1ed",
};

export interface SeedModel {
  name: string;
  category: Category;
  released: string;
  storageOptions: string[];
  colors: CatalogColor[];
  specs: Spec[];
}

const colors = (...names: string[]): CatalogColor[] =>
  names.map((name) => ({ name, hex: COLOR_HEX[name.toLowerCase()] }));
const specs = (pairs: Record<string, string>): Spec[] =>
  Object.entries(pairs).map(([label, value]) => ({ label, value }));

const model = (
  name: string,
  category: Category,
  released: string,
  storageOptions: string[],
  colorList: CatalogColor[],
  specList: Record<string, string>,
): SeedModel => ({ name, category, released, storageOptions, colors: colorList, specs: specs(specList) });

const S = {
  a: ["64GB", "128GB", "256GB"],
  b: ["128GB", "256GB", "512GB"],
  c: ["128GB", "256GB", "512GB", "1TB"],
  d: ["256GB", "512GB", "1TB"],
  e: ["256GB", "512GB", "1TB", "2TB"],
  f: ["64GB", "128GB", "256GB", "512GB"],
};

const pro17 = colors("Cosmic Orange", "Deep Blue", "Silver");
const pro16 = colors("Black Titanium", "White Titanium", "Natural Titanium", "Desert Titanium");
const pro15 = colors("Black Titanium", "White Titanium", "Blue Titanium", "Natural Titanium");
const pro14 = colors("Space Black", "Silver", "Gold", "Deep Purple");
const pro13 = colors("Graphite", "Gold", "Silver", "Sierra Blue", "Alpine Green");

export const SEED_MODELS: SeedModel[] = [
  // ---------- iPhone ----------
  model("iPhone 17 Pro Max", "iphone", "September 2025", ["256GB", "512GB", "1TB", "2TB"], pro17, {
    Display: "6.9″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A19 Pro",
    Camera: "48MP Fusion, 48MP Ultra Wide, 48MP Telephoto",
    "Front camera": "18MP Center Stage",
    Released: "September 2025",
  }),
  model("iPhone 17 Pro", "iphone", "September 2025", S.d, pro17, {
    Display: "6.3″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A19 Pro",
    Camera: "48MP Fusion, 48MP Ultra Wide, 48MP Telephoto",
    "Front camera": "18MP Center Stage",
    Released: "September 2025",
  }),
  model("iPhone Air", "iphone", "September 2025", S.d, colors("Space Black", "Cloud White", "Light Gold", "Sky Blue"), {
    Display: "6.5″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A19 Pro",
    Camera: "48MP Fusion",
    "Front camera": "18MP Center Stage",
    SIM: "eSIM only",
    Released: "September 2025",
  }),
  model("iPhone 17", "iphone", "September 2025", ["256GB", "512GB"], colors("Black", "White", "Mist Blue", "Sage", "Lavender"), {
    Display: "6.3″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A19",
    Camera: "48MP Fusion, 48MP Ultra Wide",
    "Front camera": "18MP Center Stage",
    Released: "September 2025",
  }),
  model("iPhone 16e", "iphone", "February 2025", S.b, colors("Black", "White"), {
    Display: "6.1″ Super Retina XDR",
    Chip: "A18",
    Camera: "48MP Fusion",
    Modem: "Apple C1",
    Released: "February 2025",
  }),
  model("iPhone 16 Pro Max", "iphone", "September 2024", S.d, pro16, {
    Display: "6.9″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A18 Pro",
    Camera: "48MP Fusion, 48MP Ultra Wide, 12MP 5x Telephoto",
    Released: "September 2024",
  }),
  model("iPhone 16 Pro", "iphone", "September 2024", S.c, pro16, {
    Display: "6.3″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A18 Pro",
    Camera: "48MP Fusion, 48MP Ultra Wide, 12MP 5x Telephoto",
    Released: "September 2024",
  }),
  model("iPhone 16 Plus", "iphone", "September 2024", S.b, colors("Black", "White", "Pink", "Teal", "Ultramarine"), {
    Display: "6.7″ Super Retina XDR",
    Chip: "A18",
    Camera: "48MP Fusion, 12MP Ultra Wide",
    Released: "September 2024",
  }),
  model("iPhone 16", "iphone", "September 2024", S.b, colors("Black", "White", "Pink", "Teal", "Ultramarine"), {
    Display: "6.1″ Super Retina XDR",
    Chip: "A18",
    Camera: "48MP Fusion, 12MP Ultra Wide",
    Released: "September 2024",
  }),
  model("iPhone 15 Pro Max", "iphone", "September 2023", S.d, pro15, {
    Display: "6.7″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A17 Pro",
    Camera: "48MP Main, 12MP Ultra Wide, 12MP 5x Telephoto",
    Released: "September 2023",
  }),
  model("iPhone 15 Pro", "iphone", "September 2023", S.c, pro15, {
    Display: "6.1″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A17 Pro",
    Camera: "48MP Main, 12MP Ultra Wide, 12MP 3x Telephoto",
    Released: "September 2023",
  }),
  model("iPhone 15 Plus", "iphone", "September 2023", S.b, colors("Black", "Blue", "Green", "Yellow", "Pink"), {
    Display: "6.7″ Super Retina XDR, Dynamic Island",
    Chip: "A16 Bionic",
    Camera: "48MP Main, 12MP Ultra Wide",
    Released: "September 2023",
  }),
  model("iPhone 15", "iphone", "September 2023", S.b, colors("Black", "Blue", "Green", "Yellow", "Pink"), {
    Display: "6.1″ Super Retina XDR, Dynamic Island",
    Chip: "A16 Bionic",
    Camera: "48MP Main, 12MP Ultra Wide",
    Released: "September 2023",
  }),
  model("iPhone 14 Pro Max", "iphone", "September 2022", S.c, pro14, {
    Display: "6.7″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A16 Bionic",
    Camera: "48MP Main, 12MP Ultra Wide, 12MP 3x Telephoto",
    Released: "September 2022",
  }),
  model("iPhone 14 Pro", "iphone", "September 2022", S.c, pro14, {
    Display: "6.1″ Super Retina XDR, ProMotion, Always-On",
    Chip: "A16 Bionic",
    Camera: "48MP Main, 12MP Ultra Wide, 12MP 3x Telephoto",
    Released: "September 2022",
  }),
  model("iPhone 14 Plus", "iphone", "October 2022", S.b, colors("Midnight", "Starlight", "Blue", "Purple", "Yellow", "(PRODUCT)RED"), {
    Display: "6.7″ Super Retina XDR",
    Chip: "A15 Bionic",
    Camera: "12MP Main, 12MP Ultra Wide",
    Released: "October 2022",
  }),
  model("iPhone 14", "iphone", "September 2022", S.b, colors("Midnight", "Starlight", "Blue", "Purple", "Yellow", "(PRODUCT)RED"), {
    Display: "6.1″ Super Retina XDR",
    Chip: "A15 Bionic",
    Camera: "12MP Main, 12MP Ultra Wide",
    Released: "September 2022",
  }),
  model("iPhone 13 Pro Max", "iphone", "September 2021", S.c, pro13, {
    Display: "6.7″ Super Retina XDR, ProMotion",
    Chip: "A15 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide, 12MP 3x Telephoto",
    Released: "September 2021",
  }),
  model("iPhone 13 Pro", "iphone", "September 2021", S.c, pro13, {
    Display: "6.1″ Super Retina XDR, ProMotion",
    Chip: "A15 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide, 12MP 3x Telephoto",
    Released: "September 2021",
  }),
  model("iPhone 13", "iphone", "September 2021", S.b, colors("Midnight", "Starlight", "Blue", "Pink", "Green", "(PRODUCT)RED"), {
    Display: "6.1″ Super Retina XDR",
    Chip: "A15 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide",
    Released: "September 2021",
  }),
  model("iPhone 13 mini", "iphone", "September 2021", S.b, colors("Midnight", "Starlight", "Blue", "Pink", "Green", "(PRODUCT)RED"), {
    Display: "5.4″ Super Retina XDR",
    Chip: "A15 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide",
    Released: "September 2021",
  }),
  model("iPhone 12 Pro Max", "iphone", "November 2020", S.b, colors("Graphite", "Silver", "Gold", "Pacific Blue"), {
    Display: "6.7″ Super Retina XDR",
    Chip: "A14 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide, 12MP Telephoto",
    Released: "November 2020",
  }),
  model("iPhone 12 Pro", "iphone", "October 2020", S.b, colors("Graphite", "Silver", "Gold", "Pacific Blue"), {
    Display: "6.1″ Super Retina XDR",
    Chip: "A14 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide, 12MP Telephoto",
    Released: "October 2020",
  }),
  model("iPhone 12", "iphone", "October 2020", S.a, colors("Black", "White", "Blue", "Green", "Purple", "(PRODUCT)RED"), {
    Display: "6.1″ Super Retina XDR",
    Chip: "A14 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide",
    Released: "October 2020",
  }),
  model("iPhone 11", "iphone", "September 2019", S.a, colors("Black", "White", "Green", "Yellow", "Purple", "(PRODUCT)RED"), {
    Display: "6.1″ Liquid Retina",
    Chip: "A13 Bionic",
    Camera: "12MP Wide, 12MP Ultra Wide",
    Released: "September 2019",
  }),
  model("iPhone SE (3rd generation)", "iphone", "March 2022", S.a, colors("Midnight", "Starlight", "(PRODUCT)RED"), {
    Display: "4.7″ Retina HD",
    Chip: "A15 Bionic",
    Camera: "12MP Wide",
    Released: "March 2022",
  }),

  // ---------- iPad ----------
  model("iPad Pro 13″ (M5)", "ipad", "October 2025", S.e, colors("Space Black", "Silver"), {
    Display: "13″ Ultra Retina XDR (tandem OLED), ProMotion",
    Chip: "Apple M5",
    Released: "October 2025",
  }),
  model("iPad Pro 11″ (M5)", "ipad", "October 2025", S.e, colors("Space Black", "Silver"), {
    Display: "11″ Ultra Retina XDR (tandem OLED), ProMotion",
    Chip: "Apple M5",
    Released: "October 2025",
  }),
  model("iPad Pro 13″ (M4)", "ipad", "May 2024", S.e, colors("Space Black", "Silver"), {
    Display: "13″ Ultra Retina XDR (tandem OLED), ProMotion",
    Chip: "Apple M4",
    Released: "May 2024",
  }),
  model("iPad Pro 11″ (M4)", "ipad", "May 2024", S.e, colors("Space Black", "Silver"), {
    Display: "11″ Ultra Retina XDR (tandem OLED), ProMotion",
    Chip: "Apple M4",
    Released: "May 2024",
  }),
  model("iPad Air 13″ (M3)", "ipad", "March 2025", S.c, colors("Space Gray", "Blue", "Purple", "Starlight"), {
    Display: "13″ Liquid Retina",
    Chip: "Apple M3",
    Released: "March 2025",
  }),
  model("iPad Air 11″ (M3)", "ipad", "March 2025", S.c, colors("Space Gray", "Blue", "Purple", "Starlight"), {
    Display: "11″ Liquid Retina",
    Chip: "Apple M3",
    Released: "March 2025",
  }),
  model("iPad (A16)", "ipad", "March 2025", S.b, colors("Silver", "Blue", "Pink", "Yellow"), {
    Display: "11″ Liquid Retina",
    Chip: "A16",
    Released: "March 2025",
  }),
  model("iPad mini (A17 Pro)", "ipad", "October 2024", S.b, colors("Space Gray", "Blue", "Purple", "Starlight"), {
    Display: "8.3″ Liquid Retina",
    Chip: "A17 Pro",
    Pencil: "Apple Pencil Pro, Apple Pencil (USB-C)",
    Released: "October 2024",
  }),

  // ---------- Mac ----------
  model("MacBook Air 13″ (M4)", "mac", "March 2025", S.e, colors("Sky Blue", "Silver", "Starlight", "Midnight"), {
    Display: "13.6″ Liquid Retina",
    Chip: "Apple M4",
    Released: "March 2025",
  }),
  model("MacBook Air 15″ (M4)", "mac", "March 2025", S.e, colors("Sky Blue", "Silver", "Starlight", "Midnight"), {
    Display: "15.3″ Liquid Retina",
    Chip: "Apple M4",
    Released: "March 2025",
  }),
  model("MacBook Pro 14″ (M5)", "mac", "October 2025", ["512GB", "1TB", "2TB", "4TB"], colors("Space Black", "Silver"), {
    Display: "14.2″ Liquid Retina XDR",
    Chip: "Apple M5",
    Released: "October 2025",
  }),
  model("MacBook Pro 14″ (M4 Pro)", "mac", "November 2024", ["512GB", "1TB", "2TB", "4TB"], colors("Space Black", "Silver"), {
    Display: "14.2″ Liquid Retina XDR",
    Chip: "Apple M4 Pro",
    Released: "November 2024",
  }),
  model("MacBook Pro 16″ (M4 Pro)", "mac", "November 2024", ["512GB", "1TB", "2TB", "4TB"], colors("Space Black", "Silver"), {
    Display: "16.2″ Liquid Retina XDR",
    Chip: "Apple M4 Pro",
    Released: "November 2024",
  }),
  model("MacBook Pro 14″ (M3)", "mac", "November 2023", ["512GB", "1TB", "2TB"], colors("Space Gray", "Silver"), {
    Display: "14.2″ Liquid Retina XDR",
    Chip: "Apple M3",
    Released: "November 2023",
  }),
  model("iMac 24″ (M4)", "mac", "November 2024", S.e, colors("Blue", "Purple", "Pink", "Orange", "Yellow", "Green", "Silver"), {
    Display: "24″ 4.5K Retina",
    Chip: "Apple M4",
    Released: "November 2024",
  }),
  model("Mac mini (M4)", "mac", "November 2024", S.e, colors("Silver"), {
    Chip: "Apple M4",
    Released: "November 2024",
  }),

  // ---------- Apple Watch (case sizes in place of storage) ----------
  model("Apple Watch Ultra 3", "watch", "September 2025", ["49mm"], colors("Natural Titanium", "Black Titanium"), {
    Case: "49mm titanium",
    Chip: "S10",
    Released: "September 2025",
  }),
  model("Apple Watch Series 11", "watch", "September 2025", ["42mm", "46mm"], colors("Jet Black", "Silver", "Rose Gold", "Space Gray"), {
    Case: "42mm or 46mm aluminium",
    Chip: "S10",
    Released: "September 2025",
  }),
  model("Apple Watch SE 3", "watch", "September 2025", ["40mm", "44mm"], colors("Midnight", "Starlight"), {
    Case: "40mm or 44mm aluminium",
    Chip: "S10",
    Released: "September 2025",
  }),
  model("Apple Watch Ultra 2", "watch", "September 2023", ["49mm"], colors("Natural Titanium", "Black Titanium"), {
    Case: "49mm titanium",
    Chip: "S9",
    Released: "September 2023",
  }),
  model("Apple Watch Series 10", "watch", "September 2024", ["42mm", "46mm"], colors("Jet Black", "Silver", "Rose Gold"), {
    Case: "42mm or 46mm aluminium",
    Chip: "S10",
    Released: "September 2024",
  }),

  // ---------- AirPods ----------
  model("AirPods Pro 3", "airpods", "September 2025", [], colors("White"), {
    Chip: "H2",
    Features: "Active Noise Cancellation, heart-rate sensing",
    Charging: "USB-C",
    Released: "September 2025",
  }),
  model("AirPods Pro 2 (USB-C)", "airpods", "September 2023", [], colors("White"), {
    Chip: "H2",
    Features: "Active Noise Cancellation, Adaptive Audio",
    Charging: "USB-C",
    Released: "September 2023",
  }),
  model("AirPods 4 with Active Noise Cancellation", "airpods", "September 2024", [], colors("White"), {
    Chip: "H2",
    Features: "Active Noise Cancellation",
    Charging: "USB-C, wireless",
    Released: "September 2024",
  }),
  model("AirPods 4", "airpods", "September 2024", [], colors("White"), {
    Chip: "H2",
    Charging: "USB-C",
    Released: "September 2024",
  }),
  model("AirPods Max (USB-C)", "airpods", "September 2024", [], colors("Midnight", "Starlight", "Blue", "Purple", "Orange"), {
    Chip: "H1",
    Features: "Active Noise Cancellation",
    Charging: "USB-C",
    Released: "September 2024",
  }),

  // ---------- Accessories ----------
  model("Apple Pencil Pro", "accessories", "May 2024", [], colors("White"), {
    Works: "iPad Pro (M4 and later), iPad Air (M2 and later), iPad mini (A17 Pro)",
  }),
  model("Apple Pencil (USB-C)", "accessories", "November 2023", [], colors("White"), {
    Charging: "USB-C",
  }),
  model("AirTag", "accessories", "April 2021", [], colors("Silver"), {
    Features: "Precision Finding, Find My",
  }),
  model("MagSafe Charger", "accessories", "2024", [], colors("White"), {
    Connector: "USB-C",
  }),
  model("20W USB-C Power Adapter", "accessories", "2020", [], colors("White"), {
    Output: "20W USB-C",
  }),
];

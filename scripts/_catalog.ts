import { slugify } from "../src/lib/slug";

/**
 * Shared by scripts/seed.ts and scripts/generate-images.ts so that every product type and every
 * shop always points at the picture that was drawn for it.
 */
export type IconName =
  | "headphones" | "speaker" | "laptop" | "mouse" | "phone" | "books" | "openbook" | "notebook" | "pen" | "palette"
  | "kettle" | "bed" | "box" | "bat" | "football" | "dumbbell" | "backpack" | "shirt" | "shoe" | "tote";

export type Node = { name: string; icon?: IconName; items?: string[]; price?: [number, number]; img?: string; children?: Node[] };

export const TREE: Node[] = [
  { name: "Electronics", img: "headphones", children: [
    { name: "Audio", children: [
      { name: "Headphones", icon: "headphones", price: [800, 9000], items: ["Wireless Headphones", "Studio Headphones", "Gaming Headset", "Noise Cancelling Earbuds", "Bluetooth Neckband"] },
      { name: "Speakers", icon: "speaker", price: [1200, 12000], items: ["Bluetooth Speaker", "Mini Speaker", "Desktop Speakers", "Soundbar"] } ] },
    { name: "Computers", children: [
      { name: "Laptops", icon: "laptop", price: [35000, 180000], items: ["Core i5 Laptop", "Student Laptop 14 inch", "Ryzen 5 Laptop", "Refurbished ThinkPad"] },
      { name: "Accessories", icon: "mouse", price: [400, 6000], items: ["Wireless Mouse", "Laptop Stand", "USB-C Hub", "Mechanical Keyboard", "Laptop Cooling Pad", "Flash Drive 64GB"] } ] },
    { name: "Phones", icon: "phone", price: [8000, 90000], items: ["Android Smartphone", "Refurbished Smartphone", "Phone Case Bundle", "Power Bank 10000mAh", "Fast Charger"] } ] },
  { name: "Books", img: "books", children: [
    { name: "Engineering", children: [
      { name: "Mechanics", icon: "books", price: [900, 4500], items: ["Engineering Mechanics Textbook", "Statics and Dynamics", "Fluid Mechanics Notes", "Thermodynamics Textbook"] },
      { name: "Computer Science", icon: "books", price: [800, 5000], items: ["Algorithms Textbook", "Operating Systems Concepts", "Programming Books Bundle", "Database Systems Textbook", "Web Development Handbook"] },
      { name: "Electronics Books", icon: "books", price: [700, 3800], items: ["Circuit Analysis Textbook", "Digital Logic Design", "Signals and Systems"] } ] },
    { name: "Science", icon: "books", price: [600, 4200], items: ["Calculus Textbook", "Second-hand Calculus Textbook", "Linear Algebra Textbook", "Physics for Scientists", "Organic Chemistry Guide", "Statistics Workbook"] },
    { name: "Business", icon: "books", price: [500, 3500], items: ["Principles of Marketing", "Financial Accounting Textbook", "Microeconomics Notes", "Business Communication"] },
    { name: "Literature", icon: "openbook", price: [300, 1800], items: ["English Novel Collection", "Urdu Poetry Anthology", "Short Stories Set", "Study Guide: Shakespeare"] } ] },
  { name: "Fashion", img: "backpack", children: [
    { name: "Bags", icon: "backpack", price: [900, 5500], items: ["Student Backpack", "Laptop Backpack", "Tote Bag", "Messenger Bag"] },
    { name: "Clothing", icon: "shirt", price: [600, 6000], items: ["Hoodie", "Society T-Shirt", "Winter Jacket", "Lab Coat", "Formal Shirt"] },
    { name: "Footwear", icon: "shoe", price: [1200, 7500], items: ["Running Shoes", "Sandals", "Sneakers", "Formal Shoes"] } ] },
  { name: "Stationery", img: "notebook", children: [
    { name: "Notebooks", icon: "notebook", price: [150, 1200], items: ["Notebook Set", "Spiral Notebook Pack", "Lab Journal", "Sketchbook A4"] },
    { name: "Writing", icon: "pen", price: [80, 900], items: ["Gel Pen Pack", "Fountain Pen", "Highlighters Set", "Mechanical Pencil Set"] },
    { name: "Art Supplies", icon: "palette", price: [250, 3000], items: ["Watercolour Set", "Drawing Pencils", "Canvas Boards", "Marker Collection"] } ] },
  { name: "Hostel Essentials", img: "notebook", children: [
    { name: "Kitchen", icon: "kettle", price: [300, 6000], items: ["Electric Kettle", "Rice Cooker", "Lunch Box", "Cutlery Set", "Mini Fridge"] },
    { name: "Bedding", icon: "bed", price: [800, 5500], items: ["Single Bed Quilt", "Pillow Set", "Mattress Topper", "Bed Sheet Set"] },
    { name: "Storage", icon: "box", price: [400, 4500], items: ["Folding Wardrobe", "Under-bed Storage Box", "Shoe Rack", "Desk Organiser"] } ] },
  { name: "Sports", img: "backpack", children: [
    { name: "Cricket", icon: "bat", price: [800, 12000], items: ["Cricket Bat", "Tape Ball Pack", "Batting Gloves", "Cricket Kit Bag"] },
    { name: "Football", icon: "football", price: [700, 6500], items: ["Football", "Football Boots", "Goalkeeper Gloves", "Shin Guards"] },
    { name: "Fitness", icon: "dumbbell", price: [500, 9000], items: ["Dumbbell Set", "Yoga Mat", "Skipping Rope", "Resistance Bands", "Badminton Racket Pair"] } ] },
];

/** A few nouns look wrong with their category's icon; draw a better-matching one. */
export const ICON_OVERRIDES: Record<string, IconName> = {
  "tote-bag": "tote",
  "messenger-bag": "tote",
  "football-boots": "shoe",
  "cricket-kit-bag": "backpack",
  "tape-ball-pack": "football",
  "lab-coat": "shirt",
  "power-bank-10000mah": "phone",
  "fast-charger": "phone",
  "phone-case-bundle": "phone",
  "flash-drive-64gb": "mouse",
  "badminton-racket-pair": "bat",
  "shoe-rack": "box",
  "desk-organiser": "box",
  "folding-wardrobe": "box",
};

export type ProductKind = { slug: string; noun: string; icon: IconName; hue: number };

/** Every distinct product noun in the tree, with a stable icon and colour hue. */
export function productKinds(): ProductKind[] {
  const out: ProductKind[] = [];
  let n = 0;
  const walk = (node: Node) => {
    if (node.items && node.icon) {
      for (const noun of node.items) {
        const slug = slugify(noun);
        out.push({ slug, noun, icon: ICON_OVERRIDES[slug] ?? node.icon, hue: (n * 137.508) % 360 });
        n++;
      }
    }
    node.children?.forEach(walk);
  };
  TREE.forEach(walk);
  return out;
}

export const kindBySlug = (): Map<string, ProductKind> => new Map(productKinds().map((k) => [k.slug, k]));

/* ----------------------------------- shops ----------------------------------- */

export const SHOP_THEMES = [
  { key: "tech", icon: "laptop" as IconName, hue: 215, words: ["Tech", "Gadget", "Circuit", "Byte", "Volt"] },
  { key: "books", icon: "books" as IconName, hue: 28, words: ["Book", "Study", "Page", "Scholar", "Library"] },
  { key: "fashion", icon: "shirt" as IconName, hue: 330, words: ["Style", "Urban", "Thread", "Trend", "Wardrobe"] },
  { key: "sports", icon: "football" as IconName, hue: 140, words: ["Sports", "Active", "Fit", "Pitch", "Champion"] },
  { key: "stationery", icon: "pen" as IconName, hue: 265, words: ["Paper", "Ink", "Pen", "Sketch", "Desk"] },
  { key: "hostel", icon: "kettle" as IconName, hue: 175, words: ["Hostel", "Dorm", "Cozy", "Home", "Nest"] },
];
export const shopTheme = (index0: number) => SHOP_THEMES[index0 % SHOP_THEMES.length];

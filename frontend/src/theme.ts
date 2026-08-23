// Modern SaaS/Instagram-inspired palette — vibrant, premium, "English" feel
export const colors = {
  surface: "#F8FAFC",              // slate-50
  onSurface: "#0F172A",            // slate-900
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#0F172A",
  surfaceTertiary: "#F1F5F9",      // slate-100
  onSurfaceTertiary: "#0F172A",
  surfaceInverse: "#0F172A",
  onSurfaceInverse: "#FFFFFF",
  // Indigo primary — modern SaaS brand color
  brand: "#6366F1",                // indigo-500
  brandPrimary: "#6366F1",
  onBrandPrimary: "#FFFFFF",
  brandDark: "#4F46E5",            // indigo-600
  // Pink/Fuchsia secondary — Instagram vibe
  brandSecondary: "#EC4899",       // pink-500
  onBrandSecondary: "#FFFFFF",
  // Amber accent for highlights
  brandTertiary: "#F59E0B",        // amber-500
  onBrandTertiary: "#0F172A",
  // Semantic
  success: "#10B981",              // emerald-500
  onSuccess: "#FFFFFF",
  warning: "#F59E0B",
  error: "#EF4444",
  onError: "#FFFFFF",
  info: "#3B82F6",
  // Borders / dividers
  border: "#E5E7EB",               // gray-200
  borderStrong: "#CBD5E1",         // slate-300
  divider: "#E5E7EB",
  muted: "#64748B",                // slate-500
  mutedDark: "#475569",
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 6, md: 12, lg: 20, xl: 28, pill: 999 };
export const font = { sm: 12, base: 14, lg: 16, xl: 20, xxl: 24, xxxl: 30 };
export const shadow = {
  card: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  strong: {
    shadowColor: "#6366F1",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 8,
  },
};

// Instagram-esque gradient for hero
export const heroGradient = ["#6366F1", "#A855F7", "#EC4899"] as const;
export const heroGradientReverse = ["#EC4899", "#A855F7", "#6366F1"] as const;

export const LANGUAGES = [
  { key: "hindi", label: "हिंदी" },
  { key: "urdu", label: "اردو" },
  { key: "english", label: "English" },
];

// ---------- Business types ----------
export type BusinessType = "fashion" | "jewelry" | "restaurant" | "bookstore" | "general";

export type DetailField = {
  key: string;
  label: string;
  placeholder?: string;
  type: "text" | "select" | "chips";
  options?: string[];
  optional?: boolean;
};

export type BusinessConfig = {
  key: BusinessType;
  label: string;              // English
  labelHindi: string;         // Hinglish
  icon: string;               // Ionicons name
  color: string;              // accent for card
  categories: string[];
  fields: DetailField[];
  showSizes?: boolean;
};

export const BUSINESS_TYPES: BusinessConfig[] = [
  {
    key: "fashion",
    label: "Fashion / Clothing",
    labelHindi: "Kapda / Fashion Store",
    icon: "shirt",
    color: "#EC4899",
    categories: ["Shirt", "Jeans", "T-Shirt", "Kurta", "Saree", "Lehenga", "Kids Wear", "Hoodie", "Suit", "Dupatta", "Blouse"],
    fields: [
      { key: "fabric", label: "Fabric", type: "select", options: ["Cotton", "Denim", "Linen", "Silk", "Polyester", "Khadi", "Rayon", "Wool", "Georgette", "Chiffon"] },
      { key: "color", label: "Colour (optional)", type: "text", placeholder: "e.g. Sky Blue", optional: true },
    ],
    showSizes: true,
  },
  {
    key: "jewelry",
    label: "Jewelry / Ornaments",
    labelHindi: "Jewelry / Zevar",
    icon: "diamond",
    color: "#F59E0B",
    categories: ["Ring", "Necklace", "Earrings", "Bangles", "Bracelet", "Chain", "Pendant", "Anklet", "Nose Pin", "Mangalsutra", "Kada"],
    fields: [
      { key: "metal", label: "Metal", type: "select", options: ["Gold", "Silver", "Platinum", "Diamond", "Rose Gold", "Artificial", "Kundan", "Polki"] },
      { key: "purity", label: "Purity (optional)", type: "select", options: ["18K", "22K", "24K", "925 Silver", "N/A"], optional: true },
      { key: "weight", label: "Weight (grams)", type: "text", placeholder: "e.g. 12", optional: true },
      { key: "occasion", label: "Occasion (optional)", type: "select", options: ["Bridal", "Party Wear", "Daily Wear", "Traditional", "Festive"], optional: true },
    ],
  },
  {
    key: "restaurant",
    label: "Restaurant / Café",
    labelHindi: "Restaurant / Café / Dhaba",
    icon: "restaurant",
    color: "#10B981",
    categories: ["Starter", "Main Course", "Dessert", "Beverage", "Snack", "Combo Meal", "Chef Special", "Breakfast", "South Indian", "Chinese", "Pizza / Fast Food"],
    fields: [
      { key: "dish_name", label: "Dish Name", type: "text", placeholder: "Paneer Butter Masala" },
      { key: "cuisine", label: "Cuisine", type: "select", options: ["Indian", "North Indian", "South Indian", "Chinese", "Italian", "Continental", "Mexican", "Mughlai", "Fast Food", "Bakery"] },
      { key: "veg_type", label: "Veg / Non-Veg", type: "select", options: ["Veg", "Non-Veg", "Egg", "Vegan"] },
      { key: "offer", label: "Offer (optional)", type: "text", placeholder: "20% off today!", optional: true },
    ],
  },
  {
    key: "bookstore",
    label: "Book Store",
    labelHindi: "Book Store / Kitab Ghar",
    icon: "book",
    color: "#6366F1",
    categories: ["Fiction", "Non-Fiction", "Academic", "Children", "Comics", "Religious", "Self-Help", "Textbook", "Novel", "Poetry", "Biography"],
    fields: [
      { key: "book_name", label: "Book Name", type: "text", placeholder: "The Alchemist" },
      { key: "author", label: "Author (optional)", type: "text", placeholder: "Paulo Coelho", optional: true },
      { key: "language", label: "Language", type: "select", options: ["English", "Hindi", "Urdu", "Marathi", "Bengali", "Tamil", "Telugu", "Gujarati", "Punjabi"] },
      { key: "condition", label: "Condition", type: "select", options: ["New", "Used - Like New", "Used - Good", "Used - Fair"], optional: true },
    ],
  },
  {
    key: "general",
    label: "Other / General Store",
    labelHindi: "Doosri Dukaan / General",
    icon: "storefront",
    color: "#6B7280",
    categories: ["Grocery", "Electronics", "Toys", "Stationery", "Cosmetics", "Home Decor", "Kitchenware", "Sports", "Bags", "Footwear", "Other"],
    fields: [
      { key: "product_name", label: "Product Name", type: "text", placeholder: "e.g. Bluetooth Speaker" },
      { key: "description", label: "Short Description (optional)", type: "text", placeholder: "e.g. 12W, wireless, waterproof", optional: true },
    ],
  },
];

export const SIZES = ["S", "M", "L", "XL", "XXL", "3XL", "28", "30", "32", "34", "36", "38", "40", "42", "44", "Free Size"];

export function findBusiness(key?: string): BusinessConfig {
  return BUSINESS_TYPES.find(b => b.key === key) || BUSINESS_TYPES[0];
}

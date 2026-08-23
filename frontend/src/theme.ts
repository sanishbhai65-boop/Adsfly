// Theme tokens from design_guidelines.json
export const colors = {
  surface: "#FAFAF5",
  onSurface: "#1A1A1A",
  surfaceSecondary: "#FFFFFF",
  surfaceTertiary: "#F0EBE1",
  surfaceInverse: "#1A1A1A",
  onSurfaceInverse: "#FFFFFF",
  brand: "#E85D04",
  brandPrimary: "#E85D04",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#9D0208",
  brandTertiary: "#FFBA08",
  onBrandTertiary: "#1A1A1A",
  success: "#2D6A4F",
  onSuccess: "#FFFFFF",
  warning: "#F48C06",
  error: "#D00000",
  border: "#E0DCD3",
  borderStrong: "#CFC8B8",
  divider: "#E0DCD3",
  muted: "#6B6B6B",
};

export const spacing = {
  xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48,
};

export const radius = { sm: 6, md: 12, lg: 20, pill: 999 };

export const font = { sm: 12, base: 14, lg: 16, xl: 20, xxl: 24, xxxl: 30 };

export const shadow = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  strong: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
};

export const CATEGORIES = ["Shirt", "Jeans", "T-Shirt", "Kurta", "Saree", "Lehenga", "Kids Wear", "Hoodie"];
export const FABRICS = ["Cotton", "Denim", "Linen", "Silk", "Polyester", "Khadi", "Rayon", "Wool"];
export const SIZES = ["S", "M", "L", "XL", "XXL", "3XL", "28", "30", "32", "34", "36", "38", "40", "42", "44", "Free Size"];
export const LANGUAGES = [
  { key: "hindi", label: "हिंदी" },
  { key: "urdu", label: "اردو" },
  { key: "english", label: "English" },
];

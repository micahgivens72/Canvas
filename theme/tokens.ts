export const colors = {
  bg: "#F5F3EF",
  surface: "#FFFFFF",
  ink: "#0A0A0A",
  text: "#1A1A1A",
  secondary: "#6B6560",
  muted: "#A09A93",
  faint: "#E5E1DB",
  accent: "#C17832",
  accentLight: "rgba(193,120,50,0.06)",
  blue: "#3670B5",
  green: "#2D8E5C",
  danger: "#B8463E",
  backdrop: "#CCC8C0",
} as const;

export const fonts = {
  serif: "var(--font-newsreader)",
  sans: "var(--font-dm-sans)",
  mono: "var(--font-jetbrains-mono)",
} as const;

export const spacing = {
  xs: "4px",
  sm: "8px",
  md: "16px",
  lg: "24px",
  xl: "32px",
  xxl: "48px",
} as const;

export const radii = {
  sm: "2px",
  md: "4px",
  lg: "10px",
} as const;

export const shadows = {
  panel: "0 16px 60px rgba(10,10,10,0.16), 0 2px 6px rgba(10,10,10,0.04)",
} as const;

export const tokens = { colors, fonts, spacing, radii, shadows } as const;
export default tokens;

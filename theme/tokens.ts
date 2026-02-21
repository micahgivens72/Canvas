export const colors = {
  bg: "#F5F3EF",
  surface: "#FFFFFF",
  text: "#1A1A1A",
  textMuted: "#6B6B6B",
  accent: "#C17832",
  border: "#E5E2DC",

  // Agent-specific colors
  research: "#3670B5",
  facilitator: "#C17832",
  connector: "#2D8E5C",
  error: "#C13232",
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
  sm: "4px",
  md: "8px",
  lg: "12px",
} as const;

export const shadows = {
  card: "0 1px 3px rgba(0, 0, 0, 0.08)",
  cardHover: "0 2px 8px rgba(0, 0, 0, 0.12)",
} as const;

export const tokens = {
  colors,
  fonts,
  spacing,
  radii,
  shadows,
} as const;

export default tokens;

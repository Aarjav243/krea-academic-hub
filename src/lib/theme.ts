import { canvas } from "@instructure/ui";

// Krea blue replaces Canvas's rail colour (prd.md section 6). Everything else stays stock Canvas.
export const KREA_BLUE = "#2B5A9A";

export const kreaTheme = {
  ...canvas,
  "ic-brand-global-nav-bgd": KREA_BLUE,
  "ic-brand-primary": KREA_BLUE,
};

// Dark mode (intent.md section 5). Our InstUI parts are v11_6 and only read the Canvas palette, so the dark look swaps that
// palette: the white surface becomes dark, the dark text becomes light, and the colours get lighter so they stay readable.
const DARK: Record<string, string> = {
  white1010: "#1E2227", white1010op75: "#1E2227BF", grey1111: "#23272C", grey1214: "#2C3137", grey1424: "#3A4148", grey2424: "#4A525A",
  grey3045: "#6B747C", grey4570: "#9AA3AB", grey5782: "#B4BCC3", grey100100: "#D5DADE", grey100100op75: "#0B0D10BF", grey125125: "#E8EBEE",
  blue1212: "#18304F", blue4570: "#6B9BE0", blue5782: "#8DB4EA", green1212: "#13301F", green4570: "#3FAE6D", green5782: "#6ACB91",
  orange1212: "#3A2810", orange3045: "#B8701E", orange4570: "#E08A2E", orange5782: "#F2AC66", red1212: "#3F1D1D", red4570: "#EE6A62",
  red5782: "#F38A84", violet1212: "#2A2140", violet4570: "#9B7FE0", violet5790: "#B9A3EE", sea4570: "#2BA9A0", sea5790: "#5CCBC1",
};
const contrasts = canvas.colors.contrasts as Record<string, string>;
const swap = new Map(Object.entries(contrasts).map(([k, v]) => [v, DARK[k] ?? v]));
const darkContrasts = Object.fromEntries(Object.keys(contrasts).map((k) => [k, DARK[k] ?? contrasts[k]]));
const darkUi = Object.fromEntries(Object.entries(canvas.colors.ui as Record<string, string>).map(([k, v]) => [k, swap.get(v) ?? v]));

export const kreaDark = {
  ...canvas,
  colors: { ...canvas.colors, contrasts: darkContrasts, ui: { ...darkUi, textSurfaceColored: "#FFFFFF", iconSurfaceColored: "#FFFFFF" } },
  "ic-brand-primary": DARK.blue4570,
  "ic-brand-font-color-dark": DARK.grey125125,
  "ic-link-color": DARK.blue5782,
  "ic-brand-button--primary-bgd": KREA_BLUE,
  "ic-brand-button--primary-text": "#FFFFFF",
  "ic-brand-global-nav-bgd": "#16263F",
  "ic-global-nav-link-hover": "#0F1B2E",
  "ic-brand-global-nav-ic-icon-svg-fill": "#FFFFFF",
  "ic-brand-global-nav-ic-icon-svg-fill--active": DARK.blue5782,
  "ic-brand-global-nav-menu-item__text-color": "#FFFFFF",
  "ic-brand-global-nav-menu-item__text-color--active": DARK.blue5782,
} as typeof canvas;

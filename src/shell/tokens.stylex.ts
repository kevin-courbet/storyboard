import * as stylex from "@stylexjs/stylex";
import { darkPalette, lightPalette } from "./palette.stylex";

const DARK = "@media (prefers-color-scheme: dark)";

export const color = stylex.defineVars({
  scheme: { default: lightPalette.scheme, [DARK]: darkPalette.scheme },
  frame: { default: lightPalette.frame, [DARK]: darkPalette.frame },
  frameHover: { default: lightPalette.frameHover, [DARK]: darkPalette.frameHover },
  frameSelected: { default: lightPalette.frameSelected, [DARK]: darkPalette.frameSelected },
  page: { default: lightPalette.page, [DARK]: darkPalette.page },
  subtle: { default: lightPalette.subtle, [DARK]: darkPalette.subtle },
  raised: { default: lightPalette.raised, [DARK]: darkPalette.raised },
  overlay: { default: lightPalette.overlay, [DARK]: darkPalette.overlay },
  inset: { default: lightPalette.inset, [DARK]: darkPalette.inset },
  text: { default: lightPalette.text, [DARK]: darkPalette.text },
  textMuted: { default: lightPalette.textMuted, [DARK]: darkPalette.textMuted },
  textFaint: { default: lightPalette.textFaint, [DARK]: darkPalette.textFaint },
  textInverse: { default: lightPalette.textInverse, [DARK]: darkPalette.textInverse },
  borderSubtle: { default: lightPalette.borderSubtle, [DARK]: darkPalette.borderSubtle },
  border: { default: lightPalette.border, [DARK]: darkPalette.border },
  borderStrong: { default: lightPalette.borderStrong, [DARK]: darkPalette.borderStrong },
  accent: { default: lightPalette.accent, [DARK]: darkPalette.accent },
  accentHover: { default: lightPalette.accentHover, [DARK]: darkPalette.accentHover },
  accentText: { default: lightPalette.accentText, [DARK]: darkPalette.accentText },
  accentMuted: { default: lightPalette.accentMuted, [DARK]: darkPalette.accentMuted },
  accentBorder: { default: lightPalette.accentBorder, [DARK]: darkPalette.accentBorder },
  onAccent: { default: lightPalette.onAccent, [DARK]: darkPalette.onAccent },
  selected: { default: lightPalette.selected, [DARK]: darkPalette.selected },
  focus: { default: lightPalette.focus, [DARK]: darkPalette.focus },
  success: { default: lightPalette.success, [DARK]: darkPalette.success },
  successMuted: { default: lightPalette.successMuted, [DARK]: darkPalette.successMuted },
  successBorder: { default: lightPalette.successBorder, [DARK]: darkPalette.successBorder },
  warning: { default: lightPalette.warning, [DARK]: darkPalette.warning },
  warningMuted: { default: lightPalette.warningMuted, [DARK]: darkPalette.warningMuted },
  warningBorder: { default: lightPalette.warningBorder, [DARK]: darkPalette.warningBorder },
  danger: { default: lightPalette.danger, [DARK]: darkPalette.danger },
  dangerHover: { default: lightPalette.dangerHover, [DARK]: darkPalette.dangerHover },
  dangerMuted: { default: lightPalette.dangerMuted, [DARK]: darkPalette.dangerMuted },
  dangerBorder: { default: lightPalette.dangerBorder, [DARK]: darkPalette.dangerBorder },
  info: { default: lightPalette.info, [DARK]: darkPalette.info },
  infoMuted: { default: lightPalette.infoMuted, [DARK]: darkPalette.infoMuted },
  infoBorder: { default: lightPalette.infoBorder, [DARK]: darkPalette.infoBorder },
  purple: { default: lightPalette.purple, [DARK]: darkPalette.purple },
  purpleMuted: { default: lightPalette.purpleMuted, [DARK]: darkPalette.purpleMuted },
  purpleBorder: { default: lightPalette.purpleBorder, [DARK]: darkPalette.purpleBorder },
  backdrop: { default: lightPalette.backdrop, [DARK]: darkPalette.backdrop },
});

export const shadow = stylex.defineVars({
  sm: { default: lightPalette.shadowSm, [DARK]: darkPalette.shadowSm },
  md: { default: lightPalette.shadowMd, [DARK]: darkPalette.shadowMd },
  lg: { default: lightPalette.shadowLg, [DARK]: darkPalette.shadowLg },
  frame: { default: lightPalette.shadowFrame, [DARK]: darkPalette.shadowFrame },
});

export const font = stylex.defineVars({
  sans: "'Geist Variable', 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif",
  mono: "'Geist Mono Variable', 'Geist Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace",
  xs: "0.75rem",
  sm: "0.8125rem",
  md: "0.875rem",
  prose: "0.96875rem",
  lg: "1.0625rem",
  xl: "1.25rem",
  xxl: "1.625rem",
  xxxl: "2rem",
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
});

export const space = stylex.defineVars({
  xxs: "0.125rem",
  xs: "0.25rem",
  sm: "0.5rem",
  md: "0.75rem",
  lg: "1rem",
  xl: "1.5rem",
  xxl: "2rem",
  xxxl: "3rem",
});

export const radius = stylex.defineVars({
  sm: "0.25rem",
  md: "0.375rem",
  lg: "0.5rem",
  xl: "0.75rem",
  full: "9999px",
});

export const size = stylex.defineVars({
  sidebar: "16.5rem",
  topbar: "3rem",
  controlSm: "1.75rem",
  controlMd: "2rem",
  controlLg: "2.375rem",
  readingMax: "48rem",
});

export const layer = stylex.defineConsts({
  sticky: "20",
  dropdown: "60",
  overlay: "100",
  modal: "120",
  toast: "140",
});

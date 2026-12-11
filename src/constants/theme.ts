/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import "@/global.css";

import { Platform } from "react-native";

const baseColors = {
  bg: "#FFFFFF",
  surface: "#FEFFE0",
  text: "#17454A",
  textMuted: "rgba(23, 69, 74, 0.7)",
  primary: "#B5185F",
  highlight: "#D0E86E",
  accent: "#35C1C2",
  border: "rgba(23, 69, 74, 0.15)",
  scrim: "rgba(23, 69, 74, 0.5)",
  soft: "#F5F8F6",
  textLight: "rgba(254, 255, 224, 0.75)",
  bar: "rgba(254, 255, 224, 0.2)",
} as const;

export const colors = {
  ...baseColors,
  background: baseColors.bg,
  backgroundElement: baseColors.surface,
  backgroundSelected: baseColors.highlight,
  textSecondary: baseColors.textMuted,
} as const;

export type ThemeColor = keyof typeof colors;
export const Colors = {
  light: colors,
  dark: colors,
} as const;

export const palette = {
  pink: {
    0: "#000000",
    10: "#3F001C",
    20: "#650031",
    30: "#8E0047",
    40: "#B5185F", // primary
    50: "#D63778",
    60: "#F85291",
    70: "#FF84AB",
    80: "#FFB1C6",
    90: "#FFD9E1",
    95: "#FFECEF",
    100: "#fffbfb",
  },
  blue: {
    0: "#000000",
    10: "#002020",
    20: "#003737",
    30: "#004F50",
    40: "#006A6A",
    50: "#008586",
    60: "#00A1A2",
    70: "#2FBDBE", // accent
    80: "#55D9DA",
    90: "#76F6F6",
    95: "#ADFFFF",
    100: "#FFFFFF",
  },
  green: {
    0: "#000000",
    10: "#181E00",
    20: "#2B3400",
    30: "#3F4C00",
    40: "#546500",
    50: "#6B7F09",
    60: "#859A28",
    70: "#9FB541",
    80: "#BAD15A",
    90: "#D5EE73", // highlight
    95: "#eeffa9",
    100: "#f9ffe3",
  },
  teal: {
    0: "#000000",
    10: "#001F23",
    20: "#02363B",
    30: "#204D52", // text
    40: "#3A656A",
    50: "#537E83",
    60: "#6D989D",
    70: "#87B3B8",
    80: "#A2CED4",
    90: "#BDEAF0",
    95: "#CBF9FF",
    100: "#f0fdff",
  },
} as const;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: "system-ui",
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: "ui-serif",
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: "ui-rounded",
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "var(--font-display)",
    serif: "var(--font-serif)",
    rounded: "var(--font-rounded)",
    mono: "var(--font-mono)",
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

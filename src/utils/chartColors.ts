/**
 * Chart colors, defined for light and dark mode in styles/globals.scss.
 *
 * Give the same thing the same color on every page: Roth is purple, Traditional
 * accounts are orange, Social Security is blue, and taxable brokerage is pink.
 * The colors were checked for color blindness side by side on both backgrounds.
 */
export const CHART = {
  green: "var(--chart-green)",
  blue: "var(--chart-blue)",
  orange: "var(--chart-orange)",
  purple: "var(--chart-purple)",
  pink: "var(--chart-pink)",
  gold: "var(--chart-gold)",
  gray: "var(--chart-gray)",
  /** Reference lines, and amounts that should stand out from the colors */
  ink: "var(--bs-body-color)",
  /** Thin gaps between stacked bars */
  gap: "var(--panel-bg)",
} as const;

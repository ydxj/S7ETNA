import { colors, radius, spacing } from '@s7etna/design-system';

export const theme = {
  colors: {
    ...colors,
    bg: colors.canvas,
    card: colors.surface,
    text: colors.ink[900],
    muted: colors.ink[500],
    border: colors.ink[100],
    primary: colors.teal[600],
  },
  radius,
  spacing,
  font: { xs: 12, sm: 13, base: 15, md: 17, lg: 20, xl: 24, xxl: 30 },
  /** Minimum touch target for clinical actions (WCAG 2.5.5 / Android 48dp). */
  touch: 48,
};

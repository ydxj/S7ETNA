const { colors, radius } = require('@s7etna/design-system');

/** Tailwind theme generated from the shared S7ETNA design tokens. */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        teal: colors.teal, blue: colors.blue, ink: colors.ink, sand: colors.sand,
        canvas: colors.canvas, surface: colors.surface,
        ok: colors.success, warn: colors.warning, crit: colors.critical,
      },
      borderRadius: { sm: `${radius.sm}px`, DEFAULT: `${radius.md}px`, md: `${radius.md}px`, lg: `${radius.lg}px` },
      fontFamily: {
        sans: ['IBM Plex Sans', 'IBM Plex Sans Arabic', 'system-ui', 'sans-serif'],
        arabic: ['IBM Plex Sans Arabic', 'IBM Plex Sans', 'sans-serif'],
        mono: ['ui-monospace', 'Consolas', 'monospace'],
      },
      boxShadow: { card: '0 1px 2px rgba(20,33,61,.06), 0 1px 1px rgba(20,33,61,.04)', pop: '0 8px 24px rgba(20,33,61,.12)' },
    },
  },
  plugins: [],
};

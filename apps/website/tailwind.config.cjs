const { colors } = require('@s7etna/design-system');
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { teal: colors.teal, blue: colors.blue, ink: colors.ink, sand: colors.sand, canvas: colors.canvas, surface: colors.surface, ok: colors.success, warn: colors.warning, crit: colors.critical },
      fontFamily: { sans: ['IBM Plex Sans', 'IBM Plex Sans Arabic', 'system-ui', 'sans-serif'], serif: ['IBM Plex Serif', 'Georgia', 'serif'], arabic: ['IBM Plex Sans Arabic', 'sans-serif'] },
      maxWidth: { site: '1200px' },
    },
  },
  plugins: [],
};

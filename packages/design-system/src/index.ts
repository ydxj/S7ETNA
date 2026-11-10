/**
 * S7ETNA design tokens — shared by the desktop (Tailwind preset) and mobile (StyleSheet) apps.
 * Palette: deep teal identity, medical blue accents, warm-white canvas, navy ink.
 * Critical colours are reserved for genuinely critical information.
 */
export const colors = {
  teal: {
    50: '#EEF7F6', 100: '#D5ECE9', 200: '#A9D8D2', 300: '#74BDB4', 400: '#3F9C92',
    500: '#1F7F76', 600: '#14675F', 700: '#0F534D', 800: '#0C423E', 900: '#0A3532',
  },
  blue: {
    50: '#EEF4FB', 100: '#D6E4F5', 200: '#AFC9EB', 300: '#7FA7DC', 400: '#4F82C8',
    500: '#2F64AE', 600: '#244F8C', 700: '#1D3F70',
  },
  ink: { 900: '#14213D', 700: '#33405C', 500: '#5E6880', 400: '#808AA0', 300: '#A9B0C0', 200: '#D3D8E2', 100: '#E8EBF1' },
  canvas: '#FAF8F4',
  surface: '#FFFFFF',
  sand: { 50: '#F6F1E8', 100: '#EDE3D1', 300: '#C9B48F' },
  success: { 50: '#EDF7EF', 500: '#2E7D4F', 700: '#1F5C39' },
  warning: { 50: '#FFF6E5', 500: '#B7791F', 700: '#8A5A12' },
  critical: { 50: '#FDEEEE', 500: '#C53030', 700: '#9B2222' },
} as const;

export const radius = { sm: 4, md: 6, lg: 10, pill: 999 } as const;
export const spacing = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

export const typography = {
  latin: 'Inter',
  arabic: 'Noto Sans Arabic',
  mono: 'JetBrains Mono',
  sizes: { xs: 12, sm: 13, base: 15, md: 17, lg: 20, xl: 24, '2xl': 30 },
} as const;

export const verificationTone = {
  PROFESSIONALLY_VERIFIED: { fg: colors.success[700], bg: colors.success[50] },
  IMPORTED: { fg: colors.blue[600], bg: colors.blue[50] },
  PATIENT_REPORTED: { fg: colors.warning[700], bg: colors.warning[50] },
} as const;

export const severityTone = {
  LOW: { fg: colors.ink[700], bg: colors.ink[100] },
  MODERATE: { fg: colors.warning[700], bg: colors.warning[50] },
  HIGH: { fg: colors.critical[700], bg: colors.critical[50] },
  CRITICAL: { fg: '#FFFFFF', bg: colors.critical[500] },
} as const;

/**
 * Logo geometry (SVG path data) so every surface renders the identical mark:
 * an eight-point star (the Moroccan khatam, reduced to its geometry) whose inner
 * square is opened into a medical cross — continuity of care drawn as one unbroken line.
 */
export const logo = {
  viewBox: '0 0 64 64',
  star: 'M32 4 L40.5 15.5 L54.6 9.4 L48.5 23.5 L60 32 L48.5 40.5 L54.6 54.6 L40.5 48.5 L32 60 L23.5 48.5 L9.4 54.6 L15.5 40.5 L4 32 L15.5 23.5 L9.4 9.4 L23.5 15.5 Z',
  cross: 'M27 19 H37 V27 H45 V37 H37 V45 H27 V37 H19 V27 H27 Z',
};

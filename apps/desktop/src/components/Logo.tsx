import { colors, logo } from '@s7etna/design-system';

/** The S7ETNA mark: an eight-point star (khatam geometry) opened into a medical cross. */
export function LogoMark({ size = 32, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox={logo.viewBox} aria-hidden>
      <path d={logo.star} fill={inverted ? '#FFFFFF' : colors.teal[600]} />
      <path d={logo.cross} fill={inverted ? colors.teal[600] : colors.canvas} />
      <circle cx="32" cy="32" r="3.2" fill={inverted ? '#FFFFFF' : colors.teal[600]} />
    </svg>
  );
}

export function Wordmark({ inverted = false, compact = false }: { inverted?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={compact ? 28 : 34} inverted={inverted} />
      <div className="leading-none">
        <div className={`font-semibold tracking-[0.08em] ${compact ? 'text-[15px]' : 'text-[18px]'} ${inverted ? 'text-white' : 'text-ink-900'}`}>S7ETNA</div>
        <div className={`font-arabic ${compact ? 'text-[12px]' : 'text-[13px]'} mt-0.5 ${inverted ? 'text-teal-100' : 'text-teal-700'}`}>صحتنا</div>
      </div>
    </div>
  );
}

import { logo } from '@s7etna/design-system';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Check, ChevronLeft, ChevronRight, ICON } from './icons';
import { ApiRequestError, errorMessage } from './lib/api';
import { useI18n } from './lib/i18n';
import { useOnline } from './lib/realtime';
import { theme } from './theme';

const c = theme.colors;

export function Screen({ children, scroll = true, refreshing, onRefresh, padded = true }: { children: ReactNode; scroll?: boolean; refreshing?: boolean; onRefresh?: () => void; padded?: boolean }) {
  const { dir } = useI18n();
  const body = <View style={[{ direction: dir }, padded && { padding: 16, gap: 14 }]}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg, direction: dir }}>
      <OfflineBanner />
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }} refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary} /> : undefined}>
          {body}
        </ScrollView>
      ) : <View style={{ flex: 1 }}>{body}</View>}
    </SafeAreaView>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  const { t } = useI18n();
  if (online) return null;
  return <View style={{ backgroundColor: c.warning[50], paddingVertical: 8, paddingHorizontal: 16 }}><Txt style={{ color: c.warning[700], fontWeight: '600' }}>{t('common.offline')}</Txt></View>;
}

type Variant = 'h1' | 'h2' | 'h3' | 'body' | 'muted' | 'small' | 'label' | 'mono';
const VAR: Record<Variant, TextStyle> = {
  h1: { fontSize: 24, fontWeight: '700', color: c.text },
  h2: { fontSize: 19, fontWeight: '700', color: c.text },
  h3: { fontSize: 16, fontWeight: '600', color: c.text },
  body: { fontSize: 15, color: c.text, lineHeight: 21 },
  muted: { fontSize: 14, color: c.muted, lineHeight: 20 },
  small: { fontSize: 12, color: c.muted },
  label: { fontSize: 12, fontWeight: '700', color: c.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  mono: { fontSize: 15, fontVariant: ['tabular-nums'], color: c.text, letterSpacing: 0.5 },
};
export function Txt({ v = 'body', style, children, numberOfLines }: { v?: Variant; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[{ textAlign: 'auto', writingDirection: 'auto' }, VAR[v], style]}>{children}</Text>;
}

export function Card({ children, style, title, right }: { children: ReactNode; style?: StyleProp<ViewStyle>; title?: string; right?: ReactNode }) {
  return (
    <View style={[s.card, style]}>
      {(title || right) && <View style={s.cardHead}>{title ? <Txt v="label">{title}</Txt> : <View />}{right}</View>}
      {children}
    </View>
  );
}

type BVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export function Button({ title, onPress, variant = 'primary', disabled, loading, icon, style }: { title: string; onPress?: () => void; variant?: BVariant; disabled?: boolean; loading?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const bg = { primary: c.teal[600], secondary: c.surface, danger: c.critical[500], ghost: 'transparent' }[variant];
  const fg = { primary: '#fff', secondary: c.text, danger: '#fff', ghost: c.teal[700] }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, variant === 'secondary' && { borderWidth: 1, borderColor: c.ink[200] }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{icon}<Text style={{ color: fg, fontSize: 16, fontWeight: '600' }}>{title}</Text></View>}
    </Pressable>
  );
}

type Tone = 'neutral' | 'teal' | 'ok' | 'warn' | 'crit' | 'blue';
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const map = {
    neutral: [c.ink[100], c.ink[700]], teal: [c.teal[50], c.teal[700]], ok: [c.success[50], c.success[700]],
    warn: [c.warning[50], c.warning[700]], crit: [c.critical[50], c.critical[700]], blue: [c.blue[50], c.blue[600]],
  } as const;
  const [bg, fg] = map[tone];
  return <View style={{ backgroundColor: bg, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text></View>;
}

export function VerificationBadge({ v }: { v: string | null | undefined }) {
  const { t } = useI18n();
  if (v === 'PROFESSIONALLY_VERIFIED') return <Badge tone="ok" label={t('common.verified')} />;
  if (v === 'IMPORTED') return <Badge tone="blue" label={t('common.imported')} />;
  return <Badge tone="warn" label={t('common.patientReported')} />;
}

export function Field({ label, error, hint, ...p }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const { rtl } = useI18n();
  return (
    <View style={{ gap: 6 }}>
      <Txt v="small" style={{ fontWeight: '600', color: c.ink[700] }}>{label}</Txt>
      <TextInput placeholderTextColor={c.ink[400]} {...p} style={[s.input, { textAlign: rtl ? 'right' : 'left' }, error && { borderColor: c.critical[500] }, p.multiline && { minHeight: 90, textAlignVertical: 'top', paddingTop: 10 }, p.style]} />
      {error ? <Txt v="small" style={{ color: c.critical[700] }}>{error}</Txt> : hint ? <Txt v="small">{hint}</Txt> : null}
    </View>
  );
}

export function Segmented<T extends string>({ value, onChange, items }: { value: T; onChange(v: NoInfer<T>): void; items: { value: NoInfer<T>; label: string }[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {items.map((i) => (
        <Pressable key={i.value} onPress={() => onChange(i.value)} style={[s.seg, value === i.value && { backgroundColor: c.teal[600], borderColor: c.teal[600] }]}>
          <Text style={{ color: value === i.value ? '#fff' : c.ink[700], fontWeight: '600', fontSize: 14 }}>{i.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function Checkbox({ checked, onChange, label, hint }: { checked: boolean; onChange(v: boolean): void; label: string; hint?: string }) {
  return (
    <Pressable onPress={() => onChange(!checked)} accessibilityRole="checkbox" accessibilityState={{ checked }} style={[s.check, checked && { borderColor: c.teal[400], backgroundColor: c.teal[50] }]}>
      <View style={[s.box, checked && { backgroundColor: c.teal[600], borderColor: c.teal[600] }]}>{checked && <Check size={16} color="#fff" strokeWidth={3} />}</View>
      <View style={{ flex: 1 }}><Txt v="h3" style={{ fontSize: 15 }}>{label}</Txt>{hint && <Txt v="small">{hint}</Txt>}</View>
    </Pressable>
  );
}

export function Loading() {
  return <View style={{ padding: 32, alignItems: 'center' }}><ActivityIndicator color={c.primary} /></View>;
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return <View style={{ paddingVertical: 24, alignItems: 'center', gap: 4 }}><Txt v="h3" style={{ color: c.ink[700], textAlign: 'center' }}>{title}</Txt>{hint && <Txt v="muted" style={{ textAlign: 'center' }}>{hint}</Txt>}</View>;
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  const forbidden = error instanceof ApiRequestError && error.status === 403;
  return (
    <View style={[s.card, { borderColor: forbidden ? c.ink[200] : c.critical[50], backgroundColor: forbidden ? c.ink[100] : c.critical[50], gap: 8 }]}>
      <Txt v="h3" style={{ color: forbidden ? c.ink[700] : c.critical[700] }}>{forbidden ? t('common.permissionDenied') : t('common.error')}</Txt>
      {!forbidden && <Txt v="muted">{errorMessage(error)}</Txt>}
      {onRetry && !forbidden && <Button variant="secondary" title={t('common.retry')} onPress={onRetry} />}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

export function Logo({ size = 40, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox={logo.viewBox}>
      <Path d={logo.star} fill={inverted ? '#fff' : c.teal[600]} />
      <Path d={logo.cross} fill={inverted ? c.teal[600] : c.canvas} />
      <Circle cx={32} cy={32} r={3.2} fill={inverted ? '#fff' : c.teal[600]} />
    </Svg>
  );
}

/** Screen title row with optional back button and trailing action. */
export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: () => void; right?: ReactNode }) {
  const { rtl, t } = useI18n();
  return (
    <View style={{ gap: 2 }}>
      {back && (
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, alignSelf: 'flex-start' }}>
          <ChevronLeft size={18} color={c.teal[700]} style={rtl ? { transform: [{ scaleX: -1 }] } : undefined} />
          <Txt v="small" style={{ color: c.teal[700], fontWeight: '600', fontSize: 14 }}>{t('common.back')}</Txt>
        </Pressable>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>{subtitle && <Txt v="muted">{subtitle}</Txt>}<Txt v="h1">{title}</Txt></View>
        {right}
      </View>
    </View>
  );
}

/** Tappable list row with leading icon; used for menus, lists of patients, documents… */
export function ListRow({ icon, title, subtitle, right, onPress, tone = 'teal', last }: { icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; right?: ReactNode; onPress?: () => void; tone?: 'teal' | 'warn' | 'crit' | 'ink'; last?: boolean }) {
  const { rtl } = useI18n();
  const bg = { teal: c.teal[50], warn: c.warning[50], crit: c.critical[50], ink: c.ink[100] }[tone];
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: theme.touch, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border }}>
      {icon && <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>}
      <View style={{ flex: 1, gap: 2 }}>{typeof title === 'string' ? <Txt v="h3" style={{ fontSize: 15 }} numberOfLines={2}>{title}</Txt> : title}{typeof subtitle === 'string' ? <Txt v="small" numberOfLines={2}>{subtitle}</Txt> : subtitle}</View>
      {right}
      {onPress && !right && <ChevronRight size={18} color={c.ink[300]} style={rtl ? { transform: [{ scaleX: -1 }] } : undefined} />}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{body}</Pressable> : body;
}

/** Square quick-action tile. */
export function Tile({ icon, label, onPress, badge }: { icon: ReactNode; label: string; onPress(): void; badge?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.tile, pressed && { opacity: 0.8 }]}>
      <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: c.teal[50], alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <Txt v="small" style={{ color: c.ink[900], fontWeight: '600', fontSize: 13 }} numberOfLines={2}>{label}</Txt>
      {!!badge && <View style={s.dot}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{badge > 99 ? '99+' : badge}</Text></View>}
    </Pressable>
  );
}

/** Small numeric indicator. */
export function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'crit' | 'warn' | 'teal' }) {
  const color = tone === 'crit' ? c.critical[700] : tone === 'warn' ? c.warning[700] : tone === 'teal' ? c.teal[700] : c.text;
  return (
    <View style={[s.card, { flex: 1, padding: 12, gap: 2 }]}>
      <Txt v="small" numberOfLines={1}>{label}</Txt>
      <Txt style={{ fontSize: 22, fontWeight: '700', color, fontVariant: ['tabular-nums'] }}>{value}</Txt>
    </View>
  );
}

/** Icon button with optional unread counter (e.g. notifications bell). */
export function IconButton({ icon, onPress, label, count }: { icon: ReactNode; onPress(): void; label: string; count?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: c.ink[200], backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
      {icon}
      {!!count && <View style={[s.dot, { top: -2, right: -2 }]}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{count > 99 ? '99+' : count}</Text></View>}
    </Pressable>
  );
}

export const iconColor = c.teal[700];
export { ICON };

export const s = StyleSheet.create({
  card: { backgroundColor: c.surface, borderRadius: 10, borderWidth: 1, borderColor: c.border, padding: 16, gap: 10 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  btn: { minHeight: theme.touch, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: theme.touch, borderWidth: 1, borderColor: c.ink[200], borderRadius: 8, paddingHorizontal: 12, fontSize: 16, color: c.text, backgroundColor: c.surface },
  seg: { paddingHorizontal: 14, height: 38, borderRadius: 19, borderWidth: 1, borderColor: c.ink[200], justifyContent: 'center', backgroundColor: c.surface },
  check: { flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: c.ink[200], borderRadius: 8, padding: 12, minHeight: theme.touch },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: c.surface, borderRadius: 10, borderWidth: 1, borderColor: c.border, padding: 14, gap: 10, minHeight: 96 },
  dot: { position: 'absolute', top: 8, right: 8, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.critical[500], alignItems: 'center', justifyContent: 'center' },
  box: { width: 24, height: 24, borderRadius: 5, borderWidth: 2, borderColor: c.ink[300], alignItems: 'center', justifyContent: 'center' },
});

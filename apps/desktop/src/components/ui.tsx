import { AlertTriangle, CheckCircle2, Loader2, Lock, ShieldCheck, UserRound, X } from 'lucide-react';
import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { create } from 'zustand';
import { ApiRequestError, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ───────── Button ───────── */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-teal-600 text-white hover:bg-teal-700 active:bg-teal-800 disabled:bg-teal-300',
  secondary: 'bg-surface text-ink-900 border border-ink-200 hover:border-ink-300 hover:bg-ink-100/40 disabled:text-ink-400',
  ghost: 'text-teal-700 hover:bg-teal-50 disabled:text-ink-300',
  danger: 'bg-crit-500 text-white hover:bg-crit-700 disabled:opacity-50',
  quiet: 'text-ink-500 hover:text-ink-900 hover:bg-ink-100/60',
};
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }>(
  ({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' ? 'h-8 px-3 text-[13px]' : size === 'lg' ? 'h-11 px-5 text-[15px]' : 'h-9 px-4 text-sm',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';

/* ───────── Surfaces ───────── */
export function Card({ className, children, title, action, padded = true }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode; padded?: boolean }) {
  return (
    <section className={cx('bg-surface rounded-lg border border-ink-100 shadow-card', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-ink-100">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-500">{title}</h3>
          {action}
        </header>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[22px] font-semibold">{title}</h1>
        {subtitle && <p className="text-ink-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone = 'default', icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'teal' | 'warn' | 'crit'; icon?: ReactNode }) {
  const tones = { default: 'text-ink-900', teal: 'text-teal-700', warn: 'text-warn-700', crit: 'text-crit-700' };
  return (
    <div className="bg-surface rounded-lg border border-ink-100 shadow-card px-5 py-4">
      <div className="flex items-center justify-between text-ink-500 text-[13px]">
        <span>{label}</span>
        {icon}
      </div>
      <div className={cx('mt-2 text-[28px] font-semibold num leading-none', tones[tone])}>{value}</div>
      {hint && <div className="mt-2 text-xs text-ink-500">{hint}</div>}
    </div>
  );
}

/* ───────── Badges ───────── */
type Tone = 'neutral' | 'teal' | 'blue' | 'ok' | 'warn' | 'crit' | 'critSolid';
const TONES: Record<Tone, string> = {
  neutral: 'bg-ink-100 text-ink-700',
  teal: 'bg-teal-50 text-teal-700',
  blue: 'bg-blue-50 text-blue-600',
  ok: 'bg-ok-50 text-ok-700',
  warn: 'bg-warn-50 text-warn-700',
  crit: 'bg-crit-50 text-crit-700',
  critSolid: 'bg-crit-500 text-white',
};
export function Badge({ tone = 'neutral', children, className, icon }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode }) {
  return <span className={cx('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] font-medium leading-4', TONES[tone], className)}>{icon}{children}</span>;
}

export function VerificationBadge({ v }: { v: string | null | undefined }) {
  const { t } = useI18n();
  if (v === 'PROFESSIONALLY_VERIFIED') return <Badge tone="ok" icon={<ShieldCheck className="h-3 w-3" />}>{t('common.verified')}</Badge>;
  if (v === 'IMPORTED') return <Badge tone="blue">{t('common.imported')}</Badge>;
  return <Badge tone="warn" icon={<UserRound className="h-3 w-3" />}>{t('common.patientReported')}</Badge>;
}

export function SeverityBadge({ s }: { s: string }) {
  const tone: Tone = s === 'CRITICAL' ? 'critSolid' : s === 'HIGH' ? 'crit' : s === 'MODERATE' ? 'warn' : 'neutral';
  return <Badge tone={tone}>{s}</Badge>;
}

/* ───────── Form controls ───────── */
const control = 'w-full rounded-md border border-ink-200 bg-surface px-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100 disabled:bg-ink-100/50';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cx(control, 'h-9', className)} {...p} />);
Input.displayName = 'Input';
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cx(control, 'py-2 min-h-[80px]', className)} {...p} />);
Textarea.displayName = 'Textarea';
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cx(control, 'h-9 pe-8', className)} {...p}>{children}</select>
));
Select.displayName = 'Select';

export function Field({ label, children, hint, error, required, className }: { label: ReactNode; children: ReactNode; hint?: ReactNode; error?: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="block text-[13px] font-medium text-ink-700 mb-1">{label}{required && <span className="text-crit-500"> *</span>}</span>
      {children}
      {error ? <span className="block text-xs text-crit-700 mt-1">{error}</span> : hint ? <span className="block text-xs text-ink-500 mt-1">{hint}</span> : null}
    </label>
  );
}

export function Checkbox({ checked, onChange, label, description }: { checked: boolean; onChange(v: boolean): void; label: ReactNode; description?: ReactNode }) {
  return (
    <label className={cx('flex items-start gap-3 rounded-md border px-3 py-2.5 cursor-pointer transition-colors', checked ? 'border-teal-400 bg-teal-50/60' : 'border-ink-200 hover:border-ink-300')}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-teal-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs text-ink-500 mt-0.5">{description}</span>}
      </span>
    </label>
  );
}

/* ───────── Tabs ───────── */
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange(v: NoInfer<T>): void; items: { value: NoInfer<T>; label: ReactNode; count?: number }[] }) {
  return (
    <div className="flex gap-1 border-b border-ink-100 overflow-x-auto scroll-none" role="tablist">
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cx('px-3 py-2.5 text-sm whitespace-nowrap border-b-2 -mb-px transition-colors', value === it.value ? 'border-teal-600 text-teal-700 font-medium' : 'border-transparent text-ink-500 hover:text-ink-900')}
        >
          {it.label}
          {typeof it.count === 'number' && <span className="ms-1.5 text-xs text-ink-400 num">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ───────── Dialog ───────── */
export function Dialog({ open, onClose, title, children, footer, width = 'max-w-lg', tone }: { open: boolean; onClose(): void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: string; tone?: 'crit' }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink-900/30 p-6 overflow-y-auto" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal className={cx('w-full mt-12 bg-surface rounded-lg shadow-pop border', tone === 'crit' ? 'border-crit-500/40' : 'border-ink-100', width)}>
        <header className={cx('flex items-center justify-between px-5 py-4 border-b', tone === 'crit' ? 'border-crit-50 bg-crit-50/50' : 'border-ink-100')}>
          <h2 className="text-[16px] font-semibold">{title}</h2>
          <button onClick={onClose} className="text-ink-400 hover:text-ink-900" aria-label="close"><X className="h-5 w-5" /></button>
        </header>
        <div className="px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 px-5 py-3 border-t border-ink-100 bg-canvas/50 rounded-b-lg">{footer}</footer>}
      </div>
    </div>
  );
}

/* ───────── States ───────── */
export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-ink-500 text-sm">
      <Loader2 className="h-4 w-4 animate-spin" /> {label ?? t('common.loading')}
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-10 px-6">
      {icon && <div className="mb-3 text-ink-300">{icon}</div>}
      <p className="font-medium text-ink-700">{title}</p>
      {hint && <p className="text-sm text-ink-500 mt-1 max-w-sm">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  const forbidden = error instanceof ApiRequestError && error.status === 403;
  return (
    <div className={cx('flex items-start gap-3 rounded-md border px-4 py-3 text-sm', forbidden ? 'border-ink-200 bg-ink-100/40 text-ink-700' : 'border-crit-50 bg-crit-50/60 text-crit-700')}>
      {forbidden ? <Lock className="h-4 w-4 mt-0.5 shrink-0" /> : <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />}
      <div className="flex-1">
        <p className="font-medium">{forbidden ? t('common.permissionDenied') : t('common.error')}</p>
        {!forbidden && <p className="mt-0.5 opacity-90">{errorMessage(error)}</p>}
        {error instanceof ApiRequestError && error.body?.correlationId && <p className="mt-1 text-xs opacity-60 num">ref {error.body.correlationId.slice(0, 8)}</p>}
      </div>
      {onRetry && !forbidden && <Button size="sm" variant="secondary" onClick={onRetry}>{t('common.retry')}</Button>}
    </div>
  );
}

/* ───────── Toasts ───────── */
interface Toast { id: number; tone: 'ok' | 'crit' | 'info'; text: string }
export const useToasts = create<{ items: Toast[]; push(tone: Toast['tone'], text: string): void; dismiss(id: number): void }>((set) => ({
  items: [],
  push: (tone, text) => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items, { id, tone, text }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((x) => x.id !== id) })), tone === 'crit' ? 8000 : 4000);
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
}));
export const toast = {
  ok: (t: string) => useToasts.getState().push('ok', t),
  error: (e: unknown) => useToasts.getState().push('crit', errorMessage(e)),
  info: (t: string) => useToasts.getState().push('info', t),
};
export function Toaster() {
  const { items, dismiss } = useToasts();
  return (
    <div className="fixed bottom-5 end-5 z-[60] flex flex-col gap-2 w-[360px]" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={cx('flex items-start gap-2 rounded-md border px-4 py-3 shadow-pop text-sm bg-surface', t.tone === 'crit' ? 'border-crit-500/40 text-crit-700' : t.tone === 'ok' ? 'border-ok-500/30 text-ok-700' : 'border-ink-200 text-ink-700')}>
          {t.tone === 'crit' ? <AlertTriangle className="h-4 w-4 mt-0.5" /> : <CheckCircle2 className="h-4 w-4 mt-0.5" />}
          <span className="flex-1">{t.text}</span>
          <button onClick={() => dismiss(t.id)} className="opacity-50 hover:opacity-100"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}

export function KeyValue({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-ink-500">{k}</dt>
          <dd className="text-ink-900">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

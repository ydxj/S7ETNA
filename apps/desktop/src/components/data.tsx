import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useI18n } from '@/lib/i18n';
import { Button, cx, Dialog } from './ui';

/* ───────── Data table ───────── */

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  width?: string;
  align?: 'start' | 'end' | 'center';
  sortable?: boolean;
  className?: string;
}

/** Dense clinical table: sticky header, zebra-free hairline rows, keyboard-accessible row action. */
export function DataTable<T>({ columns, rows, rowKey, onRowClick, sort, onSort, loading, empty, dense, rowClassName }: {
  columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void; sort?: { key: string; dir: 'asc' | 'desc' };
  onSort?: (key: string) => void; loading?: boolean; empty?: ReactNode; dense?: boolean; rowClassName?: (r: T) => string | undefined;
}) {
  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="w-full text-[13.5px] border-separate border-spacing-0">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} style={{ width: c.width }} className={cx('sticky top-0 z-[1] bg-ink-100/40 backdrop-blur text-[11.5px] font-semibold uppercase tracking-[0.04em] text-ink-500 px-3 first:ps-5 last:pe-5 py-2.5 border-b border-ink-200 whitespace-nowrap', c.align === 'end' ? 'text-end' : c.align === 'center' ? 'text-center' : 'text-start')}>
                {c.sortable && onSort ? (
                  <button className="inline-flex items-center gap-1 hover:text-ink-900" onClick={() => onSort(c.key)}>
                    {c.header}
                    {sort?.key === c.key ? (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : null}
                  </button>
                ) : c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <tr key={i}>{columns.map((c) => <td key={c.key} className="px-3 first:ps-5 last:pe-5 py-3 border-b border-ink-100"><Skeleton className="h-3.5 w-[70%]" /></td>)}</tr>
              ))
            : rows.map((r) => (
                <tr
                  key={rowKey(r)}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(r) : undefined}
                  className={cx(onRowClick && 'cursor-pointer hover:bg-teal-50/40 focus:bg-teal-50/60 outline-none', rowClassName?.(r))}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={cx('px-3 first:ps-5 last:pe-5 border-b border-ink-100 align-middle', dense ? 'py-2' : 'py-3', c.align === 'end' ? 'text-end' : c.align === 'center' ? 'text-center' : '', c.className)}>{c.cell(r)}</td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
      {!loading && !rows.length && <div className="py-12">{empty}</div>}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage(p: number): void }) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between px-5 py-3 border-t border-ink-100 text-[13px] text-ink-500">
      <span className="num">{t('table.range', { from, to, total })}</span>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="quiet" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('common.back')}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Button>
        <span className="num px-2 text-ink-700">{page} / {pages}</span>
        <Button size="sm" variant="quiet" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('common.next')}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Button>
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, autoFocus, className }: { value: string; onChange(v: string): void; placeholder?: string; autoFocus?: boolean; className?: string }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
      <input autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="h-9 w-full rounded-md border border-ink-200 bg-surface ps-9 pe-8 text-sm placeholder:text-ink-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100" />
      {value && <button onClick={() => onChange('')} className="absolute end-2 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700" aria-label="clear"><X className="h-4 w-4" /></button>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, items, size = 'md' }: { value: T; onChange(v: NoInfer<T>): void; items: { value: NoInfer<T>; label: ReactNode; count?: number }[]; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-md border border-ink-200 bg-ink-100/40 p-0.5" role="radiogroup">
      {items.map((i) => (
        <button key={i.value} role="radio" aria-checked={value === i.value} onClick={() => onChange(i.value)}
          className={cx('rounded-[5px] font-medium transition-colors whitespace-nowrap', size === 'sm' ? 'px-2.5 h-7 text-[12.5px]' : 'px-3 h-8 text-[13px]', value === i.value ? 'bg-surface text-ink-900 shadow-card' : 'text-ink-500 hover:text-ink-900')}>
          {i.label}{typeof i.count === 'number' && <span className="ms-1.5 num text-ink-400">{i.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded bg-ink-100', className)} />;
}

export function Avatar({ initials, tone = 'teal', size = 36 }: { initials: string; tone?: 'teal' | 'blue' | 'ink' | 'sand'; size?: number }) {
  const tones = { teal: 'bg-teal-600 text-white', blue: 'bg-blue-500 text-white', ink: 'bg-ink-700 text-white', sand: 'bg-sand-100 text-ink-900' };
  return <span style={{ width: size, height: size, fontSize: size * 0.36 }} className={cx('inline-grid place-items-center rounded-md font-semibold shrink-0', tones[tone])}>{initials}</span>;
}

/** Horizontal fill meter (occupancy, compliance). */
export function Meter({ value, max, tone = 'teal', label }: { value: number; max: number; tone?: 'teal' | 'warn' | 'crit' | 'ok'; label?: ReactNode }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const tones = { teal: 'bg-teal-500', warn: 'bg-warn-500', crit: 'bg-crit-500', ok: 'bg-ok-500' };
  const auto = tone === 'teal' && pct >= 90 ? 'crit' : tone === 'teal' && pct >= 75 ? 'warn' : tone;
  return (
    <div className="min-w-[90px]">
      {label && <div className="flex justify-between text-[12px] text-ink-500 mb-1"><span>{label}</span><span className="num">{pct}%</span></div>}
      <div className="h-1.5 rounded-full bg-ink-100 overflow-hidden"><div className={cx('h-full rounded-full', tones[auto])} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

/** A compact strip of key figures — one row, no repeated cards. */
export function KpiStrip({ items }: { items: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'teal' | 'warn' | 'crit'; icon?: ReactNode }[] }) {
  const tones = { default: 'text-ink-900', teal: 'text-teal-700', warn: 'text-warn-700', crit: 'text-crit-700' };
  return (
    <div className="grid rounded-lg border border-ink-100 bg-surface shadow-card divide-x divide-ink-100 rtl:divide-x-reverse" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((k, i) => (
        <div key={i} className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-500">{k.icon}{k.label}</div>
          <div className={cx('mt-1.5 text-[26px] leading-none font-semibold num tracking-tight', tones[k.tone ?? 'default'])}>{k.value}</div>
          {k.hint && <div className="mt-1.5 text-[12px] text-ink-500">{k.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export function SectionTitle({ children, action, sub }: { children: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-3">
      <div>
        <h2 className="text-[15px] font-semibold text-ink-900">{children}</h2>
        {sub && <p className="text-[12.5px] text-ink-500 mt-0.5">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatusDot({ tone }: { tone: 'ok' | 'warn' | 'crit' | 'teal' | 'ink' }) {
  const c = { ok: 'bg-ok-500', warn: 'bg-warn-500', crit: 'bg-crit-500', teal: 'bg-teal-500', ink: 'bg-ink-300' }[tone];
  return <span className={cx('inline-block h-2 w-2 rounded-full shrink-0', c)} />;
}

/** Explicit confirmation for sensitive or irreversible actions. */
export function useConfirm() {
  const { t } = useI18n();
  const [state, setState] = useState<{ title: ReactNode; body: ReactNode; danger?: boolean; confirmLabel?: string; resolve(v: boolean): void } | null>(null);
  const confirm = (o: { title: ReactNode; body: ReactNode; danger?: boolean; confirmLabel?: string }) => new Promise<boolean>((resolve) => setState({ ...o, resolve }));
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const element = state ? (
    <Dialog open onClose={() => close(false)} title={state.title} tone={state.danger ? 'crit' : undefined}
      footer={<><Button variant="quiet" onClick={() => close(false)}>{t('common.cancel')}</Button><Button variant={state.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>{state.confirmLabel ?? t('common.confirm')}</Button></>}>
      <div className="text-sm text-ink-700">{state.body}</div>
    </Dialog>
  ) : null;
  return { confirm, element };
}

export function downloadCsv(filename: string, header: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => (v === null ? '' : /[",;\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const csv = '﻿' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

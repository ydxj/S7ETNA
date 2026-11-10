import { colors } from '@s7etna/design-system';
import { useMemo, useState } from 'react';

/**
 * Small, dependency-free SVG charts drawn from real API data. Each chart has a visible
 * accessible summary (aria-label) and tabular-number tooltips.
 */

interface Point { label: string; value: number }

const W = 640;

export function AreaChart({ data, height = 180, color = colors.teal[500], format = (v: number) => String(v), ariaLabel }: { data: Point[]; height?: number; color?: string; format?: (v: number) => string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 34, r: 8, t: 12, b: 24 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = Math.ceil(max / 4) * 4 || 4;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, data.length - 1);
  const y = (v: number) => pad.t + (1 - v / nice) * (height - pad.t - pad.b);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const ticks = [0, nice / 4, nice / 2, (3 * nice) / 4, nice];
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full h-auto" role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={colors.ink[100]} />
          <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill={colors.ink[400]} className="num">{format(t)}</text>
        </g>
      ))}
      <path d={area} fill={color} opacity={0.12} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
      {data.map((d, i) => (i % Math.ceil(data.length / 6) === 0 || i === data.length - 1) && (
        <text key={i} x={x(i)} y={height - 6} textAnchor="middle" fontSize="10" fill={colors.ink[400]}>{d.label}</text>
      ))}
      {data.map((d, i) => (
        <rect key={i} x={x(i) - (W / data.length) / 2} y={pad.t} width={W / data.length} height={height - pad.t - pad.b} fill="transparent" onMouseEnter={() => setHover(i)} />
      ))}
      {hover !== null && (
        <g pointerEvents="none">
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} stroke={colors.ink[300]} strokeDasharray="3 3" />
          <circle cx={x(hover)} cy={y(data[hover].value)} r={4} fill="#fff" stroke={color} strokeWidth={2} />
          <g transform={`translate(${Math.min(x(hover) + 8, W - 120)},${pad.t})`}>
            <rect width="112" height="34" rx="4" fill={colors.ink[900]} />
            <text x="8" y="14" fontSize="10" fill={colors.ink[300]}>{data[hover].label}</text>
            <text x="8" y="27" fontSize="12" fill="#fff" fontWeight="600">{format(data[hover].value)}</text>
          </g>
        </g>
      )}
    </svg>
  );
}

export function GroupedBars({ data, series, height = 180, ariaLabel }: { data: { label: string; values: number[] }[]; series: { name: string; color: string }[]; height?: number; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 28, r: 8, t: 10, b: 24 };
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  const nice = Math.ceil(max / 2) * 2;
  const band = (W - pad.l - pad.r) / data.length;
  const bw = Math.min(14, (band - 8) / series.length);
  const y = (v: number) => pad.t + (1 - v / nice) * (height - pad.t - pad.b);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full h-auto" role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
      {[0, nice / 2, nice].map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={colors.ink[100]} />
          <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill={colors.ink[400]}>{t}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const x0 = pad.l + i * band + (band - bw * series.length) / 2;
        return (
          <g key={i} onMouseEnter={() => setHover(i)} opacity={hover === null || hover === i ? 1 : 0.45}>
            <rect x={pad.l + i * band} y={pad.t} width={band} height={height - pad.t - pad.b} fill="transparent" />
            {d.values.map((v, s) => <rect key={s} x={x0 + s * bw} y={y(v)} width={bw - 2} height={Math.max(0, y(0) - y(v))} rx="2" fill={series[s].color} />)}
            {(i % 2 === 0 || data.length < 8) && <text x={pad.l + i * band + band / 2} y={height - 6} textAnchor="middle" fontSize="10" fill={colors.ink[400]}>{d.label}</text>}
          </g>
        );
      })}
      {hover !== null && (
        <g transform={`translate(${Math.min(pad.l + hover * band + band, W - 130)},${pad.t})`} pointerEvents="none">
          <rect width="122" height={18 + series.length * 14} rx="4" fill={colors.ink[900]} />
          <text x="8" y="13" fontSize="10" fill={colors.ink[300]}>{data[hover].label}</text>
          {series.map((s, k) => (
            <g key={s.name} transform={`translate(8,${26 + k * 14})`}>
              <rect width="8" height="8" y="-7" rx="2" fill={s.color} />
              <text x="13" fontSize="11" fill="#fff">{s.name} : {data[hover].values[k]}</text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

/** Single stacked bar with legend (e.g. medication administration outcomes). */
export function StackedBar({ parts, ariaLabel }: { parts: { label: string; value: number; color: string }[]; ariaLabel: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div role="img" aria-label={ariaLabel}>
      <div className="flex h-3 rounded-full overflow-hidden bg-ink-100">
        {parts.filter((p) => p.value).map((p) => <div key={p.label} title={`${p.label} : ${p.value}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[12.5px]">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-ink-700"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />{p.label}</span>
            <span className="num text-ink-900 font-medium">{p.value} <span className="text-ink-400">({Math.round((p.value / total) * 100)}%)</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Sparkline({ values, color = colors.teal[500], width = 88, height = 24, highlight }: { values: number[]; color?: string; width?: number; height?: number; highlight?: [number, number] }) {
  const d = useMemo(() => {
    if (values.length < 2) return '';
    const min = Math.min(...values, highlight?.[0] ?? Infinity);
    const max = Math.max(...values, highlight?.[1] ?? -Infinity);
    const span = max - min || 1;
    return values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * (width - 4) + 2).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`).join(' ');
  }, [values, width, height, highlight]);
  if (!d) return <span className="text-ink-300 text-xs">—</span>;
  return <svg width={width} height={height} aria-hidden><path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

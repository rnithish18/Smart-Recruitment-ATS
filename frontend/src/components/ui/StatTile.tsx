import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StatTrendData } from '@ats/shared';
import { CountUpNumber } from './CompletionRing';

export type StatTileTone = 'blue' | 'green' | 'violet' | 'amber';

const tileStyles: Record<
  StatTileTone,
  { card: string; chip: string; stroke: string }
> = {
  blue: {
    card: 'bg-[var(--tile-blue-bg)] border-[var(--tile-blue-border)]',
    chip: 'bg-[var(--tile-blue-chip)] text-[var(--tile-blue-fg)]',
    stroke: '#2457D6',
  },
  green: {
    card: 'bg-[var(--tile-green-bg)] border-[var(--tile-green-border)]',
    chip: 'bg-[var(--tile-green-chip)] text-[var(--tile-green-fg)]',
    stroke: '#1F7A4D',
  },
  violet: {
    card: 'bg-[var(--tile-violet-bg)] border-[var(--tile-violet-border)]',
    chip: 'bg-[var(--tile-violet-chip)] text-[var(--tile-violet-fg)]',
    stroke: '#5B3FD0',
  },
  amber: {
    card: 'bg-[var(--tile-amber-bg)] border-[var(--tile-amber-border)]',
    chip: 'bg-[var(--tile-amber-chip)] text-[var(--tile-amber-fg)]',
    stroke: '#8A5A00',
  },
};

function Sparkline({ series, stroke }: { series: number[]; stroke: string }) {
  const max = Math.max(...series, 0);
  const w = 72;
  const h = 22;
  const pad = 3;
  const stepX = (w - pad * 2) / Math.max(1, series.length - 1);
  const points = series
    .map((val, idx) => {
      const x = pad + idx * stepX;
      const y = max === 0 ? h - pad : h - pad - (val / max) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  tone: StatTileTone;
  icon: React.ReactNode;
  to?: string;
  linkLabel?: string;
  trend?: StatTrendData | null;
}

export function StatTile({ label, value, sublabel, tone, icon, to, linkLabel, trend }: StatTileProps) {
  const style = tileStyles[tone];
  const renderedValue = typeof value === 'number' ? <CountUpNumber value={value} /> : value;
  const hasRealDelta = Boolean(trend && trend.previousCount >= 5 && trend.delta !== null && trend.percent !== null);
  const hasNonZeroSparkline = Boolean(
    trend &&
      trend.series.length === 7 &&
      trend.series.filter((point) => point > 0).length >= 2 &&
      new Set(trend.series).size > 1,
  );

  const inner = (
    <div
      className={`flex h-full flex-col justify-between gap-2.5 rounded-[16px] border p-5 transition-transform duration-150 ${style.card} ${
        to ? 'hover:-translate-y-[2px]' : ''
      }`}
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[12px] font-medium text-[var(--color-text-muted)]">{label}</p>
          <p className="text-[24px] font-semibold leading-tight text-[var(--color-text)] tabular-nums">
            {renderedValue}
          </p>
        </div>
        <div
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${style.chip}`}
        >
          {icon}
        </div>
      </div>

      {(sublabel || to || hasRealDelta || hasNonZeroSparkline) && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="min-w-0 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--color-text-muted)] tabular-nums">
            {sublabel && <span>{sublabel}</span>}
            {to && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />}
            {hasRealDelta && trend && trend.delta !== null && (
              <span
                className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-medium ${
                  trend.delta >= 0
                    ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                    : 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]'
                }`}
              >
                {trend.delta > 0 ? `+${trend.delta} from last week` : `${trend.delta} from last week`}
              </span>
            )}
          </div>
          {hasNonZeroSparkline && trend && <Sparkline series={trend.series} stroke={style.stroke} />}
        </div>
      )}
    </div>
  );

  if (to) {
    return (
      <Link
        to={to}
        aria-label={linkLabel ?? `Open ${label.toLowerCase()}`}
        className="block rounded-[16px] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
      >
        {inner}
      </Link>
    );
  }

  return inner;
}

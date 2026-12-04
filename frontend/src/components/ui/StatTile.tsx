import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CountUpNumber } from './CompletionRing';

export type StatTileTone = 'blue' | 'green' | 'violet' | 'amber';

const tileStyles: Record<
  StatTileTone,
  { card: string; chip: string }
> = {
  blue: {
    card: 'bg-[var(--tile-blue-bg)] border-[var(--tile-blue-border)]',
    chip: 'bg-[var(--tile-blue-chip)] text-[var(--tile-blue-fg)]',
  },
  green: {
    card: 'bg-[var(--tile-green-bg)] border-[var(--tile-green-border)]',
    chip: 'bg-[var(--tile-green-chip)] text-[var(--tile-green-fg)]',
  },
  violet: {
    card: 'bg-[var(--tile-violet-bg)] border-[var(--tile-violet-border)]',
    chip: 'bg-[var(--tile-violet-chip)] text-[var(--tile-violet-fg)]',
  },
  amber: {
    card: 'bg-[var(--tile-amber-bg)] border-[var(--tile-amber-border)]',
    chip: 'bg-[var(--tile-amber-chip)] text-[var(--tile-amber-fg)]',
  },
};

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  tone: StatTileTone;
  icon: React.ReactNode;
  to?: string;
  linkLabel?: string;
}

export function StatTile({ label, value, sublabel, tone, icon, to, linkLabel }: StatTileProps) {
  const style = tileStyles[tone];
  const renderedValue = typeof value === 'number' ? <CountUpNumber value={value} /> : value;

  const inner = (
    <div
      className={`flex h-full items-start justify-between gap-3 rounded-[16px] border p-5 transition-transform duration-150 ${style.card} ${
        to ? 'hover:-translate-y-[2px]' : ''
      }`}
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="min-w-0 space-y-1">
        <p className="text-[12px] font-medium text-[var(--color-text-muted)]">{label}</p>
        <p className="text-[24px] font-semibold leading-tight text-[var(--color-text)] tabular-nums">
          {renderedValue}
        </p>
        {sublabel && (
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--color-text-muted)] tabular-nums">
            <span>{sublabel}</span>
            {to && <ArrowUpRight className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />}
          </div>
        )}
      </div>
      <div
        aria-hidden="true"
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${style.chip}`}
      >
        {icon}
      </div>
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

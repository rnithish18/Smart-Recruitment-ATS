import React from 'react';

export type StatTileTone = 'blue' | 'green' | 'violet' | 'amber';

const tileStyles: Record<
  StatTileTone,
  { card: string; chip: string }
> = {
  blue: {
    card: 'bg-[#F4F8FF] border-[#DCE7FB]',
    chip: 'bg-[#E7EFF9] text-[#2457D6]',
  },
  green: {
    card: 'bg-[#F2FBF6] border-[#D5EFE0]',
    chip: 'bg-[#E5F5EC] text-[#1F7A4D]',
  },
  violet: {
    card: 'bg-[#F7F4FF] border-[#E3DBFB]',
    chip: 'bg-[#EEE9FD] text-[#5B3FD0]',
  },
  amber: {
    card: 'bg-[#FFF9ED] border-[#F8E7BE]',
    chip: 'bg-[#FFF3D6] text-[#8A5A00]',
  },
};

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  tone: StatTileTone;
  icon: React.ReactNode;
}

export function StatTile({ label, value, sublabel, tone, icon }: StatTileProps) {
  const style = tileStyles[tone];
  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-[16px] border p-5 ${style.card}`}
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="min-w-0 space-y-1">
        <p className="text-[12px] font-medium text-[var(--color-text-muted)]">{label}</p>
        <p className="text-[24px] font-semibold leading-tight text-[var(--color-text)] tabular-nums">
          {value}
        </p>
        {sublabel && (
          <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">{sublabel}</p>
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
}

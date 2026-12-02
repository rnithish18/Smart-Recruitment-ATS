import React from 'react';
import type { ApplicationStatus } from '@ats/shared';

export type BadgeTone =
  | 'neutral'
  | 'info'
  | 'warning'
  | 'accent'
  | 'violet'
  | 'success'
  | 'danger'
  | 'outline';

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--color-sunken)] text-[var(--color-text-muted)] border-transparent',
  info: 'bg-[var(--color-info-soft)] text-[var(--color-info)] border-transparent',
  warning: 'bg-[var(--color-warning-soft)] text-[var(--color-warning)] border-transparent',
  accent: 'bg-[var(--color-accent-soft)] text-[var(--color-primary)] border-transparent',
  violet: 'bg-[var(--color-violet-soft)] text-[var(--color-violet)] border-transparent',
  success: 'bg-[var(--color-success-soft)] text-[var(--color-success)] border-transparent',
  danger: 'bg-[var(--color-danger-soft)] text-[var(--color-danger)] border-transparent',
  outline: 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)]',
};

export interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-[18px] whitespace-nowrap ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const stageToneMap: Record<ApplicationStatus, { tone: BadgeTone; label: string }> = {
  APPLIED: { tone: 'neutral', label: 'Applied' },
  SCREENING: { tone: 'info', label: 'Screening' },
  INTERVIEW: { tone: 'warning', label: 'Interview' },
  SELECTED: { tone: 'violet', label: 'Selected' },
  OFFERED: { tone: 'accent', label: 'Offered' },
  HIRED: { tone: 'success', label: 'Hired' },
  REJECTED: { tone: 'danger', label: 'Rejected' },
  WITHDRAWN: { tone: 'outline', label: 'Withdrawn' },
};

export function StageBadge({ status }: { status: ApplicationStatus }) {
  const cfg = stageToneMap[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}

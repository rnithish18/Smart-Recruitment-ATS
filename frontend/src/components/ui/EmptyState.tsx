import React from 'react';

export type EmptyIllustration = 'calendar' | 'clipboard' | 'search' | 'inbox';

export interface EmptyStateProps {
  message: string;
  action?: React.ReactNode;
  illustration?: EmptyIllustration;
}

function IllustrationSvg({ kind }: { kind: EmptyIllustration }) {
  if (kind === 'calendar') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="8" y="14" width="48" height="42" rx="10" fill="#E7EFF9" stroke="#2457D6" strokeWidth="2" />
        <path d="M8 25H56" stroke="#2457D6" strokeWidth="2" />
        <path d="M21 9V17M43 9V17" stroke="#5B3FD0" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="18" y="32" width="10" height="8" rx="2" fill="#2457D6" fillOpacity="0.25" />
        <rect x="34" y="32" width="12" height="8" rx="2" fill="#5B3FD0" fillOpacity="0.3" />
        <rect x="18" y="44" width="16" height="5" rx="2" fill="#2457D6" fillOpacity="0.2" />
      </svg>
    );
  }
  if (kind === 'search') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="16" fill="#E7EFF9" stroke="#2457D6" strokeWidth="2.2" />
        <path d="M40 40L53 53" stroke="#5B3FD0" strokeWidth="3" strokeLinecap="round" />
        <path d="M22 28H34M28 22V34" stroke="#2457D6" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="12" y="12" width="40" height="44" rx="10" fill="#EEE9FD" stroke="#5B3FD0" strokeWidth="2" />
      <rect x="23" y="7" width="18" height="9" rx="4" fill="#2457D6" />
      <path d="M21 28H43M21 37H37M21 46H32" stroke="#2457D6" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function EmptyState({ message, action, illustration = 'clipboard' }: EmptyStateProps) {
  return (
    <div
      className="flex flex-col items-start gap-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-wrap items-center gap-4">
        <IllustrationSvg kind={illustration} />
        <div className="space-y-2">
          <p className="text-[14px] text-[var(--color-text-muted)]">{message}</p>
          {action}
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { EmptyIllustrationSvg, type IllustrationKind } from './Illustrations';

export type EmptyIllustration = IllustrationKind;

export interface EmptyStateProps {
  message: string;
  action?: React.ReactNode;
  illustration?: EmptyIllustration;
}

export function EmptyState({ message, action, illustration = 'clipboard' }: EmptyStateProps) {
  return (
    <div
      className="flex flex-col items-start gap-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-wrap items-center gap-4">
        <EmptyIllustrationSvg kind={illustration} />
        <div className="space-y-2">
          <p className="text-[14px] text-[var(--color-text-muted)]">{message}</p>
          {action}
        </div>
      </div>
    </div>
  );
}

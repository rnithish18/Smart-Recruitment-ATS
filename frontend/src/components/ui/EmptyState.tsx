import React from 'react';

export interface EmptyStateProps {
  message: string;
  action?: React.ReactNode;
}

export function EmptyState({ message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
      <p className="text-[14px] text-[var(--color-text-muted)]">{message}</p>
      {action}
    </div>
  );
}

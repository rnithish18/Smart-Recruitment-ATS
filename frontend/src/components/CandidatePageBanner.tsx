import React from 'react';

/**
 * Shared compact gradient-wash header banner for Candidate workspace sub-pages.
 */
export function CandidatePageBanner({
  icon,
  title,
  description,
  rightSlot,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <section
      className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-[16px] border border-[var(--color-border)] px-5 py-4 sm:px-6 sm:py-5"
      style={{ background: 'var(--gradient-header-wash)' }}
    >
      <div className="flex items-start gap-3.5 min-w-0 flex-1">
        <div
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-white"
          style={{ background: 'var(--gradient-brand)' }}
        >
          {icon}
        </div>
        <div className="min-w-0 space-y-1">
          <h2 className="text-[18px] font-semibold leading-snug text-[var(--color-text)]">
            {title}
          </h2>
          <p className="max-w-[68ch] text-[13px] text-[var(--color-text-muted)]">{description}</p>
        </div>
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </section>
  );
}

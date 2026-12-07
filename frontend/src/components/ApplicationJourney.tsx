import { CheckCircle2, Circle, Clock, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ApplicationJourneyStep, ApplicationStatus } from '@ats/shared';
import { StageBadge } from './ui';

export interface ApplicationJourneyModel {
  id: string;
  jobTitle: string;
  companyName: string;
  status: ApplicationStatus;
  submittedAt: string;
  statusChangedAt: string;
  steps: ApplicationJourneyStep[];
}

function formatJourneyDate(iso: string | null): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Pending';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Reusable horizontal timeline displaying a candidate's application journey from real status history dates.
 */
export function ApplicationJourney({
  journey,
  heading = 'Application journey',
}: {
  journey: ApplicationJourneyModel;
  heading?: string;
}) {
  return (
    <section
      data-testid="application-journey"
      className="saas-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">{heading}</h2>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            {journey.jobTitle} · {journey.companyName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StageBadge status={journey.status} />
          <Link
            to={`/candidate/applications/${journey.id}`}
            className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
          >
            View details
          </Link>
        </div>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label={`${heading} timeline steps`}
        className="overflow-x-auto pb-1 focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] rounded-[8px]"
      >
        <ol className="flex min-w-[540px] items-start justify-between gap-2">
          {journey.steps.map((step, index) => {
            const isLast = index === journey.steps.length - 1;
            const icon =
              step.state === 'done' ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--color-success)]" aria-hidden="true" />
              ) : step.state === 'current' ? (
                <Clock className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              ) : step.state === 'stopped' ? (
                <XCircle className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
              ) : (
                <Circle className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
              );

            const circleClass =
              step.state === 'done'
                ? 'border-[var(--color-success)]/45 bg-[var(--color-success-soft)]'
                : step.state === 'current'
                  ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)]'
                  : step.state === 'stopped'
                    ? 'border-[var(--color-danger)]/45 bg-[var(--color-danger-soft)]'
                    : 'border-[var(--color-border)] bg-[var(--color-canvas)]';

            return (
              <li key={step.key} className="relative flex flex-1 flex-col items-start gap-2 pr-2">
                <div className="flex w-full items-center gap-2">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${circleClass}`}
                  >
                    {icon}
                  </div>
                  {!isLast && (
                    <div
                      aria-hidden="true"
                      className={`h-[2px] flex-1 rounded-full ${
                        step.state === 'done'
                          ? 'bg-[var(--color-success)]/50'
                          : 'bg-[var(--color-border)]'
                      }`}
                    />
                  )}
                </div>
                <div className="space-y-0.5 pr-1">
                  <p
                    className={`text-[12px] font-semibold ${
                      step.state === 'current'
                        ? 'text-[var(--color-primary)]'
                        : step.state === 'stopped'
                          ? 'text-[var(--color-danger)]'
                          : step.state === 'done'
                            ? 'text-[var(--color-text)]'
                            : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                    {formatJourneyDate(step.occurredAt)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiRequest } from '../lib/api';
import {
  ScorecardDialog,
  type ScorecardCriterion,
  type ScorecardRecord,
} from './ScorecardDialog';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from './ui';

interface ApplicationScorecardsResponse {
  applicationId: string;
  applicationStatus: string;
  candidateName: string;
  isEditableStage: boolean;
  jobId: string;
  jobTitle: string;
  rubricCriteria: ScorecardCriterion[];
  interviews: Array<{
    id: string;
    title: string;
    type: string;
    startsAt: string;
    status: string;
    participants: Array<{ id: string; fullName: string; roleCode: string }>;
    canCurrentUserScore: boolean;
    myScorecardId: string | null;
  }>;
  scorecards: ScorecardRecord[];
}

export interface ApplicationScorecardsSectionProps {
  applicationId: string;
}

export function ApplicationScorecardsSection({
  applicationId,
}: ApplicationScorecardsSectionProps) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [modalState, setModalState] = useState<{
    interviewId: string;
    interviewTitle: string;
    targetAuthorId: string | null;
  } | null>(null);

  const scorecardsQuery = useQuery({
    queryKey: ['hr', 'application', applicationId, 'scorecards'],
    queryFn: () =>
      apiRequest<ApplicationScorecardsResponse>(`/api/applications/${applicationId}/scorecards`),
  });

  const data = scorecardsQuery.data;

  const findRatingForCriterion = (
    sc: ScorecardRecord,
    criterion: { id: string | null; name: string },
  ) => {
    return (
      sc.ratings.find((r) => criterion.id && r.criterionId === criterion.id) ??
      sc.ratings.find(
        (r) => r.criterionName.trim().toLowerCase() === criterion.name.trim().toLowerCase(),
      )
    );
  };

  // Build ordered criterion rows from job rubric + any snapshotted historical criterion names
  const criteriaRows: Array<{ id: string | null; name: string; description: string }> = [];
  if (data) {
    const seen = new Set<string>();
    for (const c of data.rubricCriteria) {
      seen.add(c.name.trim().toLowerCase());
      criteriaRows.push({ id: c.id, name: c.name, description: c.description });
    }
    for (const sc of data.scorecards) {
      for (const r of sc.ratings) {
        const key = r.criterionName.trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          criteriaRows.push({
            id: r.criterionId,
            name: r.criterionName,
            description: r.criterionDescription,
          });
        }
      }
    }
  }

  return (
    <section
      data-testid="application-scorecards-panel"
      aria-labelledby="app-scorecards-heading"
      className="saas-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="app-scorecards-heading"
              className="text-[16px] font-semibold text-[var(--color-text)]"
            >
              {t('scorecards.sectionTitle')}
            </h2>
            {data && (
              <Badge tone={data.isEditableStage ? 'accent' : 'warning'}>
                {data.isEditableStage
                  ? t('scorecards.editableStageBadge')
                  : t('scorecards.readOnlyStageBadge')}
              </Badge>
            )}
          </div>
          <p className="text-[13px] text-[var(--color-text-muted)]">
            {t('scorecards.sectionSub')}
          </p>
        </div>

        {data && data.scorecards.length > 0 && (
          <a
            href={`/api/applications/${applicationId}/scorecards/export.csv`}
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('scorecards.exportCsvBtn')}
          </a>
        )}
      </div>

      {scorecardsQuery.isLoading && <Skeleton className="h-40 w-full" />}
      {scorecardsQuery.isError && (
        <ErrorState
          message={t('scorecards.loadError')}
          onRetry={() => scorecardsQuery.refetch()}
        />
      )}

      {data && (
        <>
          {/* Quick action bar for current interviewer to record or edit own scorecard */}
          {data.interviews.some((iv) => iv.canCurrentUserScore) && (
            <div className="flex flex-wrap gap-2">
              {data.interviews
                .filter((iv) => iv.canCurrentUserScore)
                .map((iv) => (
                  <Button
                    key={iv.id}
                    type="button"
                    variant="primary"
                    size="sm"
                    className="min-h-[44px] sm:min-h-[36px]"
                    onClick={() =>
                      setModalState({
                        interviewId: iv.id,
                        interviewTitle: iv.title,
                        targetAuthorId: user?.id ?? null,
                      })
                    }
                  >
                    {iv.myScorecardId ? t('scorecards.editBtn') : t('scorecards.recordBtn')} ({iv.title})
                  </Button>
                ))}
            </div>
          )}

          {data.rubricCriteria.length === 0 && criteriaRows.length === 0 && (
            <EmptyState
              illustration="clipboard"
              message={t('scorecards.noRubricTitle')}
              action={
                <Link
                  to={`/hr/jobs/${data.jobId}#rubric`}
                  className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  {t('scorecards.configureRubricLink')}
                </Link>
              }
            />
          )}

          {(data.rubricCriteria.length > 0 || criteriaRows.length > 0) &&
            data.interviews.length === 0 && (
              <EmptyState illustration="calendar" message={t('scorecards.emptyNoInterviews')} />
            )}

          {(data.rubricCriteria.length > 0 || criteriaRows.length > 0) &&
            data.interviews.length > 0 &&
            data.scorecards.length === 0 && (
              <EmptyState illustration="clipboard" message={t('scorecards.emptyNoSubmissions')} />
            )}

          {data.scorecards.length > 0 && (
            <>
              {/* Desktop side-by-side matrix */}
              <div className="hidden md:block overflow-x-auto rounded-[12px] border border-[var(--color-border)]">
                <table
                  data-testid="scorecards-comparison-table"
                  className="w-full border-collapse text-left text-[13px]"
                >
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-canvas)]">
                      <th className="min-w-[220px] px-4 py-3 font-semibold text-[var(--color-text)]">
                        {t('scorecards.criterionCol')}
                      </th>
                      {data.scorecards.map((sc) => (
                        <th
                          key={sc.id}
                          className="min-w-[180px] border-l border-[var(--color-border)] px-4 py-3 align-top"
                        >
                          <div className="space-y-1">
                            <p className="font-semibold text-[var(--color-text)]">{sc.authorName}</p>
                            <p className="text-[11px] font-normal text-[var(--color-text-muted)]">
                              {sc.interviewTitle}
                            </p>
                            <Button
                              type="button"
                              variant={sc.canEdit ? 'secondary' : 'quiet'}
                              size="sm"
                              onClick={() =>
                                setModalState({
                                  interviewId: sc.interviewId,
                                  interviewTitle: sc.interviewTitle,
                                  targetAuthorId: sc.authorId,
                                })
                              }
                            >
                              {sc.canEdit ? t('scorecards.editBtn') : t('scorecards.viewBtn')}
                            </Button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {criteriaRows.map((criterion) => (
                      <tr
                        key={criterion.name}
                        className="border-b border-[var(--color-border)] bg-[var(--color-surface)]"
                      >
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-[var(--color-text)]">{criterion.name}</p>
                          <p className="text-[12px] text-[var(--color-text-muted)]">
                            {criterion.description}
                          </p>
                        </td>
                        {data.scorecards.map((sc) => {
                          const match = findRatingForCriterion(sc, criterion);
                          return (
                            <td
                              key={`${sc.id}-${criterion.name}`}
                              className="border-l border-[var(--color-border)] px-4 py-3 align-middle"
                            >
                              {match ? (
                                <Badge tone="accent" className="tabular-nums">
                                  {match.score} / 5
                                </Badge>
                              ) : (
                                <span className="text-[12px] text-[var(--color-text-muted)]">
                                  {sc.ratings.length === 0
                                    ? t('scorecards.legacyFeedbackHint')
                                    : t('scorecards.missingScore')}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    <tr className="bg-[var(--color-canvas)]">
                      <td className="px-4 py-3 align-top font-medium text-[var(--color-text)]">
                        {t('scorecards.notesCol')}
                      </td>
                      {data.scorecards.map((sc) => (
                        <td
                          key={`${sc.id}-notes`}
                          className="border-l border-[var(--color-border)] px-4 py-3 align-top text-[13px] text-[var(--color-text)] whitespace-pre-line"
                        >
                          {sc.notesCleared ? (
                            <span className="text-[12px] text-[var(--color-text-muted)]">
                              {t('scorecards.notesClearedNotice')}
                            </span>
                          ) : (
                            sc.notes
                          )}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Mobile side-by-side layout (390px, zero horizontal overflow) */}
              <div className="md:hidden space-y-3" data-testid="scorecards-mobile-list">
                {criteriaRows.map((criterion) => (
                  <div
                    key={criterion.name}
                    className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2.5"
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--color-text)]">
                        {criterion.name}
                      </p>
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        {criterion.description}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {data.scorecards.map((sc) => {
                        const match = findRatingForCriterion(sc, criterion);
                        return (
                          <div
                            key={`${sc.id}-${criterion.name}-m`}
                            className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 space-y-1"
                          >
                            <p className="truncate text-[12px] font-medium text-[var(--color-text)]">
                              {sc.authorName}
                            </p>
                            {match ? (
                              <Badge tone="accent" className="tabular-nums">
                                {match.score} / 5
                              </Badge>
                            ) : (
                              <span className="block text-[11px] text-[var(--color-text-muted)]">
                                {t('scorecards.missingScore')}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="space-y-2">
                  {data.scorecards.map((sc) => (
                    <div
                      key={`${sc.id}-m-notes`}
                      className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-[var(--color-text)]">
                            {sc.authorName}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {sc.interviewTitle}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant={sc.canEdit ? 'secondary' : 'quiet'}
                          size="sm"
                          className="min-h-[44px]"
                          onClick={() =>
                            setModalState({
                              interviewId: sc.interviewId,
                              interviewTitle: sc.interviewTitle,
                              targetAuthorId: sc.authorId,
                            })
                          }
                        >
                          {sc.canEdit ? t('scorecards.editBtn') : t('scorecards.viewBtn')}
                        </Button>
                      </div>
                      <p className="whitespace-pre-line text-[13px] text-[var(--color-text)]">
                        {sc.notesCleared ? t('scorecards.notesClearedNotice') : sc.notes}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </>
      )}

      <ScorecardDialog
        open={modalState !== null}
        onOpenChange={(open) => !open && setModalState(null)}
        interviewId={modalState?.interviewId ?? null}
        interviewTitle={modalState?.interviewTitle}
        candidateName={data?.candidateName}
        targetAuthorId={modalState?.targetAuthorId}
      />
    </section>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CandidateShell } from '../components/layout/AppShell';
import { Badge, Button, EmptyState, ErrorState, Skeleton, useToast } from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface CandidateAssessmentRow {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number | null;
  companyName: string;
  job: { id: string; title: string } | null;
  questionCount: number;
  maxPoints: number;
  questions: Array<{
    id: string;
    orderIndex: number;
    prompt: string;
    options: string[];
    points: number;
  }>;
  submission: {
    id: string;
    scorePoints: number;
    maxPoints: number;
    percentage: number;
    answers: number[];
    submittedAt: string;
  } | null;
}

export function CandidateAssessmentsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, Record<number, number>>>({});
  const [submitError, setSubmitError] = useState<Record<string, string>>({});

  const assessmentsQuery = useQuery({
    queryKey: ['candidate', 'assessments'],
    queryFn: () => apiRequest<{ data: CandidateAssessmentRow[] }>('/api/me/assessments'),
  });

  const submitMutation = useMutation({
    mutationFn: (vars: { assessmentId: string; answers: number[]; applicationId?: string | null }) =>
      apiRequest(`/api/me/assessments/${vars.assessmentId}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          applicationId: vars.applicationId ?? null,
          answers: vars.answers,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'assessments'] });
      showToast(t('assessments.submittedToast'));
    },
    onError: (err, vars) => {
      setSubmitError((prev) => ({
        ...prev,
        [vars.assessmentId]:
          err instanceof ApiClientError ? err.message : 'Could not submit assessment.',
      }));
    },
  });

  const assessments = assessmentsQuery.data?.data ?? [];

  return (
    <CandidateShell title={t('assessments.pageTitle')} fullWidth>
      <div className="space-y-6">
        <section
          className="rounded-[16px] border border-[var(--color-border)] px-6 py-5"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
            {t('assessments.pageTitle')}
          </h2>
          <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
            {t('assessments.candSubtitle')}
          </p>
        </section>

        {assessmentsQuery.isLoading && <Skeleton className="h-44 w-full" />}
        {assessmentsQuery.isError && (
          <ErrorState
            message="Could not load assessments."
            onRetry={() => assessmentsQuery.refetch()}
          />
        )}
        {assessmentsQuery.data && assessments.length === 0 && (
          <EmptyState illustration="clipboard" message={t('assessments.empty')} />
        )}

        <div className="space-y-5">
          {assessments.map((a) => {
            const draft = selectedAnswers[a.id] ?? {};
            const err = submitError[a.id];
            const isComplete = a.questions.every((_, qIdx) => draft[qIdx] !== undefined);

            return (
              <section key={a.id} className="saas-card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-3">
                  <div>
                    <h3 className="text-[17px] font-semibold text-[var(--color-text)]">{a.title}</h3>
                    <p className="mt-1 text-[12px] text-[var(--color-text-muted)]">
                      {a.companyName}
                      {a.job ? ` · ${a.job.title}` : ''} · {a.questionCount} questions ({a.maxPoints}{' '}
                      points)
                    </p>
                    {a.description && (
                      <p className="mt-2 text-[13px] text-[var(--color-text)]">{a.description}</p>
                    )}
                  </div>
                  {a.submission && (
                    <Badge tone="success">
                      {t('assessments.scoreLabel')}: {a.submission.scorePoints}/{a.submission.maxPoints}{' '}
                      ({a.submission.percentage}%)
                    </Badge>
                  )}
                </div>

                {err && <ErrorState message={err} />}

                <div className="space-y-4">
                  {a.questions.map((q, qIdx) => {
                    const submittedChoice = a.submission?.answers[qIdx];
                    const currentChoice = a.submission ? submittedChoice : draft[qIdx];
                    return (
                      <fieldset
                        key={q.id}
                        className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-2.5"
                      >
                        <legend className="text-[14px] font-medium text-[var(--color-text)]">
                          {qIdx + 1}. {q.prompt}{' '}
                          <span className="text-[12px] text-[var(--color-text-muted)]">
                            ({q.points} pt)
                          </span>
                        </legend>
                        <div className="space-y-2">
                          {q.options.map((opt, optIdx) => (
                            <label
                              key={optIdx}
                              className="flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-[13px] text-[var(--color-text)]"
                            >
                              <input
                                type="radio"
                                name={`assess-${a.id}-q-${q.id}`}
                                checked={currentChoice === optIdx}
                                disabled={Boolean(a.submission)}
                                onChange={() => {
                                  setSubmitError((prev) => {
                                    const next = { ...prev };
                                    delete next[a.id];
                                    return next;
                                  });
                                  setSelectedAnswers((prev) => ({
                                    ...prev,
                                    [a.id]: { ...(prev[a.id] ?? {}), [qIdx]: optIdx },
                                  }));
                                }}
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    );
                  })}
                </div>

                {!a.submission && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="primary"
                      disabled={!isComplete}
                      loading={submitMutation.isPending}
                      onClick={() => {
                        const answers = a.questions.map((_, i) => draft[i] ?? 0);
                        submitMutation.mutate({ assessmentId: a.id, answers });
                      }}
                    >
                      {t('assessments.submitBtn')}
                    </Button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </CandidateShell>
  );
}

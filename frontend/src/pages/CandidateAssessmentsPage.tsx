import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { submitAssessmentSchema } from '@ats/shared';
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
  const [invalidQuestionIdx, setInvalidQuestionIdx] = useState<Record<string, number>>({});
  const radioRefs = useRef<Record<string, HTMLInputElement | null>>({});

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
          err instanceof ApiClientError ? err.message : t('assessments.submitError'),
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
            message={t('assessments.loadError')}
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
            const firstInvalidIdx = invalidQuestionIdx[a.id];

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

                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    const missingIdx = a.questions.findIndex((_, qIdx) => draft[qIdx] === undefined);
                    if (missingIdx >= 0) {
                      setSubmitError((prev) => ({
                        ...prev,
                        [a.id]: `Answer question ${missingIdx + 1} before submitting`,
                      }));
                      setInvalidQuestionIdx((prev) => ({ ...prev, [a.id]: missingIdx }));
                      radioRefs.current[`${a.id}:${missingIdx}:0`]?.focus();
                      return;
                    }
                    const answers = a.questions.map((_, i) => draft[i] ?? -1);
                    const parsed = submitAssessmentSchema.safeParse({
                      applicationId: null,
                      answers,
                    });
                    if (!parsed.success) {
                      setSubmitError((prev) => ({
                        ...prev,
                        [a.id]: parsed.error.issues[0]?.message ?? t('assessments.submitError'),
                      }));
                      setInvalidQuestionIdx((prev) => ({ ...prev, [a.id]: 0 }));
                      radioRefs.current[`${a.id}:0:0`]?.focus();
                      return;
                    }
                    setInvalidQuestionIdx((prev) => {
                      const next = { ...prev };
                      delete next[a.id];
                      return next;
                    });
                    submitMutation.mutate({ assessmentId: a.id, answers: parsed.data.answers });
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-4">
                    {a.questions.map((q, qIdx) => {
                      const submittedChoice = a.submission?.answers[qIdx];
                      const currentChoice = a.submission ? submittedChoice : draft[qIdx];
                      const isQInvalid = firstInvalidIdx === qIdx;
                      const qErrorId = `assess-${a.id}-q-${q.id}-error`;
                      return (
                        <fieldset
                          key={q.id}
                          aria-invalid={isQInvalid ? true : undefined}
                          aria-describedby={isQInvalid ? qErrorId : undefined}
                          className={`rounded-[12px] border bg-[var(--color-canvas)] p-4 space-y-2.5 ${
                            isQInvalid
                              ? 'border-[var(--color-danger)]'
                              : 'border-[var(--color-border)]'
                          }`}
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
                                  ref={(el) => {
                                    radioRefs.current[`${a.id}:${qIdx}:${optIdx}`] = el;
                                  }}
                                  type="radio"
                                  name={`assess-${a.id}-q-${q.id}`}
                                  aria-describedby={isQInvalid ? qErrorId : undefined}
                                  aria-invalid={isQInvalid ? true : undefined}
                                  checked={currentChoice === optIdx}
                                  disabled={Boolean(a.submission)}
                                  onChange={() => {
                                    setSubmitError((prev) => {
                                      const next = { ...prev };
                                      delete next[a.id];
                                      return next;
                                    });
                                    setInvalidQuestionIdx((prev) => {
                                      if (prev[a.id] !== qIdx) return prev;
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
                          {isQInvalid && (
                            <p
                              id={qErrorId}
                              role="alert"
                              className="text-[12px] font-medium text-[var(--color-danger)]"
                            >
                              Select an answer for question {qIdx + 1}
                            </p>
                          )}
                        </fieldset>
                      );
                    })}
                  </div>

                  {!a.submission && (
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        loading={submitMutation.isPending}
                      >
                        {t('assessments.submitBtn')}
                      </Button>
                    </div>
                  )}
                </form>
              </section>
            );
          })}
        </div>
      </div>
    </CandidateShell>
  );
}

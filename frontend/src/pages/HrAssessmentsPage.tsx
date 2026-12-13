import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PaginatedResponse } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface QuestionDraft {
  prompt: string;
  optionsText: string;
  correctIndexStr: string;
  points: number;
}

interface StaffAssessmentRow {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number | null;
  isPublished: boolean;
  job: { id: string; title: string } | null;
  createdByName: string;
  createdAt: string;
  questionCount: number;
  maxPoints: number;
  questions: Array<{
    id: string;
    orderIndex: number;
    prompt: string;
    options: string[];
    correctOptionIndex: number;
    points: number;
  }>;
  submissions: Array<{
    id: string;
    candidateId: string;
    candidateName: string;
    candidateEmail: string;
    scorePoints: number;
    maxPoints: number;
    percentage: number;
    submittedAt: string;
  }>;
}

interface StaffJobOption {
  id: string;
  title: string;
}

const emptyQuestion = (): QuestionDraft => ({
  prompt: '',
  optionsText: 'Option A\nOption B\nOption C',
  correctIndexStr: '1',
  points: 1,
});

export function HrAssessmentsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [jobId, setJobId] = useState('NONE');
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);
  const [formError, setFormError] = useState<string | null>(null);

  const assessmentsQuery = useQuery({
    queryKey: ['hr', 'assessments'],
    queryFn: () => apiRequest<{ data: StaffAssessmentRow[] }>('/api/assessments'),
  });

  const jobsQuery = useQuery({
    queryKey: ['hr', 'jobs', 'assessment-options'],
    queryFn: () => apiRequest<PaginatedResponse<StaffJobOption>>('/api/jobs?pageSize=50'),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const parsedQuestions = questions.map((q) => {
        const options = q.optionsText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        const correctOneBased = Number(q.correctIndexStr.trim()) || 1;
        return {
          prompt: q.prompt.trim(),
          options,
          correctOptionIndex: Math.max(0, correctOneBased - 1),
          points: q.points,
        };
      });

      return apiRequest('/api/assessments', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          jobId: jobId === 'NONE' ? null : jobId,
          isPublished: true,
          questions: parsedQuestions,
        }),
      });
    },
    onSuccess: async () => {
      setTitle('');
      setDescription('');
      setJobId('NONE');
      setQuestions([emptyQuestion()]);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'assessments'] });
      showToast(t('assessments.createdToast'));
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not create assessment.');
    },
  });

  const togglePublishMutation = useMutation({
    mutationFn: (vars: { id: string; isPublished: boolean }) =>
      apiRequest(`/api/assessments/${vars.id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: vars.isPublished }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['hr', 'assessments'] });
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    createMutation.mutate();
  };

  const list = assessmentsQuery.data?.data ?? [];
  const jobs = jobsQuery.data?.data ?? [];

  return (
    <StaffShell title={t('assessments.pageTitle')} fullWidth>
      <div className="space-y-6">
        <section
          className="rounded-[16px] border border-[var(--color-border)] px-6 py-5"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
            {t('assessments.createTitle')}
          </h2>
          <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
            {t('assessments.hrSubtitle')}
          </p>
        </section>

        <form onSubmit={handleSubmit} className="saas-card space-y-4 p-6">
          {formError && <ErrorState message={formError} />}
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label={t('assessments.titleLabel')}
              required
              minLength={3}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Select
              label={t('assessments.jobLabel')}
              value={jobId}
              onValueChange={setJobId}
              options={[
                { value: 'NONE', label: t('assessments.noJob') },
                ...jobs.map((j) => ({ value: j.id, label: j.title })),
              ]}
            />
          </div>

          <Textarea
            label={t('assessments.descLabel')}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="space-y-4">
            {questions.map((q, idx) => (
              <div
                key={idx}
                className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--color-text)]">
                    Q{idx + 1}
                  </span>
                  {questions.length > 1 && (
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() =>
                        setQuestions((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                      }
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <Input
                  label={t('assessments.questionPrompt')}
                  required
                  minLength={5}
                  value={q.prompt}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, prompt: e.target.value } : item)),
                    )
                  }
                />
                <Textarea
                  label={t('assessments.optionsLabel')}
                  rows={3}
                  value={q.optionsText}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, optionsText: e.target.value } : item,
                      ),
                    )
                  }
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label={t('assessments.correctOption')}
                    type="number"
                    min={1}
                    max={6}
                    value={q.correctIndexStr}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, correctIndexStr: e.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Input
                    label="Points"
                    type="number"
                    min={1}
                    max={10}
                    value={String(q.points)}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, points: Math.max(1, Number(e.target.value) || 1) }
                            : item,
                        ),
                      )
                    }
                  />
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
              >
                {t('assessments.addQuestion')}
              </Button>
              <Button type="submit" variant="primary" loading={createMutation.isPending}>
                {t('assessments.createBtn')}
              </Button>
            </div>
          </div>
        </form>

        <section className="space-y-4">
          {assessmentsQuery.isLoading && <Skeleton className="h-36 w-full" />}
          {assessmentsQuery.isError && (
            <ErrorState
              message="Could not load assessments."
              onRetry={() => assessmentsQuery.refetch()}
            />
          )}
          {assessmentsQuery.data && list.length === 0 && (
            <EmptyState illustration="clipboard" message={t('assessments.empty')} />
          )}

          {list.map((a) => (
            <div key={a.id} className="saas-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[16px] font-semibold text-[var(--color-text)]">{a.title}</h3>
                    <Badge tone={a.isPublished ? 'success' : 'neutral'}>
                      {a.isPublished ? t('assessments.publishedBadge') : 'Hidden'}
                    </Badge>
                    {a.job && <Badge tone="info">{a.job.title}</Badge>}
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--color-text-muted)] tabular-nums">
                    {a.questionCount} questions · {a.maxPoints} points · Fixed answer key ·{' '}
                    {a.submissions.length} submissions
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    togglePublishMutation.mutate({ id: a.id, isPublished: !a.isPublished })
                  }
                >
                  {a.isPublished ? 'Unpublish' : 'Publish'}
                </Button>
              </div>

              {a.submissions.length > 0 && (
                <div className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
                  {a.submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px]"
                    >
                      <div>
                        <span className="font-medium text-[var(--color-text)]">
                          {sub.candidateName}
                        </span>
                        <span className="ml-2 text-[12px] text-[var(--color-text-muted)]">
                          {sub.candidateEmail}
                        </span>
                      </div>
                      <Badge tone="violet">
                        {t('assessments.scoreLabel')}: {sub.scorePoints}/{sub.maxPoints} (
                        {sub.percentage}%)
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      </div>
    </StaffShell>
  );
}

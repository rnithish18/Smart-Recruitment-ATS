import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { buildPracticeQuestions, type PaginatedResponse } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import { Badge, ErrorState, Select, Skeleton, Textarea } from '../components/ui';
import { apiRequest } from '../lib/api';
import type { PublicJobSummary } from './PublicHomePage';

export function CandidatePracticePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialJobId = searchParams.get('jobId') ?? 'GENERAL';
  const [selectedJobId, setSelectedJobId] = useState(initialJobId);
  const [notesByQuestion, setNotesByQuestion] = useState<Record<string, string>>({});

  useEffect(() => {
    setSelectedJobId(searchParams.get('jobId') ?? 'GENERAL');
  }, [searchParams]);

  const jobsQuery = useQuery({
    queryKey: ['public', 'jobs', 'practice-list'],
    queryFn: () => apiRequest<PaginatedResponse<PublicJobSummary>>('/api/public/jobs?pageSize=100'),
  });

  const jobs = useMemo(() => jobsQuery.data?.data ?? [], [jobsQuery.data]);
  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;

  const questions = useMemo(
    () =>
      buildPracticeQuestions(
        selectedJob
          ? {
              title: selectedJob.title,
              department: selectedJob.department,
              skills: selectedJob.skills ?? [],
            }
          : null,
      ),
    [selectedJob],
  );

  const handleJobChange = (val: string) => {
    setSelectedJobId(val);
    const next = new URLSearchParams(searchParams);
    if (val === 'GENERAL') next.delete('jobId');
    else next.set('jobId', val);
    setSearchParams(next);
  };

  return (
    <CandidateShell title="Interview practice">
      <div className="max-w-[860px] space-y-6">
        <div
          className="rounded-[16px] border border-[var(--color-border)] p-5 space-y-3"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--color-text)]">
            <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" />
            <span>Self-guided question bank & STAR notes</span>
          </div>
          <p className="text-[13px] text-[var(--color-text-muted)]">
            Choose a published job to generate built-in behavioural, role-based, and skill-based
            practice questions. Any answers you type stay in this browser session only and are never
            saved, graded, or sent anywhere.
          </p>
        </div>

        {jobsQuery.isLoading && <Skeleton className="h-24 w-full" />}
        {jobsQuery.isError && (
          <ErrorState message="Could not load published roles." onRetry={() => jobsQuery.refetch()} />
        )}

        <div className="saas-card p-5 max-w-[460px]">
          <Select
            label="Select role for tailored questions"
            value={selectedJobId}
            onValueChange={handleJobChange}
            options={[
              { value: 'GENERAL', label: 'General interview preparation' },
              ...jobs.map((j) => ({
                value: j.id,
                label: `${j.title} (${j.companyName})`,
              })),
            ]}
          />
        </div>

        <div className="space-y-4">
          {questions.map((q, idx) => (
            <section key={q.id} className="saas-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  tone={
                    q.category === 'behavioural'
                      ? 'info'
                      : q.category === 'role'
                        ? 'violet'
                        : 'success'
                  }
                >
                  {q.categoryLabel}
                </Badge>
                <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                  Question {idx + 1} of {questions.length}
                </span>
              </div>

              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">{q.prompt}</h2>

              <p className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-[13px] text-[var(--color-text-muted)]">
                {q.starTip}
              </p>

              <Textarea
                label="Your practice notes (browser only)"
                rows={3}
                placeholder="e.g. Situation, Task, Action, and Result"
                value={notesByQuestion[q.id] ?? ''}
                onChange={(e) =>
                  setNotesByQuestion((prev) => ({
                    ...prev,
                    [q.id]: e.target.value,
                  }))
                }
              />
            </section>
          ))}
        </div>
      </div>
    </CandidateShell>
  );
}

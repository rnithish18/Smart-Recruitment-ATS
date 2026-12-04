import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare, Clock, History, MessageSquare, Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import {
  buildPracticeQuestions,
  type PaginatedResponse,
  type PracticeDifficulty,
  type PracticeMode,
} from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { PublicJobSummary } from './PublicHomePage';

interface PracticeSessionRecord {
  id: string;
  questionId: string;
  prompt: string;
  roleLabel: string;
  durationSeconds: number;
  savedAt: string;
}

const SELF_CHECK_ITEMS = [
  'Outlined clear Situation and Task context',
  'Included concrete action you personally owned',
  'Shared a measurable result, check, or trade-off',
  'Kept delivery concise (under ~2 minutes)',
] as const;

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable in restricted browser mode
  }
}

function formatTimerClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CandidatePracticePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialJobId = searchParams.get('jobId') ?? 'GENERAL';

  const notesKey = `ats:practice:notes:${user?.id ?? 'anon'}`;
  const checklistKey = `ats:practice:checks:${user?.id ?? 'anon'}`;
  const historyKey = `ats:practice:history:${user?.id ?? 'anon'}`;

  const [selectedJobId, setSelectedJobId] = useState(initialJobId);
  const [modeFilter, setModeFilter] = useState<'ALL' | PracticeMode>('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | PracticeDifficulty>('ALL');
  const [notesByQuestion, setNotesByQuestion] = useState<Record<string, string>>(() =>
    readLocalJson<Record<string, string>>(notesKey, {}),
  );
  const [checksByQuestion, setChecksByQuestion] = useState<Record<string, Record<number, boolean>>>(
    () => readLocalJson<Record<string, Record<number, boolean>>>(checklistKey, {}),
  );
  const [history, setHistory] = useState<PracticeSessionRecord[]>(() =>
    readLocalJson<PracticeSessionRecord[]>(historyKey, []),
  );

  // Live timer state (seconds elapsed)
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    setSelectedJobId(searchParams.get('jobId') ?? 'GENERAL');
  }, [searchParams]);

  useEffect(() => {
    setNotesByQuestion(readLocalJson<Record<string, string>>(notesKey, {}));
    setChecksByQuestion(readLocalJson<Record<string, Record<number, boolean>>>(checklistKey, {}));
    setHistory(readLocalJson<PracticeSessionRecord[]>(historyKey, []));
  }, [notesKey, checklistKey, historyKey]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setTimerSeconds((prev) => prev + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const jobsQuery = useQuery({
    queryKey: ['public', 'jobs', 'practice-list'],
    queryFn: () => apiRequest<PaginatedResponse<PublicJobSummary>>('/api/public/jobs?pageSize=100'),
  });

  const practiceCtxQuery = useQuery({
    queryKey: ['candidate', 'practice-context'],
    queryFn: () =>
      apiRequest<{ headline: string | null; skills: string[]; resumeGaps: string[] }>(
        '/api/me/practice-context',
      ),
    enabled: user?.role === 'CANDIDATE',
  });

  const jobs = useMemo(() => jobsQuery.data?.data ?? [], [jobsQuery.data]);
  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;

  const allQuestions = useMemo(
    () =>
      buildPracticeQuestions(
        selectedJob
          ? {
              title: selectedJob.title,
              department: selectedJob.department,
              skills: selectedJob.skills ?? [],
              companyName: selectedJob.companyName,
            }
          : null,
        {
          headline: practiceCtxQuery.data?.headline ?? null,
          candidateSkills: practiceCtxQuery.data?.skills ?? [],
          resumeGaps: practiceCtxQuery.data?.resumeGaps ?? [],
        },
      ),
    [selectedJob, practiceCtxQuery.data],
  );

  const questions = useMemo(
    () =>
      allQuestions.filter((q) => {
        if (modeFilter !== 'ALL' && q.mode !== modeFilter) return false;
        if (difficultyFilter !== 'ALL' && q.difficulty !== difficultyFilter) return false;
        return true;
      }),
    [allQuestions, modeFilter, difficultyFilter],
  );

  const handleJobChange = (val: string) => {
    setSelectedJobId(val);
    const next = new URLSearchParams(searchParams);
    if (val === 'GENERAL') next.delete('jobId');
    else next.set('jobId', val);
    setSearchParams(next);
  };

  const updateNote = (qId: string, value: string) => {
    setNotesByQuestion((prev) => {
      const next = { ...prev, [qId]: value };
      writeLocalJson(notesKey, next);
      return next;
    });
  };

  const toggleSelfCheck = (qId: string, idx: number, checked: boolean) => {
    setChecksByQuestion((prev) => {
      const curr = prev[qId] ?? {};
      const next = { ...prev, [qId]: { ...curr, [idx]: checked } };
      writeLocalJson(checklistKey, next);
      return next;
    });
  };

  const savePracticeEntry = (q: { id: string; prompt: string }) => {
    const entry: PracticeSessionRecord = {
      id: `${Date.now()}-${q.id}`,
      questionId: q.id,
      prompt: q.prompt,
      roleLabel: selectedJob ? `${selectedJob.title} (${selectedJob.companyName})` : 'General preparation',
      durationSeconds: timerSeconds,
      savedAt: new Date().toISOString(),
    };
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 15);
      writeLocalJson(historyKey, next);
      return next;
    });
    showToast('Practice session saved locally in this browser');
  };

  const clearHistory = () => {
    setHistory([]);
    writeLocalJson(historyKey, []);
    showToast('Browser practice history cleared');
  };

  return (
    <CandidateShell title="Interview practice">
      <div className="max-w-[920px] space-y-6">
        <div
          className="rounded-[16px] border border-[var(--color-border)] p-5 space-y-3"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--color-text)]">
            <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" />
            <span>Self-guided question bank, STAR checklist, & live timer</span>
          </div>
          <p className="text-[13px] text-[var(--color-text-muted)]">
            Switch between General, Technical, Behavioural, and Resume prompts tailored to your profile skills, resume checks, or a target role. Notes, checklists, and practice history stay strictly in your browser (localStorage) and are never sent to servers or hiring teams.
          </p>
        </div>

        {jobsQuery.isLoading && <Skeleton className="h-24 w-full" />}
        {jobsQuery.isError && (
          <ErrorState message="Could not load published roles." onRetry={() => jobsQuery.refetch()} />
        )}

        {/* Controls + live timer */}
        <div className="saas-card grid gap-4 p-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Select
                label="Select role & company context"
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
            <Select
              label="Practice mode"
              value={modeFilter}
              onValueChange={(v) => setModeFilter(v as 'ALL' | PracticeMode)}
              options={[
                { value: 'ALL', label: 'All modes' },
                { value: 'GENERAL', label: 'General' },
                { value: 'TECHNICAL', label: 'Technical' },
                { value: 'BEHAVIOURAL', label: 'Behavioural' },
                { value: 'RESUME', label: 'Resume & skills' },
              ]}
            />
            <Select
              label="Difficulty level"
              value={difficultyFilter}
              onValueChange={(v) => setDifficultyFilter(v as 'ALL' | PracticeDifficulty)}
              options={[
                { value: 'ALL', label: 'All levels' },
                { value: 'FOUNDATIONAL', label: 'Foundational' },
                { value: 'INTERMEDIATE', label: 'Intermediate' },
                { value: 'ADVANCED', label: 'Advanced' },
              ]}
            />
          </div>

          {/* Timer panel */}
          <div className="flex flex-col justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--color-text)]">
                <Clock className="h-4 w-4 text-[var(--color-primary)]" />
                <span>Answer timer</span>
              </div>
              <span
                aria-label="Elapsed practice time"
                className="font-mono-id text-[20px] font-semibold text-[var(--color-text)] tabular-nums"
              >
                {formatTimerClock(timerSeconds)}
              </span>
            </div>
            <p className="text-[12px] text-[var(--color-text-muted)]">
              Aim for 90–120 seconds on structured STAR responses.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={timerRunning ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => setTimerRunning((v) => !v)}
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {timerRunning ? 'Pause' : 'Start timer'}
              </Button>
              <Button
                type="button"
                variant="quiet"
                size="sm"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerSeconds(0);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            </div>
          </div>
        </div>

        {questions.length === 0 ? (
          <EmptyState
            illustration="search"
            message="No practice prompts match the selected mode and difficulty."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setModeFilter('ALL');
                  setDifficultyFilter('ALL');
                }}
              >
                Show all questions
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {questions.map((q, idx) => {
              const checks = checksByQuestion[q.id] ?? {};
              return (
                <section key={q.id} className="saas-card p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          q.mode === 'BEHAVIOURAL'
                            ? 'info'
                            : q.mode === 'TECHNICAL'
                              ? 'violet'
                              : q.mode === 'RESUME'
                                ? 'warning'
                                : 'success'
                        }
                      >
                        {q.categoryLabel}
                      </Badge>
                      <Badge tone="outline">
                        {q.difficulty.charAt(0) + q.difficulty.slice(1).toLowerCase()}
                      </Badge>
                    </div>
                    <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                      Question {idx + 1} of {questions.length}
                    </span>
                  </div>

                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">{q.prompt}</h2>

                  <p className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-[13px] text-[var(--color-text-muted)]">
                    {q.starTip}
                  </p>

                  <Textarea
                    label="Your practice notes (saved only in this browser)"
                    rows={3}
                    placeholder="e.g. Situation, Task, Action, and Result"
                    value={notesByQuestion[q.id] ?? ''}
                    onChange={(e) => updateNote(q.id, e.target.value)}
                  />

                  <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 space-y-2">
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--color-text)]">
                      <CheckSquare className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      Self-check criteria
                    </p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {SELF_CHECK_ITEMS.map((label, cIdx) => (
                        <Checkbox
                          key={label}
                          label={label}
                          checked={Boolean(checks[cIdx])}
                          onCheckedChange={(chk) => toggleSelfCheck(q.id, cIdx, chk)}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => savePracticeEntry(q)}
                    >
                      Log practice session
                    </Button>
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Browser-only practice history */}
        <section className="saas-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--color-primary)]" />
              <h2 className="text-[15px] font-semibold text-[var(--color-text)]">
                Browser practice history ({history.length})
              </h2>
            </div>
            {history.length > 0 && (
              <Button type="button" variant="quiet" size="sm" onClick={clearHistory}>
                <Trash2 className="h-3.5 w-3.5" />
                Clear history
              </Button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-[13px] text-[var(--color-text-muted)]">
              Logged self-practice sessions appear here in this browser only.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-[13px]">
              {history.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[var(--color-text)]">{item.prompt}</p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {item.roleLabel} · Duration {formatTimerClock(item.durationSeconds)}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                    {new Date(item.savedAt).toLocaleString('en-IN')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </CandidateShell>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ListChecks,
  MapPin,
  MessageSquare,
  Users,
  Video,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { InterviewStatus } from '@ats/shared';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  CompanyTile,
  Dialog,
  EmptyState,
  ErrorState,
  TableSkeleton,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface ChecklistState {
  reviewJobDescription: boolean;
  practisedQuestions: boolean;
  testedLinkCamera: boolean;
  preparedQuestionsToAsk: boolean;
}

interface CandidateInterviewItem {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  title: string;
  type: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  locationOrLink: string;
  status: InterviewStatus;
  rescheduleCount?: number;
  interviewers?: Array<{ fullName: string; roleLabel: string }>;
  checklist?: ChecklistState;
  feedbackAvailable?: boolean;
  sharedSummary?: string | null;
}

interface InterviewSummaryCounts {
  upcoming: number;
  completed: number;
  rescheduled: number;
}

const statusTone: Record<InterviewStatus, BadgeTone> = {
  SCHEDULED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

function formatCountdownLabel(isoStart: string, nowMs: number): string {
  const diffMs = new Date(isoStart).getTime() - nowMs;
  if (diffMs <= 0) return 'Starting now or in progress';
  const totalMins = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMins / (24 * 60));
  const hours = Math.floor((totalMins % (24 * 60)) / 60);
  const mins = totalMins % 60;
  if (days > 0) {
    return `in ${days} ${days === 1 ? 'day' : 'days'} ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  if (hours > 0) {
    return `in ${hours} ${hours === 1 ? 'hour' : 'hours'} ${mins} ${mins === 1 ? 'min' : 'mins'}`;
  }
  return `in ${mins} ${mins === 1 ? 'min' : 'mins'}`;
}

function isSafeExternalHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function toGoogleCalendarUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function buildGoogleCalendarUrl(iv: CandidateInterviewItem): string {
  const startUtc = toGoogleCalendarUtc(iv.startsAt);
  const endUtc = toGoogleCalendarUtc(iv.endsAt);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${iv.title} — ${iv.jobTitle} (${iv.companyName})`,
    dates: `${startUtc}/${endUtc}`,
    details: `${iv.type} interview with ${iv.companyName} for ${iv.jobTitle}`,
    location: iv.locationOrLink || iv.companyName,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function CandidateInterviewsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [cursorMonth, setCursorMonth] = useState<Date>(() => new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [feedbackDialogItem, setFeedbackDialogItem] = useState<CandidateInterviewItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['candidate', 'interviews'],
    queryFn: () =>
      apiRequest<{ data: CandidateInterviewItem[]; summary?: InterviewSummaryCounts }>(
        '/api/me/interviews',
      ),
  });

  const checklistMutation = useMutation({
    mutationFn: ({
      interviewId,
      patch,
    }: {
      interviewId: string;
      patch: Partial<ChecklistState>;
    }) =>
      apiRequest<{ checklist: ChecklistState }>(`/api/me/interviews/${interviewId}/checklist`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'interviews'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not save checklist', 'error');
    },
  });

  const allInterviews = useMemo(() => data?.data ?? [], [data]);
  const summary = useMemo<InterviewSummaryCounts>(() => {
    if (data?.summary) return data.summary;
    return {
      upcoming: allInterviews.filter(
        (iv) => iv.status === 'SCHEDULED' && new Date(iv.startsAt).getTime() >= nowMs,
      ).length,
      completed: allInterviews.filter((iv) => iv.status === 'COMPLETED').length,
      rescheduled: allInterviews.filter((iv) => (iv.rescheduleCount ?? 0) > 0).length,
    };
  }, [data?.summary, allInterviews, nowMs]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorMonth), { weekStartsOn: 1 });
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [cursorMonth]);

  const visibleInterviews = useMemo(() => {
    if (viewMode === 'calendar' && selectedDay) {
      return allInterviews.filter((iv) => isSameDay(new Date(iv.startsAt), selectedDay));
    }
    return allInterviews;
  }, [allInterviews, viewMode, selectedDay]);

  const upcomingList = useMemo(
    () =>
      visibleInterviews
        .filter((iv) => iv.status === 'SCHEDULED')
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [visibleInterviews],
  );
  const pastList = useMemo(
    () =>
      visibleInterviews
        .filter((iv) => iv.status !== 'SCHEDULED')
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    [visibleInterviews],
  );

  const renderInterviewCard = (iv: CandidateInterviewItem, upcoming: boolean) => {
    const start = new Date(iv.startsAt);
    const checklist = iv.checklist ?? {
      reviewJobDescription: false,
      practisedQuestions: false,
      testedLinkCamera: false,
      preparedQuestionsToAsk: false,
    };
    const isVideoJoinable = iv.type === 'VIDEO' && isSafeExternalHttpUrl(iv.locationOrLink);

    return (
      <article
        key={iv.id}
        className="saas-card space-y-4 p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-[12px] bg-[var(--color-info-soft)] text-[var(--color-info)]">
              <span className="text-[11px] font-semibold uppercase">{format(start, 'MMM')}</span>
              <span className="text-[22px] font-semibold leading-none tabular-nums">
                {format(start, 'dd')}
              </span>
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[16px] font-semibold text-[var(--color-text)]">{iv.title}</p>
                <Badge tone={statusTone[iv.status]}>{iv.status}</Badge>
                {(iv.rescheduleCount ?? 0) > 0 && (
                  <Badge tone="warning">Rescheduled ({iv.rescheduleCount}x)</Badge>
                )}
                {upcoming && (
                  <Badge tone="accent">
                    <Clock className="mr-1 inline h-3 w-3" />
                    {formatCountdownLabel(iv.startsAt, nowMs)}
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--color-text-muted)]">
                <CompanyTile name={iv.companyName} size="sm" />
                <span>
                  {iv.jobTitle} · {iv.companyName} · {iv.type}
                </span>
              </div>

              {iv.interviewers && iv.interviewers.length > 0 && (
                <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--color-text-muted)]">
                  <Users className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  <span>
                    Interviewers:{' '}
                    {iv.interviewers.map((p) => `${p.fullName} (${p.roleLabel})`).join(', ')}
                  </span>
                </p>
              )}

              {iv.status === 'SCHEDULED' && (
                <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--color-text)]">
                  {iv.type === 'VIDEO' ? (
                    <Video className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  )}
                  <span className="break-all">{iv.locationOrLink}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col items-end gap-2 text-right text-[13px] text-[var(--color-text)] tabular-nums">
            <div>
              <p className="font-medium">{format(start, 'h:mm a')}</p>
              <p className="text-[12px] text-[var(--color-text-muted)]">{iv.timeZone}</p>
            </div>
            {iv.status === 'SCHEDULED' && (
              <div className="flex flex-wrap justify-end gap-2">
                {isVideoJoinable && (
                  <a
                    href={iv.locationOrLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 text-[12px] font-medium text-white"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    Join meeting
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <a
                  href={`/api/me/interviews/${iv.id}/ics`}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Download .ics
                </a>
                <a
                  href={buildGoogleCalendarUrl(iv)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Add to Google Calendar
                </a>
                <a
                  href={buildGoogleCalendarUrl(iv)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Add to Google Calendar
                </a>
                <Link
                  to={`/candidate/practice?jobId=${encodeURIComponent(iv.jobId)}`}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-primary)] hover:bg-[var(--color-sunken)]"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Prepare
                </Link>
              </div>
            )}
            {iv.status === 'COMPLETED' && iv.feedbackAvailable && iv.sharedSummary && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setFeedbackDialogItem(iv)}
              >
                View feedback
              </Button>
            )}
          </div>
        </div>

        {upcoming && (
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--color-text)]">
              <ListChecks className="h-4 w-4 text-[var(--color-primary)]" />
              <span>Preparation checklist</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Checkbox
                label="Review job description"
                checked={checklist.reviewJobDescription}
                onCheckedChange={(chk) =>
                  checklistMutation.mutate({
                    interviewId: iv.id,
                    patch: { reviewJobDescription: chk },
                  })
                }
              />
              <Checkbox
                label="Practise 3 questions"
                checked={checklist.practisedQuestions}
                onCheckedChange={(chk) =>
                  checklistMutation.mutate({
                    interviewId: iv.id,
                    patch: { practisedQuestions: chk },
                  })
                }
              />
              <Checkbox
                label="Test link & camera"
                checked={checklist.testedLinkCamera}
                onCheckedChange={(chk) =>
                  checklistMutation.mutate({
                    interviewId: iv.id,
                    patch: { testedLinkCamera: chk },
                  })
                }
              />
              <Checkbox
                label="Prepare questions to ask"
                checked={checklist.preparedQuestionsToAsk}
                onCheckedChange={(chk) =>
                  checklistMutation.mutate({
                    interviewId: iv.id,
                    patch: { preparedQuestionsToAsk: chk },
                  })
                }
              />
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <CandidateShell
      title="My interviews"
      primaryAction={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={viewMode === 'list' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('list')}
          >
            List
          </Button>
          <Button
            type="button"
            variant={viewMode === 'calendar' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('calendar')}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            Calendar
          </Button>
        </div>
      }
    >
      <div className="max-w-[960px] space-y-6">
        {/* Banner + counts */}
        <section
          className="rounded-[16px] border border-[var(--color-border)] p-5 space-y-4"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <div>
            <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
              Interview schedule & preparation
            </h2>
            <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
              Keep track of scheduled sessions, countdowns, join links, preparation steps, and shared feedback summaries.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
              <p className="text-[12px] text-[var(--color-text-muted)]">Upcoming</p>
              <p className="text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                {summary.upcoming}
              </p>
            </div>
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
              <p className="text-[12px] text-[var(--color-text-muted)]">Completed</p>
              <p className="text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                {summary.completed}
              </p>
            </div>
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
              <p className="text-[12px] text-[var(--color-text-muted)]">Rescheduled</p>
              <p className="text-[20px] font-semibold text-[var(--color-text)] tabular-nums">
                {summary.rescheduled}
              </p>
            </div>
          </div>
        </section>

        {isLoading && <TableSkeleton rows={4} />}
        {isError && (
          <ErrorState message="Could not load your interviews." onRetry={() => refetch()} />
        )}

        {data && allInterviews.length === 0 && (
          <EmptyState
            illustration="calendar"
            message="No interviews scheduled yet."
            action={
              <Link
                to="/candidate/applications"
                className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                View my applications
              </Link>
            }
          />
        )}

        {data && allInterviews.length > 0 && (
          <>
            {viewMode === 'calendar' && (
              <section className="saas-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-label="Previous month"
                      onClick={() => setCursorMonth((d) => subMonths(d, 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
                      {format(cursorMonth, 'MMMM yyyy')}
                    </h3>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-label="Next month"
                      onClick={() => setCursorMonth((d) => addMonths(d, 1))}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                  {selectedDay && (
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() => setSelectedDay(null)}
                    >
                      Show all days ({format(selectedDay, 'd MMM')})
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[var(--color-text-muted)]">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {monthDays.map((day) => {
                    const dayItems = allInterviews.filter((iv) =>
                      isSameDay(new Date(iv.startsAt), day),
                    );
                    const inMonth = isSameMonth(day, cursorMonth);
                    const isSelected = Boolean(selectedDay && isSameDay(selectedDay, day));
                    return (
                      <button
                        key={day.toISOString()}
                        type="button"
                        onClick={() =>
                          setSelectedDay((curr) =>
                            curr && isSameDay(curr, day) ? null : day,
                          )
                        }
                        aria-label={`${format(day, 'MMMM d, yyyy')}, ${dayItems.length} ${
                          dayItems.length === 1 ? 'interview' : 'interviews'
                        }`}
                        aria-pressed={isSelected}
                        className={`flex min-h-[54px] flex-col items-center justify-between rounded-[10px] border p-2 text-[12px] cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)] font-semibold text-[var(--color-primary)]'
                            : inMonth
                              ? 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-sunken)]'
                              : 'border-transparent bg-[var(--color-canvas)] text-[var(--color-text-muted)] opacity-60'
                        }`}
                      >
                        <span className="tabular-nums">{format(day, 'd')}</span>
                        {dayItems.length > 0 && (
                          <span className="flex items-center gap-0.5" aria-hidden="true">
                            {dayItems.slice(0, 3).map((iv) => (
                              <span
                                key={iv.id}
                                className={`h-1.5 w-1.5 rounded-full ${
                                  iv.status === 'SCHEDULED'
                                    ? 'bg-[var(--color-primary)]'
                                    : iv.status === 'COMPLETED'
                                      ? 'bg-[var(--color-success)]'
                                      : 'bg-[var(--color-danger)]'
                                }`}
                              />
                            ))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
                Upcoming interviews ({upcomingList.length})
              </h3>
              {upcomingList.length === 0 ? (
                <EmptyState
                  illustration="calendar"
                  message={
                    selectedDay
                      ? `No upcoming interviews on ${format(selectedDay, 'd MMM yyyy')}.`
                      : 'No upcoming interviews scheduled right now.'
                  }
                />
              ) : (
                <div className="space-y-4">
                  {upcomingList.map((iv) => renderInterviewCard(iv, true))}
                </div>
              )}
            </section>

            {pastList.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
                  Past interviews ({pastList.length})
                </h3>
                <div className="space-y-4">
                  {pastList.map((iv) => renderInterviewCard(iv, false))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Candidate-safe feedback summary dialog (only when HR shared it) */}
      <Dialog
        open={feedbackDialogItem !== null}
        onOpenChange={(open) => !open && setFeedbackDialogItem(null)}
        title={
          feedbackDialogItem
            ? `Interview summary — ${feedbackDialogItem.jobTitle}`
            : 'Interview summary'
        }
        description={
          feedbackDialogItem
            ? `Shared by the hiring team at ${feedbackDialogItem.companyName}.`
            : undefined
        }
      >
        {feedbackDialogItem && (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 text-[14px] text-[var(--color-text)] whitespace-pre-line">
              {feedbackDialogItem.sharedSummary}
            </div>
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setFeedbackDialogItem(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </CandidateShell>
  );
}

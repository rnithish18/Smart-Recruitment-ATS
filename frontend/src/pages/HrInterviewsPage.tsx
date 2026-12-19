import { useMemo, useState } from 'react';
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
  subWeeks,
  addWeeks,
} from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import type { InterviewStatus, InterviewType, PaginatedResponse, Recommendation } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import { HrSlotProposalsSection } from '../components/HrSlotProposalsSection';
import {
  Badge,
  Button,
  Checkbox,
  DateTimeField,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Table,
  TableSkeleton,
  Textarea,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface InterviewRow {
  id: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  title: string;
  type: InterviewType;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  locationOrLink: string;
  status: InterviewStatus;
  rescheduleCount: number;
  shareSummaryWithCandidate?: boolean;
  sharedSummary?: string | null;
  participants: Array<{ id: string; fullName: string }>;
  feedback: Array<{
    id: string;
    authorId: string;
    authorName: string;
    rating: number;
    recommendation: Recommendation;
    notes: string;
  }>;
}

interface StaffMember {
  id: string;
  fullName: string;
  roleCode: string;
}

interface InterviewStageApp {
  id: string;
  candidateName: string;
  jobTitle: string;
}

const ivStatusTone: Record<InterviewStatus, BadgeTone> = {
  SCHEDULED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function HrInterviewsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState<'week' | 'month' | 'list'>('list');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<InterviewRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<InterviewRow | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<InterviewRow | null>(null);
  const [shareTarget, setShareTarget] = useState<InterviewRow | null>(null);
  const [shareToggle, setShareToggle] = useState(false);
  const [sharedSummaryDraft, setSharedSummaryDraft] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  // Form states
  const [appId, setAppId] = useState('');
  const [title, setTitle] = useState('Technical Interview');
  const [ivType, setIvType] = useState<InterviewType>('VIDEO');
  const [startsAtLocal, setStartsAtLocal] = useState(() => {
    const d = addDays(new Date(), 1);
    d.setHours(11, 0, 0, 0);
    return toLocalInput(d.toISOString());
  });
  const [durationMins, setDurationMins] = useState('45');
  const [locationOrLink, setLocationOrLink] = useState('https://meet.example.com/ats-interview');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [cancelReason, setCancelReason] = useState('');
  const [rating, setRating] = useState('4');
  const [recommendation, setRecommendation] = useState<Recommendation>('YES');
  const [notes, setNotes] = useState('');

  const interviewsQuery = useQuery({
    queryKey: ['hr', 'interviews'],
    queryFn: () => apiRequest<PaginatedResponse<InterviewRow>>('/api/interviews?pageSize=100'),
  });

  const staffQuery = useQuery({
    queryKey: ['hr', 'staff'],
    queryFn: () => apiRequest<{ data: StaffMember[] }>('/api/staff'),
  });

  const interviewAppsQuery = useQuery({
    queryKey: ['hr', 'apps', 'INTERVIEW'],
    queryFn: () =>
      apiRequest<PaginatedResponse<InterviewStageApp>>('/api/applications?status=INTERVIEW&pageSize=100'),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const start = new Date(startsAtLocal);
      const end = new Date(start.getTime() + Number(durationMins) * 60 * 1000);
      return apiRequest('/api/interviews', {
        method: 'POST',
        body: JSON.stringify({
          applicationId: appId,
          title,
          type: ivType,
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
          locationOrLink,
          participantIds,
        }),
      });
    },
    onSuccess: async () => {
      setActionError(null);
      setScheduleOpen(false);
      showToast('Interview scheduled');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'dashboard'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not schedule interview.');
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: () => {
      const start = new Date(startsAtLocal);
      const end = new Date(start.getTime() + Number(durationMins) * 60 * 1000);
      return apiRequest(`/api/interviews/${rescheduleTarget!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          locationOrLink,
        }),
      });
    },
    onSuccess: async () => {
      setActionError(null);
      setRescheduleTarget(null);
      showToast('Interview rescheduled');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not reschedule.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/interviews/${cancelTarget!.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      }),
    onSuccess: async () => {
      setActionError(null);
      setCancelTarget(null);
      setCancelReason('');
      showToast('Interview cancelled');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not cancel interview.');
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/interviews/${id}/complete`, { method: 'POST' }),
    onSuccess: async () => {
      setActionError(null);
      showToast('Interview marked completed');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not complete interview.');
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/interviews/${feedbackTarget!.id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({
          rating: Number(rating),
          recommendation,
          notes,
        }),
      }),
    onSuccess: async () => {
      setActionError(null);
      setFeedbackTarget(null);
      setNotes('');
      showToast('Interview feedback submitted');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'dashboard'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not submit feedback.');
    },
  });

  const shareSummaryMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/interviews/${shareTarget!.id}/shared-summary`, {
        method: 'PATCH',
        body: JSON.stringify({
          shareWithCandidate: shareToggle,
          summary: sharedSummaryDraft.trim() || undefined,
        }),
      }),
    onSuccess: async () => {
      setActionError(null);
      setShareTarget(null);
      showToast(shareToggle ? 'Candidate summary shared' : 'Candidate summary hidden');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiClientError ? err.message : 'Could not update candidate summary.',
      );
    },
  });

  const interviews = interviewsQuery.data?.data ?? [];

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [cursorDate]);

  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  const [proposeSignal, setProposeSignal] = useState(0);

  const openScheduleModal = () => {
    setActionError(null);
    const firstApp = interviewAppsQuery.data?.data[0];
    if (firstApp && !appId) setAppId(firstApp.id);
    if (user && participantIds.length === 0) setParticipantIds([user.id]);
    setScheduleOpen(true);
  };

  return (
    <StaffShell
      title="Interviews"
      fullWidth
      primaryAction={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={view === 'week' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setView('week')}
          >
            Week
          </Button>
          <Button
            variant={view === 'month' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setView('month')}
          >
            Month
          </Button>
          <Button
            variant={view === 'list' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setView('list')}
          >
            List
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setProposeSignal((n) => n + 1)}
          >
            {t('slots.hrProposeButton')}
          </Button>
          <Button variant="primary" size="sm" onClick={openScheduleModal}>
            Schedule interview
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {actionError && <ErrorState message={actionError} />}
        {interviewsQuery.isLoading && <TableSkeleton rows={5} />}
        {interviewsQuery.isError && (
          <ErrorState
            message="Could not load interviews."
            onRetry={() => interviewsQuery.refetch()}
          />
        )}

        <HrSlotProposalsSection
          openSignal={proposeSignal}
          initialApplicationId={searchParams.get('proposeAppId')}
          onConfirmedInterviewChanged={() => {
            void interviewsQuery.refetch();
          }}
        />

        {view !== 'list' && (
          <div className="saas-card flex items-center justify-between px-4 py-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setCursorDate((d) => (view === 'week' ? subWeeks(d, 1) : subMonths(d, 1)))
              }
            >
              Previous
            </Button>
            <p className="text-[14px] font-semibold text-[var(--color-text)]">
              {view === 'week'
                ? `${format(weekDays[0]!, 'd MMM')} – ${format(weekDays[6]!, 'd MMM yyyy')}`
                : format(cursorDate, 'MMMM yyyy')}
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setCursorDate((d) => (view === 'week' ? addWeeks(d, 1) : addMonths(d, 1)))
              }
            >
              Next
            </Button>
          </div>
        )}

        {interviewsQuery.data && view === 'week' && (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
            {weekDays.map((day) => {
              const dayItems = interviews.filter((iv) => isSameDay(new Date(iv.startsAt), day));
              return (
                <div
                  key={day.toISOString()}
                  className="saas-card min-h-[160px] p-3 space-y-2"
                >
                  <p className="border-b border-[var(--color-border)] pb-1 text-[12px] font-semibold text-[var(--color-text)]">
                    {format(day, 'EEE d MMM')}
                  </p>
                  {dayItems.length === 0 ? (
                    <p className="text-[12px] text-[var(--color-text-muted)]">No interviews</p>
                  ) : (
                    dayItems.map((iv) => (
                      <div
                        key={iv.id}
                        className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 text-[12px] space-y-1"
                      >
                        <p className="font-medium text-[var(--color-text)] truncate">
                          {iv.candidateName}
                        </p>
                        <p className="text-[var(--color-text-muted)] tabular-nums">
                          {format(new Date(iv.startsAt), 'HH:mm')} · {iv.type}
                        </p>
                        <Badge tone={ivStatusTone[iv.status]}>{iv.status}</Badge>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        )}

        {interviewsQuery.data && view === 'month' && (
          <div className="grid grid-cols-7 gap-1.5">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div
                key={d}
                className="px-2 py-1 text-[11px] font-semibold uppercase text-[var(--color-text-muted)]"
              >
                {d}
              </div>
            ))}
            {monthDays.map((day) => {
              const dayItems = interviews.filter((iv) => isSameDay(new Date(iv.startsAt), day));
              const inMonth = isSameMonth(day, cursorDate);
              return (
                <div
                  key={day.toISOString()}
                  className={`min-h-[100px] rounded-[12px] border border-[var(--color-border)] p-2 space-y-1 ${
                    inMonth ? 'bg-[var(--color-surface)]' : 'bg-[var(--color-sunken)] opacity-60'
                  }`}
                >
                  <p className="text-[12px] font-medium text-[var(--color-text)] tabular-nums">
                    {format(day, 'd')}
                  </p>
                  {dayItems.slice(0, 3).map((iv) => (
                    <Link
                      key={iv.id}
                      to={`/hr/applications/${iv.applicationId}`}
                      className="block truncate rounded-[6px] bg-[var(--color-info-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--color-info)]"
                    >
                      {format(new Date(iv.startsAt), 'HH:mm')} {iv.candidateName}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {interviewsQuery.data && view === 'list' && (
          <>
            {interviews.length === 0 ? (
              <EmptyState
                illustration="calendar"
                message="No interviews scheduled yet."
                action={
                  <Button variant="secondary" size="sm" onClick={openScheduleModal}>
                    Schedule interview
                  </Button>
                }
              />
            ) : (
              <Table
                data={interviews}
                rowKey={(r) => r.id}
                columns={[
                  {
                    key: 'candidate',
                    header: 'Candidate',
                    render: (r) => (
                      <div>
                        <Link
                          to={`/hr/applications/${r.applicationId}`}
                          className="font-medium text-[var(--color-text)] hover:text-[var(--color-accent)]"
                        >
                          {r.candidateName}
                        </Link>
                        <p className="text-[12px] text-[var(--color-text-muted)]">{r.jobTitle}</p>
                      </div>
                    ),
                  },
                  { key: 'title', header: 'Interview', render: (r) => `${r.title} (${r.type})` },
                  {
                    key: 'when',
                    header: 'Time',
                    render: (r) => (
                      <span className="tabular-nums text-[13px]">
                        {new Date(r.startsAt).toLocaleString('en-IN')} ({r.timeZone})
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (r) => <Badge tone={ivStatusTone[r.status]}>{r.status}</Badge>,
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    align: 'right',
                    render: (r) => {
                      const canComplete =
                        r.status === 'SCHEDULED' && new Date(r.startsAt).getTime() <= Date.now();
                      const isAssigned = user && r.participants.some((p) => p.id === user.id);
                      const hasMyFeedback =
                        user && r.feedback.some((f) => f.authorId === user.id);
                      return (
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {r.status === 'SCHEDULED' && (
                            <>
                              <a
                                href={`/api/interviews/${r.id}/ics`}
                                className="inline-flex min-h-[32px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                              >
                                Download .ics
                              </a>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setStartsAtLocal(toLocalInput(r.startsAt));
                                  setLocationOrLink(r.locationOrLink);
                                  setRescheduleTarget(r);
                                }}
                              >
                                Reschedule
                              </Button>
                              {canComplete && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => completeMutation.mutate(r.id)}
                                >
                                  Complete
                                </Button>
                              )}
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setCancelTarget(r)}
                              >
                                Cancel
                              </Button>
                            </>
                          )}
                          {r.status === 'COMPLETED' && isAssigned && !hasMyFeedback && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setFeedbackTarget(r)}
                            >
                              Add feedback
                            </Button>
                          )}
                          {r.status === 'COMPLETED' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setActionError(null);
                                setShareToggle(Boolean(r.shareSummaryWithCandidate));
                                setSharedSummaryDraft(r.sharedSummary ?? '');
                                setShareTarget(r);
                              }}
                            >
                              {r.shareSummaryWithCandidate ? 'Edit shared summary' : 'Candidate summary'}
                            </Button>
                          )}
                        </div>
                      );
                    },
                  },
                ]}
              />
            )}
          </>
        )}
      </div>

      {/* Schedule Modal */}
      <Dialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        title="Schedule interview"
        description="Only applications in Interview stage can be scheduled."
      >
        <div className="space-y-3">
          {actionError && <ErrorState message={actionError} />}
          <Select
            label="Application"
            value={appId}
            onValueChange={setAppId}
            options={
              interviewAppsQuery.data?.data.map((a) => ({
                value: a.id,
                label: `${a.candidateName} — ${a.jobTitle}`,
              })) ?? []
            }
          />
          <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Type"
              value={ivType}
              onValueChange={(v) => setIvType(v as InterviewType)}
              options={[
                { value: 'VIDEO', label: 'Video' },
                { value: 'PHONE', label: 'Phone' },
                { value: 'ONSITE', label: 'Onsite' },
              ]}
            />
            <Input
              label="Duration (minutes)"
              type="number"
              min={15}
              value={durationMins}
              onChange={(e) => setDurationMins(e.target.value)}
            />
          </div>
          <DateTimeField
            label="Start date & time"
            value={startsAtLocal}
            onChange={setStartsAtLocal}
          />
          <Input
            label={ivType === 'VIDEO' ? 'Meeting link' : 'Location / phone details'}
            value={locationOrLink}
            onChange={(e) => setLocationOrLink(e.target.value)}
          />
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-[var(--color-text)]">Participants</p>
            <div className="max-h-32 space-y-1 overflow-y-auto rounded-[6px] border border-[var(--color-border)] p-2">
              {staffQuery.data?.data.map((s) => (
                <Checkbox
                  key={s.id}
                  label={`${s.fullName} (${s.roleCode})`}
                  checked={participantIds.includes(s.id)}
                  onCheckedChange={(checked) => {
                    setParticipantIds((prev) =>
                      checked ? [...prev, s.id] : prev.filter((id) => id !== s.id),
                    );
                  }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setScheduleOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!appId || participantIds.length === 0}
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Schedule interview
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Reschedule Modal */}
      <Dialog
        open={rescheduleTarget !== null}
        onOpenChange={(open) => !open && setRescheduleTarget(null)}
        title={`Reschedule interview for ${rescheduleTarget?.candidateName ?? ''}`}
      >
        <div className="space-y-3">
          <DateTimeField
            label="New start date & time"
            value={startsAtLocal}
            onChange={setStartsAtLocal}
          />
          <Input
            label="Meeting link or location"
            value={locationOrLink}
            onChange={(e) => setLocationOrLink(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setRescheduleTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={rescheduleMutation.isPending}
              onClick={() => rescheduleMutation.mutate()}
            >
              Save schedule
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Cancel Modal */}
      <Dialog
        open={cancelTarget !== null}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title={`Cancel interview for ${cancelTarget?.candidateName ?? ''}`}
        description="Cancelling notifies the candidate and participants."
      >
        <div className="space-y-3">
          <Textarea
            label="Cancellation reason"
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setCancelTarget(null)}>
              Back
            </Button>
            <Button
              variant="danger"
              disabled={cancelReason.trim().length < 3}
              loading={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              Cancel interview
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Candidate-safe Summary Modal */}
      <Dialog
        open={shareTarget !== null}
        onOpenChange={(open) => !open && setShareTarget(null)}
        title={`Candidate summary for ${shareTarget?.candidateName ?? ''}`}
        description="Internal panelist ratings and private notes remain hidden from the candidate."
      >
        <div className="space-y-3">
          {actionError && <ErrorState message={actionError} />}
          <Checkbox
            label="Share a short summary with the candidate"
            checked={shareToggle}
            onCheckedChange={setShareToggle}
          />
          <Textarea
            label="Short respectful summary (visible only when toggled on)"
            rows={4}
            value={sharedSummaryDraft}
            onChange={(e) => setSharedSummaryDraft(e.target.value)}
            placeholder="e.g. Thank you for walking through your API error handling design. Next stage updates follow shortly."
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setShareTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={shareToggle && sharedSummaryDraft.trim().length < 5}
              loading={shareSummaryMutation.isPending}
              onClick={() => shareSummaryMutation.mutate()}
            >
              Save visibility
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Feedback Modal */}
      <Dialog
        open={feedbackTarget !== null}
        onOpenChange={(open) => !open && setFeedbackTarget(null)}
        title={`Interview feedback for ${feedbackTarget?.candidateName ?? ''}`}
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Rating (1 to 5)"
              value={rating}
              onValueChange={setRating}
              options={[
                { value: '5', label: '5 - Exceptional' },
                { value: '4', label: '4 - Strong' },
                { value: '3', label: '3 - Meets expectations' },
                { value: '2', label: '2 - Concerns' },
                { value: '1', label: '1 - Does not meet' },
              ]}
            />
            <Select
              label="Recommendation"
              value={recommendation}
              onValueChange={(v) => setRecommendation(v as Recommendation)}
              options={[
                { value: 'STRONG_YES', label: 'Strong yes' },
                { value: 'YES', label: 'Yes' },
                { value: 'NO', label: 'No' },
                { value: 'STRONG_NO', label: 'Strong no' },
              ]}
            />
          </div>
          <Textarea
            label="Notes"
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Strong SQL modeling and clear architecture explanations"
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setFeedbackTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={notes.trim().length < 5}
              loading={feedbackMutation.isPending}
              onClick={() => feedbackMutation.mutate()}
            >
              Submit feedback
            </Button>
          </div>
        </div>
      </Dialog>
    </StaffShell>
  );
}

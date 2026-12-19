import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Clock, Globe, MapPin, Users } from 'lucide-react';
import type { InterviewSlotBatchStatus, InterviewSlotOptionStatus, InterviewType } from '@ats/shared';
import { apiRequest } from '../lib/api';
import {
  detectViewerTimeZone,
  formatDateTimeWithZone,
  formatSlotInterval,
} from '../lib/dateTime';
import { useLanguage } from '../context/LanguageContext';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  TableSkeleton,
  Textarea,
  useToast,
  type BadgeTone,
} from './ui';

export interface CandidateSlotOptionItem {
  id: string;
  startsAt: string;
  endsAt: string;
  status: InterviewSlotOptionStatus;
  chosenAt: string | null;
}

export interface CandidateSlotBatchItem {
  id: string;
  applicationId: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  title: string;
  type: InterviewType;
  timeZone: string;
  locationOrLink: string;
  status: InterviewSlotBatchStatus;
  expiresAt: string;
  candidateNote: string | null;
  confirmedInterviewId: string | null;
  createdAt: string;
  interviewers: Array<{ fullName: string; roleLabel: string }>;
  options: CandidateSlotOptionItem[];
}

const batchToneMap: Record<InterviewSlotBatchStatus, BadgeTone> = {
  OPEN: 'accent',
  CONFIRMED: 'success',
  NEW_TIMES_REQUESTED: 'info',
  EXPIRED: 'warning',
  CANCELLED: 'neutral',
};

const optionToneMap: Record<InterviewSlotOptionStatus, BadgeTone> = {
  AVAILABLE: 'accent',
  SELECTED: 'success',
  EXPIRED: 'warning',
  CANCELLED: 'neutral',
};

export interface CandidateSlotProposalsSectionProps {
  onSlotConfirmed: () => void;
}

export function CandidateSlotProposalsSection({
  onSlotConfirmed,
}: CandidateSlotProposalsSectionProps) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const viewerTz = detectViewerTimeZone();

  const [requestingBatchId, setRequestingBatchId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);

  const slotsQuery = useQuery({
    queryKey: ['me', 'interview-slots'],
    queryFn: () => apiRequest<{ data: CandidateSlotBatchItem[] }>('/api/me/interview-slots'),
  });

  const chooseMutation = useMutation({
    mutationFn: ({ batchId, slotId }: { batchId: string; slotId: string }) =>
      apiRequest(`/api/me/interview-slots/${batchId}/choose`, {
        method: 'POST',
        body: JSON.stringify({ slotId }),
      }),
    onSuccess: async () => {
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me', 'interview-slots'] }),
        queryClient.invalidateQueries({ queryKey: ['me', 'interviews'] }),
        queryClient.invalidateQueries({ queryKey: ['in-app-notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
      onSlotConfirmed();
      showToast(t('slots.confirmedSuccess'), 'success');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : t('slots.loadError'));
      void queryClient.invalidateQueries({ queryKey: ['me', 'interview-slots'] });
    },
  });

  const requestNewMutation = useMutation({
    mutationFn: ({ batchId, note }: { batchId: string; note: string }) =>
      apiRequest(`/api/me/interview-slots/${batchId}/request-new-times`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      }),
    onSuccess: async () => {
      setActionError(null);
      setRequestingBatchId(null);
      setNoteDraft('');
      setNoteError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me', 'interview-slots'] }),
        queryClient.invalidateQueries({ queryKey: ['in-app-notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
      showToast(t('slots.requestSentSuccess'), 'info');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : t('slots.loadError'));
      void queryClient.invalidateQueries({ queryKey: ['me', 'interview-slots'] });
    },
  });

  const getBatchStatusLabel = (status: InterviewSlotBatchStatus): string => {
    switch (status) {
      case 'OPEN':
        return t('slots.statusOpen');
      case 'CONFIRMED':
        return t('slots.statusConfirmed');
      case 'NEW_TIMES_REQUESTED':
        return t('slots.statusNewTimes');
      case 'EXPIRED':
        return t('slots.statusExpired');
      case 'CANCELLED':
        return t('slots.statusCancelled');
    }
  };

  const getOptionStatusLabel = (status: InterviewSlotOptionStatus): string => {
    switch (status) {
      case 'AVAILABLE':
        return t('slots.optionAvailable');
      case 'SELECTED':
        return t('slots.optionSelected');
      case 'EXPIRED':
        return t('slots.optionExpired');
      case 'CANCELLED':
        return t('slots.optionCancelled');
    }
  };

  const handleSendRequest = (batchId: string) => {
    const trimmed = noteDraft.trim();
    if (trimmed.length < 5) {
      setNoteError(t('slots.requestNoteError'));
      noteTextareaRef.current?.focus();
      return;
    }
    setNoteError(null);
    requestNewMutation.mutate({ batchId, note: trimmed });
  };

  const batches = slotsQuery.data?.data ?? [];

  return (
    <section
      data-testid="candidate-slot-proposals"
      aria-labelledby="candidate-slots-heading"
      className="space-y-3"
    >
      <div>
        <h2
          id="candidate-slots-heading"
          className="text-[16px] font-semibold text-[var(--color-text)]"
        >
          {t('slots.candidateSectionTitle')} ({batches.length})
        </h2>
        <p className="mt-0.5 text-[13px] text-[var(--color-text-muted)]">
          {t('slots.candidateSectionSub')}
        </p>
      </div>

      {actionError && <ErrorState message={actionError} />}
      {slotsQuery.isLoading && <TableSkeleton rows={2} />}
      {slotsQuery.isError && (
        <ErrorState
          message={t('slots.loadError')}
          onRetry={() => slotsQuery.refetch()}
        />
      )}

      {!slotsQuery.isLoading && !slotsQuery.isError && batches.length === 0 && (
        <EmptyState illustration="calendar" message={t('slots.emptyTitle')} />
      )}

      {batches.length > 0 && (
        <div className="space-y-4">
          {batches.map((batch) => {
            const isOpen = batch.status === 'OPEN';
            const showDifferentLocalTz = viewerTz !== batch.timeZone;
            const isRequestingThis = requestingBatchId === batch.id;

            return (
              <article
                key={batch.id}
                data-testid="candidate-slot-batch"
                className="saas-card p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[var(--color-text)]">
                      {batch.title}
                    </h3>
                    <p className="text-[13px] text-[var(--color-text-muted)]">
                      {batch.jobTitle} · {batch.companyName} · {batch.type}
                    </p>
                  </div>
                  <Badge tone={batchToneMap[batch.status]}>
                    {getBatchStatusLabel(batch.status)}
                  </Badge>
                </div>

                <div className="grid gap-2 text-[12px] text-[var(--color-text-muted)] sm:grid-cols-2">
                  <div className="flex items-start gap-2">
                    <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-medium text-[var(--color-text)]">
                        {t('slots.interviewerTz')}:
                      </strong>{' '}
                      {batch.timeZone}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">
                      <strong className="font-medium text-[var(--color-text)]">
                        {t('slots.expiresAt')}:
                      </strong>{' '}
                      {formatDateTimeWithZone(batch.expiresAt, batch.timeZone, lang)}
                      {showDifferentLocalTz && (
                        <span className="block">
                          {t('slots.yourLocalTime')}:{' '}
                          {formatDateTimeWithZone(batch.expiresAt, viewerTz, lang)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-medium text-[var(--color-text)]">
                        {t('slots.interviewers')}:
                      </strong>{' '}
                      {batch.interviewers
                        .map((p) => `${p.fullName} (${p.roleLabel})`)
                        .join(', ')}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="break-all">
                      <strong className="font-medium text-[var(--color-text)]">
                        {t('slots.locationLabel')}:
                      </strong>{' '}
                      {batch.locationOrLink}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {batch.options.map((opt) => {
                    const isChoosingThis =
                      chooseMutation.isPending &&
                      chooseMutation.variables?.slotId === opt.id;

                    return (
                      <div
                        key={opt.id}
                        data-testid="candidate-slot-option"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3.5 py-2.5"
                      >
                        <div className="space-y-0.5">
                          <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--color-text)] tabular-nums">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                            <span>{formatSlotInterval(opt.startsAt, opt.endsAt, batch.timeZone, lang)}</span>
                          </p>
                          {showDifferentLocalTz && (
                            <p className="pl-5 text-[12px] text-[var(--color-text-muted)] tabular-nums">
                              {t('slots.yourLocalTime')}:{' '}
                              {formatSlotInterval(opt.startsAt, opt.endsAt, viewerTz, lang)}
                            </p>
                          )}
                        </div>
                        {isOpen && opt.status === 'AVAILABLE' ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            className="min-h-[44px] sm:min-h-[36px]"
                            disabled={chooseMutation.isPending}
                            loading={isChoosingThis}
                            onClick={() =>
                              chooseMutation.mutate({ batchId: batch.id, slotId: opt.id })
                            }
                          >
                            {isChoosingThis ? t('slots.choosingButton') : t('slots.chooseButton')}
                          </Button>
                        ) : (
                          <Badge tone={optionToneMap[opt.status]}>
                            {getOptionStatusLabel(opt.status)}
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>

                {batch.status === 'NEW_TIMES_REQUESTED' && batch.candidateNote && (
                  <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 text-[13px] text-[var(--color-text)]">
                    <span className="font-medium">{t('slots.yourNoteLabel')}: </span>
                    <span>{batch.candidateNote}</span>
                  </div>
                )}

                {isOpen && (
                  <div className="border-t border-[var(--color-border)] pt-3">
                    {!isRequestingThis ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="min-h-[44px] sm:min-h-[36px]"
                        onClick={() => {
                          setActionError(null);
                          setNoteError(null);
                          setNoteDraft('');
                          setRequestingBatchId(batch.id);
                        }}
                      >
                        {t('slots.requestNewToggle')}
                      </Button>
                    ) : (
                      <div className="space-y-3">
                        <Textarea
                          ref={noteTextareaRef}
                          rows={3}
                          label={t('slots.requestNoteLabel')}
                          placeholder={t('slots.requestNotePlaceholder')}
                          value={noteDraft}
                          error={noteError ?? undefined}
                          onChange={(e) => {
                            setNoteDraft(e.target.value);
                            if (noteError && e.target.value.trim().length >= 5) {
                              setNoteError(null);
                            }
                          }}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            className="min-h-[44px] sm:min-h-[36px]"
                            loading={requestNewMutation.isPending}
                            onClick={() => handleSendRequest(batch.id)}
                          >
                            {t('slots.sendRequestButton')}
                          </Button>
                          <Button
                            type="button"
                            variant="quiet"
                            size="sm"
                            className="min-h-[44px] sm:min-h-[36px]"
                            onClick={() => {
                              setRequestingBatchId(null);
                              setNoteError(null);
                            }}
                          >
                            {t('slots.cancelRequestButton')}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

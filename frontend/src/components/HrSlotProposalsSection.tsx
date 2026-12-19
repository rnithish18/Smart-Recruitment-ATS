import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import type {
  InterviewSlotBatchStatus,
  InterviewSlotOptionStatus,
  InterviewType,
  PaginatedResponse,
} from '@ats/shared';
import { apiRequest } from '../lib/api';
import {
  addMinutesToIso,
  buildTimeZoneOptions,
  defaultDateTimeInputForZone,
  detectViewerTimeZone,
  formatDateTimeWithZone,
  formatSlotInterval,
  zonedLocalInputToUtcIso,
} from '../lib/dateTime';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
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
  TableSkeleton,
  useToast,
  type BadgeTone,
} from './ui';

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

export interface CompanySlotBatchItem {
  id: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  title: string;
  type: InterviewType;
  timeZone: string;
  locationOrLink: string;
  status: InterviewSlotBatchStatus;
  expiresAt: string;
  candidateNote: string | null;
  confirmedInterviewId: string | null;
  createdAt: string;
  participants: StaffMember[];
  options: Array<{
    id: string;
    startsAt: string;
    endsAt: string;
    status: InterviewSlotOptionStatus;
    chosenAt: string | null;
  }>;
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

export interface HrSlotProposalsSectionProps {
  openSignal: number;
  initialApplicationId?: string | null;
  onConfirmedInterviewChanged: () => void;
}

export function HrSlotProposalsSection({
  openSignal,
  initialApplicationId,
  onConfirmedInterviewChanged,
}: HrSlotProposalsSectionProps) {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const viewerTz = detectViewerTimeZone();
  const timeZoneOptions = buildTimeZoneOptions();

  const [createOpen, setCreateOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CompanySlotBatchItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [applicationId, setApplicationId] = useState('');
  const [title, setTitle] = useState('Technical round');
  const [type, setType] = useState<InterviewType>('VIDEO');
  const [timeZone, setTimeZone] = useState(viewerTz);
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [locationOrLink, setLocationOrLink] = useState('https://meet.tidewell.example.com/interview');
  const [expiresAtLocal, setExpiresAtLocal] = useState(() =>
    defaultDateTimeInputForZone(3, 18, viewerTz),
  );
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [slotStarts, setSlotStarts] = useState<string[]>(() => [
    defaultDateTimeInputForZone(5, 10, viewerTz),
    defaultDateTimeInputForZone(6, 14, viewerTz),
  ]);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const locationInputRef = useRef<HTMLInputElement>(null);
  const lastHandledSignalRef = useRef(0);
  const handledUrlAppRef = useRef(false);

  const batchesQuery = useQuery({
    queryKey: ['hr', 'interview-slots'],
    queryFn: () => apiRequest<{ data: CompanySlotBatchItem[] }>('/api/interview-slots'),
  });

  const staffQuery = useQuery({
    queryKey: ['hr', 'staff-list'],
    queryFn: () => apiRequest<{ data: StaffMember[] }>('/api/staff'),
  });

  const interviewAppsQuery = useQuery({
    queryKey: ['hr', 'applications-for-interviews'],
    queryFn: () =>
      apiRequest<PaginatedResponse<InterviewStageApp>>('/api/applications?status=INTERVIEW&pageSize=100'),
  });

  const resetDefaultsForOpen = (prefill?: Partial<CompanySlotBatchItem>) => {
    const tz = prefill?.timeZone || viewerTz;
    const apps = interviewAppsQuery.data?.data ?? [];
    setFormError(null);
    setApplicationId(prefill?.applicationId || initialApplicationId || apps[0]?.id || '');
    setTitle(prefill?.title || 'Technical round');
    setType(prefill?.type || 'VIDEO');
    setTimeZone(tz);
    setDurationMinutes('60');
    setLocationOrLink(prefill?.locationOrLink || 'https://meet.tidewell.example.com/interview');
    setExpiresAtLocal(defaultDateTimeInputForZone(3, 18, tz));
    setParticipantIds(
      prefill?.participants?.length
        ? prefill.participants.map((p) => p.id)
        : user
          ? [user.id]
          : [],
    );
    setSlotStarts([
      defaultDateTimeInputForZone(5, 10, tz),
      defaultDateTimeInputForZone(6, 14, tz),
    ]);
    setCreateOpen(true);
  };

  useEffect(() => {
    if (openSignal > 0 && openSignal !== lastHandledSignalRef.current) {
      lastHandledSignalRef.current = openSignal;
      resetDefaultsForOpen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  useEffect(() => {
    if (
      initialApplicationId &&
      !handledUrlAppRef.current &&
      interviewAppsQuery.data
    ) {
      handledUrlAppRef.current = true;
      resetDefaultsForOpen({ applicationId: initialApplicationId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialApplicationId, interviewAppsQuery.data]);

  const createMutation = useMutation({
    mutationFn: (payload: {
      applicationId: string;
      title: string;
      type: InterviewType;
      timeZone: string;
      locationOrLink: string;
      participantIds: string[];
      expiresAt: string;
      slots: Array<{ startsAt: string; endsAt: string }>;
    }) =>
      apiRequest<{ batch: CompanySlotBatchItem }>('/api/interview-slots', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      setFormError(null);
      setActionError(null);
      setCreateOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr', 'interview-slots'] }),
        queryClient.invalidateQueries({ queryKey: ['in-app-notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
      showToast(t('slots.hrProposedSuccess'), 'success');
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : t('slots.hrLoadError'));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (batchId: string) =>
      apiRequest(`/api/interview-slots/${batchId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: async () => {
      setActionError(null);
      setCancelTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'interview-slots'] });
      onConfirmedInterviewChanged();
      showToast(t('slots.hrCancelledSuccess'), 'info');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : t('slots.hrLoadError'));
      setCancelTarget(null);
    },
  });

  const handleSubmit = () => {
    setFormError(null);
    if (!applicationId) {
      setFormError(t('slots.hrFormNoApp'));
      return;
    }
    if (title.trim().length < 2) {
      setFormError(t('slots.hrFormInvalidTitle'));
      titleInputRef.current?.focus();
      return;
    }
    if (locationOrLink.trim().length < 2) {
      setFormError(t('slots.hrFormInvalidLocation'));
      locationInputRef.current?.focus();
      return;
    }
    if (participantIds.length === 0) {
      setFormError(t('slots.hrFormNoPanelist'));
      return;
    }
    const expiryIso = zonedLocalInputToUtcIso(expiresAtLocal, timeZone);
    if (!expiryIso) {
      setFormError(t('slots.hrFormInvalidExpiry'));
      return;
    }
    if (slotStarts.length < 2 || slotStarts.length > 5) {
      setFormError(t('slots.hrFormNoSlots'));
      return;
    }

    const dur = Number(durationMinutes) || 60;
    const convertedSlots: Array<{ startsAt: string; endsAt: string }> = [];
    for (const raw of slotStarts) {
      const startIso = zonedLocalInputToUtcIso(raw, timeZone);
      if (!startIso) {
        setFormError(t('slots.hrFormNoSlots'));
        return;
      }
      convertedSlots.push({
        startsAt: startIso,
        endsAt: addMinutesToIso(startIso, dur),
      });
    }

    createMutation.mutate({
      applicationId,
      title: title.trim(),
      type,
      timeZone,
      locationOrLink: locationOrLink.trim(),
      participantIds,
      expiresAt: expiryIso,
      slots: convertedSlots,
    });
  };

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

  const batches = batchesQuery.data?.data ?? [];
  const apps = interviewAppsQuery.data?.data ?? [];

  return (
    <section
      data-testid="hr-slot-proposals"
      aria-labelledby="hr-slots-heading"
      className="saas-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="hr-slots-heading"
            className="text-[16px] font-semibold text-[var(--color-text)]"
          >
            {t('slots.hrSectionTitle')} ({batches.length})
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--color-text-muted)]">
            {t('slots.hrSectionSub')}
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="min-h-[44px] sm:min-h-[36px]"
          onClick={() => resetDefaultsForOpen()}
        >
          {t('slots.hrProposeButton')}
        </Button>
      </div>

      {actionError && <ErrorState message={actionError} />}
      {batchesQuery.isLoading && <TableSkeleton rows={2} />}
      {batchesQuery.isError && (
        <ErrorState
          message={t('slots.hrLoadError')}
          onRetry={() => batchesQuery.refetch()}
        />
      )}

      {!batchesQuery.isLoading && !batchesQuery.isError && batches.length === 0 && (
        <EmptyState illustration="calendar" message={t('slots.hrEmpty')} />
      )}

      {batches.length > 0 && (
        <div className="space-y-3">
          {batches.map((batch) => {
            const showDifferentLocalTz = viewerTz !== batch.timeZone;
            return (
              <article
                key={batch.id}
                data-testid="hr-slot-batch"
                className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--color-text)]">
                      {batch.title} — {batch.candidateName}
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {batch.jobTitle} · {batch.type} · {batch.timeZone}
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                      {t('slots.expiresAt')}: {formatDateTimeWithZone(batch.expiresAt, batch.timeZone, lang)}
                      {showDifferentLocalTz
                        ? ` (${t('slots.yourLocalTime')}: ${formatDateTimeWithZone(batch.expiresAt, viewerTz, lang)})`
                        : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={batchToneMap[batch.status]}>
                      {getBatchStatusLabel(batch.status)}
                    </Badge>
                    {batch.status === 'OPEN' && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        className="min-h-[44px] sm:min-h-[34px]"
                        onClick={() => setCancelTarget(batch)}
                      >
                        {t('slots.hrCancelProposal')}
                      </Button>
                    )}
                    {(batch.status === 'NEW_TIMES_REQUESTED' ||
                      batch.status === 'EXPIRED' ||
                      batch.status === 'CANCELLED') && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="min-h-[44px] sm:min-h-[34px]"
                        onClick={() => resetDefaultsForOpen(batch)}
                      >
                        {t('slots.hrProposeReplacement')}
                      </Button>
                    )}
                  </div>
                </div>

                {batch.candidateNote && (
                  <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-[13px] text-[var(--color-text)]">
                    <span className="font-medium">{t('slots.hrCandidateNote')}: </span>
                    <span>{batch.candidateNote}</span>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  {batch.options.map((opt) => (
                    <div
                      key={opt.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-[12px]"
                    >
                      <div className="space-y-0.5">
                        <span className="block font-medium text-[var(--color-text)] tabular-nums">
                          {formatSlotInterval(opt.startsAt, opt.endsAt, batch.timeZone, lang)}
                        </span>
                        {showDifferentLocalTz && (
                          <span className="block text-[11px] text-[var(--color-text-muted)] tabular-nums">
                            {t('slots.yourLocalTime')}:{' '}
                            {formatSlotInterval(opt.startsAt, opt.endsAt, viewerTz, lang)}
                          </span>
                        )}
                      </div>
                      <Badge tone={optionToneMap[opt.status]}>
                        {getOptionStatusLabel(opt.status)}
                      </Badge>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Propose 2 to 5 slots Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setFormError(null);
        }}
        title={t('slots.hrDialogTitle')}
        description={t('slots.hrDialogDesc')}
      >
        <div className="max-h-[72vh] overflow-y-auto pr-1 space-y-4">
          {formError && <ErrorState message={formError} />}

          {apps.length === 0 ? (
            <ErrorState message={t('slots.hrNoInterviewApps')} />
          ) : (
            <Select
              label={t('slots.hrAppLabel')}
              value={applicationId}
              onValueChange={setApplicationId}
              options={apps.map((a) => ({
                value: a.id,
                label: `${a.candidateName} — ${a.jobTitle}`,
              }))}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              ref={titleInputRef}
              label={t('slots.hrTitleLabel')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Select
              label={t('slots.hrTypeLabel')}
              value={type}
              onValueChange={(v) => setType(v as InterviewType)}
              options={[
                { value: 'VIDEO', label: 'Video' },
                { value: 'PHONE', label: 'Phone' },
                { value: 'ONSITE', label: 'Onsite' },
              ]}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('slots.hrTimeZoneLabel')}
              value={timeZone}
              onValueChange={setTimeZone}
              options={timeZoneOptions}
            />
            <Select
              label={t('slots.hrDurationLabel')}
              value={durationMinutes}
              onValueChange={setDurationMinutes}
              options={[
                { value: '30', label: '30 minutes' },
                { value: '45', label: '45 minutes' },
                { value: '60', label: '60 minutes' },
                { value: '90', label: '90 minutes' },
              ]}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              ref={locationInputRef}
              label={t('slots.hrLocationLabel')}
              value={locationOrLink}
              onChange={(e) => setLocationOrLink(e.target.value)}
            />
            <DateTimeField
              label={t('slots.hrExpiryLabel')}
              value={expiresAtLocal}
              onChange={setExpiresAtLocal}
            />
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-medium text-[var(--color-text)]">
              {t('slots.hrPanelistsLabel')}
            </p>
            <div className="max-h-28 space-y-1 overflow-y-auto rounded-[10px] border border-[var(--color-border)] p-2">
              {(staffQuery.data?.data ?? []).map((member) => (
                <Checkbox
                  key={member.id}
                  label={`${member.fullName} (${member.roleCode})`}
                  checked={participantIds.includes(member.id)}
                  onCheckedChange={(checked) => {
                    setParticipantIds((prev) =>
                      checked
                        ? [...prev, member.id]
                        : prev.filter((id) => id !== member.id),
                    );
                  }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-[var(--color-text)]">
                {t('slots.hrOptionsLabel')}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-[36px]"
                disabled={slotStarts.length >= 5}
                onClick={() =>
                  setSlotStarts((prev) => [
                    ...prev,
                    defaultDateTimeInputForZone(5 + prev.length, 15, timeZone),
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                {t('slots.hrAddOption')}
              </Button>
            </div>

            {slotStarts.map((value, idx) => (
              <div key={idx} className="flex items-end gap-2">
                <div className="flex-1">
                  <DateTimeField
                    label={`${t('slots.hrOptionItemPrefix')} ${idx + 1} (${timeZone})`}
                    value={value}
                    onChange={(nextVal) =>
                      setSlotStarts((prev) =>
                        prev.map((item, i) => (i === idx ? nextVal : item)),
                      )
                    }
                  />
                </div>
                {slotStarts.length > 2 && (
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    className="min-h-[44px] sm:min-h-[36px]"
                    aria-label={`${t('slots.hrRemoveOption')} ${idx + 1}`}
                    onClick={() =>
                      setSlotStarts((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="quiet"
              className="min-h-[44px] sm:min-h-[36px]"
              onClick={() => setCreateOpen(false)}
            >
              {t('slots.cancelRequestButton')}
            </Button>
            <Button
              type="button"
              variant="primary"
              className="min-h-[44px] sm:min-h-[36px]"
              disabled={apps.length === 0}
              loading={createMutation.isPending}
              onClick={handleSubmit}
            >
              {t('slots.hrSendButton')}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Cancel confirmation dialog */}
      <Dialog
        open={cancelTarget !== null}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title={
          cancelTarget
            ? `${t('slots.hrConfirmCancelTitle')}: ${cancelTarget.title} (${cancelTarget.candidateName})`
            : t('slots.hrConfirmCancelTitle')
        }
        description={t('slots.hrConfirmCancelDesc')}
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="quiet"
            onClick={() => setCancelTarget(null)}
          >
            {t('slots.cancelRequestButton')}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={cancelMutation.isPending}
            onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
          >
            {t('slots.hrConfirmCancelButton')}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}

import React, { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ACTIVE_PIPELINE_STATUSES,
  BULK_APPLICATION_STAGE_TARGETS,
  MAX_BULK_APPLICATION_ITEMS,
  canTransitionStatus,
  getAllowedTransitions,
  REJECTION_REASON_LABELS,
  RejectionReasonCodeSchema,
  type ApplicationStatus,
  type BulkApplicationOutcome,
  type BulkApplicationResult,
  type BulkApplicationStageTarget,
  type PaginatedResponse,
  type RejectionReasonCode,
} from '@ats/shared';
import { MessageTemplatePickerDialog } from '../components/MessageTemplatePickerDialog';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  ErrorState,
  Pagination,
  PersonAvatar,
  Select,
  SidePanel,
  StageBadge,
  Table,
  TableSkeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface PipelineAppRow {
  id: string;
  jobId: string;
  jobTitle: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  status: ApplicationStatus;
  tags: string[];
  version: number;
  submittedAt: string;
  statusChangedAt: string;
  nextInterviewAt: string | null;
}

interface StaffJobOption {
  id: string;
  title: string;
}

interface CompareCandidateItem {
  applicationId: string;
  candidateId: string;
  fullName: string;
  headline: string | null;
  city: string | null;
  yearsExperience: number | null;
  skills: string[];
  jobTitle: string;
  department: string;
  status: ApplicationStatus;
  submittedAt: string;
  interviewCount: number;
  completedInterviewCount: number;
  feedback: Array<{
    interviewTitle: string;
    rating: number;
    recommendation: string;
    notes: string;
    authorName: string;
  }>;
}

const COLUMN_LABELS: Record<ApplicationStatus, string> = {
  APPLIED: 'Applied',
  SCREENING: 'Screening',
  INTERVIEW: 'Interview',
  SELECTED: 'Selected',
  OFFERED: 'Offered',
  HIRED: 'Hired',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

function daysInStage(isoDate: string): number {
  const diff = Date.now() - new Date(isoDate).getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

function DraggableCard({
  app,
  allowedTargets,
  selectedForCompare,
  compareDisabled,
  selectedForBulk,
  bulkDisabled,
  bulkSelectLabel,
  bulkSelectAriaPrefix,
  onToggleCompare,
  onToggleBulk,
  onOpenPanel,
  onMove,
}: {
  app: PipelineAppRow;
  allowedTargets: ApplicationStatus[];
  selectedForCompare: boolean;
  compareDisabled: boolean;
  selectedForBulk: boolean;
  bulkDisabled: boolean;
  bulkSelectLabel: string;
  bulkSelectAriaPrefix: string;
  onToggleCompare: (id: string) => void;
  onToggleBulk: (id: string) => void;
  onOpenPanel: (app: PipelineAppRow) => void;
  onMove: (app: PipelineAppRow, to: ApplicationStatus) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: app.id,
    data: { app },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={{
        ...(style ?? {}),
        boxShadow: 'var(--shadow-card)',
      }}
      className={`rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2 ${
        isDragging ? 'opacity-50' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenPanel(app)}
          className="flex items-center gap-2 text-left text-[14px] font-medium text-[var(--color-text)] hover:text-[var(--color-primary)] cursor-pointer"
        >
          <PersonAvatar name={app.candidateName} size="sm" />
          <span className="truncate">{app.candidateName}</span>
        </button>
        <button
          type="button"
          aria-label={`Drag ${app.candidateName}`}
          className="cursor-grab px-1 text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          {...listeners}
          {...attributes}
        >
          Drag
        </button>
      </div>
      <p className="text-[12px] text-[var(--color-text-muted)] truncate">{app.jobTitle}</p>
      <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] tabular-nums">
        <span>{daysInStage(app.statusChangedAt)}d in stage</span>
        {app.nextInterviewAt && (
          <span>Next: {new Date(app.nextInterviewAt).toLocaleDateString('en-IN')}</span>
        )}
      </div>
      {app.tags && app.tags.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Application tags">
          {app.tags.slice(0, 3).map((tg) => (
            <Badge key={tg} tone="neutral">
              {tg}
            </Badge>
          ))}
          {app.tags.length > 3 && <Badge tone="neutral">+{app.tags.length - 3}</Badge>}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex min-h-[32px] items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-muted)] cursor-pointer">
          <input
            type="checkbox"
            aria-label={`Select ${app.candidateName} to compare`}
            checked={selectedForCompare}
            disabled={!selectedForCompare && compareDisabled}
            onChange={() => onToggleCompare(app.id)}
            className="h-3.5 w-3.5 rounded border-[var(--color-input-border)] accent-[#2457D6]"
          />
          Compare
        </label>
        <label className="inline-flex min-h-[32px] items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-muted)] cursor-pointer">
          <input
            type="checkbox"
            aria-label={`${bulkSelectAriaPrefix} ${app.candidateName}`}
            checked={selectedForBulk}
            disabled={!selectedForBulk && bulkDisabled}
            onChange={() => onToggleBulk(app.id)}
            className="h-3.5 w-3.5 rounded border-[var(--color-input-border)] accent-[#2457D6]"
          />
          {bulkSelectLabel}
        </label>
      </div>
      {allowedTargets.length > 0 && (
        <div className="pt-1">
          <select
            aria-label={`Move ${app.candidateName} to stage`}
            value=""
            onChange={(e) => {
              const target = e.target.value as ApplicationStatus;
              if (target) onMove(app, target);
            }}
            className="min-h-[34px] w-full rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 text-[12px] text-[var(--color-text)]"
          >
            <option value="">Move to...</option>
            {allowedTargets.map((target) => (
              <option key={target} value={target}>
                {COLUMN_LABELS[target]}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

function DroppableColumn({
  status,
  count,
  isValidDropTarget,
  children,
}: {
  status: ApplicationStatus;
  count: number;
  isValidDropTarget: boolean;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={`flex min-w-[210px] flex-1 flex-col rounded-[16px] border p-3 transition-colors ${
        isOver && isValidDropTarget
          ? 'border-[var(--color-primary)] bg-[var(--color-info-soft)]'
          : 'border-[var(--color-border)] bg-[var(--color-sunken)]'
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-[var(--color-text)]">
          {COLUMN_LABELS[status]}
        </h2>
        <span className="rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--color-text-muted)] tabular-nums">
          {count}
        </span>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

export function HrPipelinePage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const view = searchParams.get('view') === 'table' ? 'table' : 'board';
  const jobId = searchParams.get('jobId') ?? 'ALL';
  const q = searchParams.get('q') ?? '';
  const tagFilter = searchParams.get('tag') ?? 'ALL';
  const includeClosed = searchParams.get('closed') === 'true';
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const [activeApp, setActiveApp] = useState<PipelineAppRow | null>(null);
  const [panelApp, setPanelApp] = useState<PipelineAppRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PipelineAppRow | null>(null);
  const [rejectReasonCode, setRejectReasonCode] = useState<RejectionReasonCode>('ROLE_FILLED');
  const [rejectReason, setRejectReason] = useState('');
  const [rejectTemplateOpen, setRejectTemplateOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [bulkTargetStage, setBulkTargetStage] = useState<BulkApplicationStageTarget>('SCREENING');
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [bulkStageNote, setBulkStageNote] = useState('');
  const [bulkConfirm, setBulkConfirm] = useState<
    | { action: 'MOVE_STAGE'; toStatus: BulkApplicationStageTarget; items: PipelineAppRow[] }
    | { action: 'ADD_TAG'; tag: string; items: PipelineAppRow[] }
    | null
  >(null);
  const [bulkReport, setBulkReport] = useState<BulkApplicationResult | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL' || value === 'false' || (key === 'view' && value === 'board')) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const jobsQuery = useQuery({
    queryKey: ['hr', 'jobs', 'filter'],
    queryFn: () => apiRequest<PaginatedResponse<StaffJobOption>>('/api/jobs?pageSize=100'),
  });

  const queryStr = new URLSearchParams({
    ...(jobId !== 'ALL' ? { jobId } : {}),
    ...(q ? { q } : {}),
    ...(tagFilter !== 'ALL' ? { tag: tagFilter } : {}),
    ...(includeClosed || view === 'table' ? { includeClosed: 'true' } : {}),
    page: view === 'board' ? '1' : String(page),
    pageSize: view === 'board' ? '100' : '20',
  }).toString();

  const appsQuery = useQuery({
    queryKey: ['hr', 'pipeline', queryStr],
    queryFn: () => apiRequest<PaginatedResponse<PipelineAppRow>>(`/api/applications?${queryStr}`),
  });

  const compareQuery = useQuery({
    queryKey: ['hr', 'compare', selectedCompareIds.join(',')],
    queryFn: () =>
      apiRequest<{ data: CompareCandidateItem[] }>(
        `/api/applications/compare?ids=${encodeURIComponent(selectedCompareIds.join(','))}`,
      ),
    enabled: compareOpen && selectedCompareIds.length >= 2,
  });

  const toggleCompareId = (appId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(appId)) return prev.filter((id) => id !== appId);
      if (prev.length >= 3) return prev;
      return [...prev, appId];
    });
  };

  const toggleBulkId = (appId: string) => {
    setSelectedBulkIds((prev) => {
      if (prev.includes(appId)) return prev.filter((id) => id !== appId);
      if (prev.length >= MAX_BULK_APPLICATION_ITEMS) return prev;
      return [...prev, appId];
    });
  };

  const bulkMutation = useMutation({
    mutationFn: (payload: {
      action: 'MOVE_STAGE' | 'ADD_TAG';
      toStatus?: BulkApplicationStageTarget;
      note?: string;
      tag?: string;
      items: PipelineAppRow[];
    }) =>
      apiRequest<BulkApplicationResult>('/api/applications/bulk', {
        method: 'POST',
        body: JSON.stringify(
          payload.action === 'MOVE_STAGE'
            ? {
                action: 'MOVE_STAGE',
                toStatus: payload.toStatus,
                ...(payload.note?.trim() ? { note: payload.note.trim() } : {}),
                items: payload.items.map((item) => ({
                  applicationId: item.id,
                  version: item.version,
                })),
              }
            : {
                action: 'ADD_TAG',
                tag: payload.tag,
                items: payload.items.map((item) => ({
                  applicationId: item.id,
                })),
              },
        ),
      }),
    onSuccess: async (res) => {
      setActionError(null);
      setBulkConfirm(null);
      setBulkStageNote('');
      setBulkTagInput('');
      setSelectedBulkIds([]);
      setBulkReport(res);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'pipeline'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'application'] });
    },
    onError: (err) => {
      setBulkConfirm(null);
      setActionError(err instanceof ApiClientError ? err.message : 'Bulk action failed.');
    },
  });

  const transitionMutation = useMutation({
    mutationFn: (vars: {
      app: PipelineAppRow;
      toStatus: ApplicationStatus;
      reason?: string;
      rejectionReasonCode?: RejectionReasonCode;
    }) =>
      apiRequest(`/api/applications/${vars.app.id}/transitions`, {
        method: 'POST',
        body: JSON.stringify({
          toStatus: vars.toStatus,
          version: vars.app.version,
          reason: vars.reason,
          ...(vars.rejectionReasonCode
            ? { rejectionReasonCode: vars.rejectionReasonCode }
            : {}),
        }),
      }),
    onSuccess: async (_res, vars) => {
      setActionError(null);
      setRejectTarget(null);
      setRejectReason('');
      showToast(`Moved ${vars.app.candidateName} to ${COLUMN_LABELS[vars.toStatus]}`);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'pipeline'] });
      await queryClient.invalidateQueries({ queryKey: ['hr', 'dashboard'] });
    },
    onError: async (err) => {
      const msg = err instanceof ApiClientError ? err.message : 'Transition failed.';
      setActionError(msg);
      if (err instanceof ApiClientError && err.status === 409) {
        await queryClient.invalidateQueries({ queryKey: ['hr', 'pipeline'] });
      }
    },
  });

  const requestMove = (app: PipelineAppRow, toStatus: ApplicationStatus) => {
    setActionError(null);
    if (toStatus === 'REJECTED') {
      setRejectTarget(app);
      setRejectReasonCode('ROLE_FILLED');
      setRejectReason('');
      return;
    }
    transitionMutation.mutate({ app, toStatus });
  };

  const handleDragStart = (event: DragStartEvent) => {
    const app = event.active.data.current?.app as PipelineAppRow | undefined;
    if (app) setActiveApp(app);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const dragged = event.active.data.current?.app as PipelineAppRow | undefined;
    setActiveApp(null);
    if (!dragged || !event.over || !user) return;
    const targetStatus = event.over.id as ApplicationStatus;
    if (targetStatus === dragged.status) return;
    if (!canTransitionStatus(dragged.status, targetStatus, user.role)) {
      setActionError(
        `Cannot move directly from ${COLUMN_LABELS[dragged.status]} to ${COLUMN_LABELS[targetStatus]}.`,
      );
      return;
    }
    requestMove(dragged, targetStatus);
  };

  const apps = appsQuery.data?.data ?? [];
  const availableTags = Array.from(
    new Set([
      ...(tagFilter !== 'ALL' ? [tagFilter] : []),
      ...apps.flatMap((a) => a.tags ?? []),
    ]),
  ).sort((a, b) => a.localeCompare(b));
  const selectedBulkApps = apps.filter((a) => selectedBulkIds.includes(a.id));
  const selectAllVisible = () => {
    setSelectedBulkIds(apps.slice(0, MAX_BULK_APPLICATION_ITEMS).map((a) => a.id));
  };
  const allVisibleSelected =
    apps.length > 0 &&
    apps.slice(0, MAX_BULK_APPLICATION_ITEMS).every((a) => selectedBulkIds.includes(a.id));

  const outcomeTone = (outcome: BulkApplicationOutcome) => {
    if (outcome === 'succeeded') return 'success' as const;
    if (outcome === 'skipped') return 'warning' as const;
    return 'danger' as const;
  };
  const outcomeLabel = (outcome: BulkApplicationOutcome) => {
    if (outcome === 'succeeded') return t('pipeline.bulkOutcomeSucceeded');
    if (outcome === 'skipped') return t('pipeline.bulkOutcomeSkipped');
    return t('pipeline.bulkOutcomeFailed');
  };

  return (
    <StaffShell
      title={t('nav.pipeline')}
      fullWidth
      primaryAction={
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/applications/export.csv?${new URLSearchParams({
              ...(jobId !== 'ALL' ? { jobId } : {}),
              ...(q ? { q } : {}),
              ...(tagFilter !== 'ALL' ? { tag: tagFilter } : {}),
              ...(includeClosed || view === 'table' ? { includeClosed: 'true' } : {}),
            }).toString()}`}
            className="inline-flex min-h-[34px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            {t('pipeline.exportCsv')}
          </a>
          <Button
            variant={view === 'board' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => updateParam('view', 'board')}
          >
            {t('pipeline.boardView')}
          </Button>
          <Button
            variant={view === 'table' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => updateParam('view', 'table')}
          >
            {t('pipeline.tableView')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="saas-card flex flex-wrap items-end gap-4 p-4">
          <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
            <label htmlFor="pipe-q" className="text-[13px] font-medium text-[var(--color-text)]">
              {t('pipeline.searchLabel')}
            </label>
            <input
              id="pipe-q"
              type="search"
              placeholder="e.g. Asha Nair, Backend Engineer"
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              className="min-h-[44px] sm:min-h-[36px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] placeholder:text-[var(--color-text-muted)]"
            />
          </div>

          <div className="w-60">
            <Select
              label={t('pipeline.filterJob')}
              value={jobId}
              onValueChange={(v) => updateParam('jobId', v)}
              options={[
                { value: 'ALL', label: t('pipeline.allJobs') },
                ...(jobsQuery.data?.data.map((j) => ({ value: j.id, label: j.title })) ?? []),
              ]}
            />
          </div>

          {availableTags.length > 0 && (
            <div className="w-48">
              <Select
                label={t('pipeline.filterTag')}
                value={tagFilter}
                onValueChange={(v) => updateParam('tag', v)}
                options={[
                  { value: 'ALL', label: t('pipeline.allTags') },
                  ...availableTags.map((tg) => ({ value: tg, label: tg })),
                ]}
              />
            </div>
          )}

          <Checkbox
            label={t('pipeline.includeClosed')}
            checked={includeClosed}
            onCheckedChange={(c) => updateParam('closed', String(c))}
          />

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {apps.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={allVisibleSelected ? () => setSelectedBulkIds([]) : selectAllVisible}
              >
                {allVisibleSelected
                  ? t('pipeline.bulkClearSelection')
                  : t('pipeline.selectAllVisible')}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={selectedCompareIds.length < 2 || selectedCompareIds.length > 3}
              onClick={() => setCompareOpen(true)}
            >
              {t('pipeline.compareBtn')} ({selectedCompareIds.length}/3)
            </Button>
            {selectedCompareIds.length > 0 && (
              <Button
                type="button"
                variant="quiet"
                size="sm"
                onClick={() => setSelectedCompareIds([])}
              >
                {t('pipeline.clear')}
              </Button>
            )}
          </div>
        </div>

        {selectedBulkApps.length > 0 && (
          <section
            aria-label={t('pipeline.bulkRegionLabel')}
            className="saas-card border border-[var(--color-primary)]/30 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">
                  {selectedBulkApps.length} {t('pipeline.bulkSelectedCount')}
                </Badge>
                <span className="text-[12px] text-[var(--color-text-muted)]">
                  {t('pipeline.bulkSafeNote')}
                </span>
              </div>
              <Button
                type="button"
                variant="quiet"
                size="sm"
                onClick={() => setSelectedBulkIds([])}
              >
                {t('pipeline.bulkClearSelection')}
              </Button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[170px] flex-1">
                  <Select
                    label={t('pipeline.bulkTargetStage')}
                    value={bulkTargetStage}
                    onValueChange={(v) => setBulkTargetStage(v as BulkApplicationStageTarget)}
                    options={BULK_APPLICATION_STAGE_TARGETS.map((stage) => ({
                      value: stage,
                      label: COLUMN_LABELS[stage],
                    }))}
                  />
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[38px]"
                  onClick={() => {
                    setActionError(null);
                    setBulkStageNote('');
                    setBulkConfirm({
                      action: 'MOVE_STAGE',
                      toStatus: bulkTargetStage,
                      items: selectedBulkApps,
                    });
                  }}
                >
                  {t('pipeline.bulkReviewMove')}
                </Button>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div className="flex min-w-[170px] flex-1 flex-col gap-1.5">
                  <label
                    htmlFor="bulk-tag-input"
                    className="text-[13px] font-medium text-[var(--color-text)]"
                  >
                    {t('pipeline.bulkTagLabel')}
                  </label>
                  <input
                    id="bulk-tag-input"
                    type="text"
                    maxLength={32}
                    placeholder={t('pipeline.bulkTagPlaceholder')}
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    className="min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[38px]"
                  disabled={bulkTagInput.trim().length === 0 || /[\r\n,]/.test(bulkTagInput)}
                  onClick={() => {
                    setActionError(null);
                    setBulkConfirm({
                      action: 'ADD_TAG',
                      tag: bulkTagInput.trim().replace(/\s+/g, ' '),
                      items: selectedBulkApps,
                    });
                  }}
                >
                  {t('pipeline.bulkReviewTag')}
                </Button>
              </div>
            </div>
          </section>
        )}

        {actionError && <ErrorState message={actionError} />}
        {appsQuery.isLoading && <TableSkeleton rows={5} />}
        {appsQuery.isError && (
          <ErrorState message={t('pipeline.loadError')} onRetry={() => appsQuery.refetch()} />
        )}

        {appsQuery.data && apps.length === 0 && (
          <EmptyState message={t('pipeline.emptyStage')} />
        )}

        {appsQuery.data && apps.length > 0 && view === 'board' && (
          <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <div className="flex gap-3 overflow-x-auto pb-4">
              {ACTIVE_PIPELINE_STATUSES.map((colStatus) => {
                const colApps = apps.filter((a) => a.status === colStatus);
                const validDrop =
                  activeApp !== null &&
                  user !== null &&
                  canTransitionStatus(activeApp.status, colStatus, user.role);
                return (
                  <DroppableColumn
                    key={colStatus}
                    status={colStatus}
                    count={colApps.length}
                    isValidDropTarget={validDrop}
                  >
                    {colApps.map((app) => (
                      <DraggableCard
                        key={app.id}
                        app={app}
                        allowedTargets={user ? getAllowedTransitions(app.status, user.role) : []}
                        selectedForCompare={selectedCompareIds.includes(app.id)}
                        compareDisabled={selectedCompareIds.length >= 3}
                        selectedForBulk={selectedBulkIds.includes(app.id)}
                        bulkDisabled={selectedBulkIds.length >= MAX_BULK_APPLICATION_ITEMS}
                        bulkSelectLabel={t('pipeline.bulkSelectLabel')}
                        bulkSelectAriaPrefix={t('pipeline.bulkSelectOne')}
                        onToggleCompare={toggleCompareId}
                        onToggleBulk={toggleBulkId}
                        onOpenPanel={setPanelApp}
                        onMove={requestMove}
                      />
                    ))}
                  </DroppableColumn>
                );
              })}
            </div>
            <DragOverlay>
              {activeApp ? (
                <div
                  className="w-[240px] rounded-[6px] border border-[var(--color-accent)] bg-[var(--color-surface)] p-3"
                  style={{ boxShadow: 'var(--shadow-overlay)' }}
                >
                  <p className="text-[14px] font-medium text-[var(--color-text)]">
                    {activeApp.candidateName}
                  </p>
                  <p className="text-[12px] text-[var(--color-text-muted)]">{activeApp.jobTitle}</p>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}

        {appsQuery.data && apps.length > 0 && view === 'table' && (
          <div>
            <Table
              data={apps}
              rowKey={(r) => r.id}
              onRowClick={(r) => setPanelApp(r)}
              columns={[
                {
                  key: 'bulk',
                  header: t('pipeline.bulkSelectLabel'),
                  render: (r) => (
                    <input
                      type="checkbox"
                      aria-label={`${t('pipeline.bulkSelectOne')} ${r.candidateName}`}
                      checked={selectedBulkIds.includes(r.id)}
                      disabled={
                        !selectedBulkIds.includes(r.id) &&
                        selectedBulkIds.length >= MAX_BULK_APPLICATION_ITEMS
                      }
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleBulkId(r.id)}
                      className="h-4 w-4 rounded border-[var(--color-input-border)] accent-[#2457D6]"
                    />
                  ),
                },
                {
                  key: 'select',
                  header: 'Compare',
                  render: (r) => (
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.candidateName} to compare`}
                      checked={selectedCompareIds.includes(r.id)}
                      disabled={
                        !selectedCompareIds.includes(r.id) && selectedCompareIds.length >= 3
                      }
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleCompareId(r.id)}
                      className="h-4 w-4 rounded border-[var(--color-input-border)] accent-[#2457D6]"
                    />
                  ),
                },
                {
                  key: 'candidateName',
                  header: 'Candidate',
                  render: (r) => (
                    <div className="space-y-1">
                      <span className="font-medium block">{r.candidateName}</span>
                      {r.tags && r.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {r.tags.slice(0, 3).map((tg) => (
                            <Badge key={tg} tone="neutral">
                              {tg}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  ),
                },
                { key: 'jobTitle', header: 'Job', render: (r) => r.jobTitle },
                { key: 'status', header: 'Stage', render: (r) => <StageBadge status={r.status} /> },
                {
                  key: 'days',
                  header: 'Days in stage',
                  align: 'right',
                  render: (r) => daysInStage(r.statusChangedAt),
                },
                {
                  key: 'submittedAt',
                  header: 'Applied',
                  align: 'right',
                  render: (r) => new Date(r.submittedAt).toLocaleDateString('en-IN'),
                },
              ]}
            />
            <Pagination
              page={appsQuery.data.page}
              pageSize={appsQuery.data.pageSize}
              total={appsQuery.data.total}
              onPageChange={(p) => updateParam('page', String(p))}
            />
          </div>
        )}
      </div>

      <SidePanel
        open={panelApp !== null}
        onOpenChange={(open) => !open && setPanelApp(null)}
        title={panelApp?.candidateName ?? ''}
        subtitle={panelApp?.jobTitle}
      >
        {panelApp && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StageBadge status={panelApp.status} />
              <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                {daysInStage(panelApp.statusChangedAt)} days in stage
              </span>
            </div>
            <p className="text-[13px] text-[var(--color-text-muted)]">{panelApp.candidateEmail}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                to={`/hr/applications/${panelApp.id}`}
                className="inline-flex min-h-[36px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                style={{ backgroundImage: 'var(--gradient-brand)' }}
              >
                Open full profile
              </Link>
              <a
                href={`/api/applications/${panelApp.id}/resume`}
                className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                Download resume
              </a>
            </div>
          </div>
        )}
      </SidePanel>

      {/* Compare selected applicants side by side (#15) */}
      <Dialog
        open={compareOpen}
        onOpenChange={setCompareOpen}
        title="Compare applications"
        description="Factual comparison ordered by selection. Candidate match scores are never shown to hiring teams."
      >
        <div className="max-h-[75vh] overflow-y-auto space-y-4 pr-1">
          {compareQuery.isLoading && <TableSkeleton rows={4} />}
          {compareQuery.isError && (
            <ErrorState
              message="Could not load comparison details."
              onRetry={() => compareQuery.refetch()}
            />
          )}
          {compareQuery.data && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {compareQuery.data.data.map((item) => (
                <div
                  key={item.applicationId}
                  className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-3 text-[13px]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[15px] font-semibold text-[var(--color-text)]">
                        {item.fullName}
                      </p>
                      <StageBadge status={item.status} />
                    </div>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      {item.jobTitle} ({item.department})
                    </p>
                  </div>

                  <div className="space-y-1 border-t border-[var(--color-border)] pt-2">
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Headline: <span className="text-[var(--color-text)]">{item.headline ?? 'Not provided'}</span>
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">
                      Location: <span className="text-[var(--color-text)]">{item.city ?? 'Not provided'}</span> ·{' '}
                      <span className="tabular-nums text-[var(--color-text)]">
                        {item.yearsExperience ?? 0} yrs
                      </span>
                    </p>
                  </div>

                  <div className="space-y-1 border-t border-[var(--color-border)] pt-2">
                    <p className="text-[12px] font-medium text-[var(--color-text)]">Listed skills</p>
                    {item.skills.length === 0 ? (
                      <p className="text-[12px] text-[var(--color-text-muted)]">No skills listed</p>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {item.skills.map((s) => (
                          <Badge key={s} tone="neutral">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 border-t border-[var(--color-border)] pt-2">
                    <p className="text-[12px] font-medium text-[var(--color-text)]">
                      Interviews ({item.completedInterviewCount}/{item.interviewCount} completed)
                    </p>
                    {item.feedback.length === 0 ? (
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        No interview feedback submitted yet.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {item.feedback.map((fb, idx) => (
                          <li
                            key={`${item.applicationId}-${idx}`}
                            className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-[12px]"
                          >
                            <p className="font-medium text-[var(--color-text)]">
                              {fb.authorName}: {fb.rating}/5 ({fb.recommendation})
                            </p>
                            <p className="text-[var(--color-text-muted)]">{fb.notes}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="pt-1">
                    <Link
                      to={`/hr/applications/${item.applicationId}`}
                      className="text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Open application
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setCompareOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => !open && setRejectTarget(null)}
        title={`Reject ${rejectTarget?.candidateName ?? ''}`}
        description="Select a fixed reason category and optional internal note. Internal reasons are never shared with the candidate."
      >
        <div className="space-y-4">
          <Select
            label="Reason category"
            value={rejectReasonCode}
            onValueChange={(v) => setRejectReasonCode(v as RejectionReasonCode)}
            options={RejectionReasonCodeSchema.options.map((code) => ({
              value: code,
              label: REJECTION_REASON_LABELS[code],
            }))}
          />
          <div className="space-y-2">
            <Textarea
              label="Internal note (optional)"
              rows={3}
              maxLength={1000}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Role requirements matched other candidates more closely"
            />
            {rejectTarget && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-[34px]"
                  onClick={() => setRejectTemplateOpen(true)}
                >
                  {t('msgTemplates.insertBtn')}
                </Button>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={transitionMutation.isPending}
              onClick={() =>
                rejectTarget &&
                transitionMutation.mutate({
                  app: rejectTarget,
                  toStatus: 'REJECTED',
                  rejectionReasonCode: rejectReasonCode,
                  ...(rejectReason.trim() ? { reason: rejectReason.trim() } : {}),
                })
              }
            >
              Reject application
            </Button>
          </div>
        </div>
      </Dialog>
      {rejectTarget && (
        <MessageTemplatePickerDialog
          open={rejectTemplateOpen}
          onOpenChange={setRejectTemplateOpen}
          applicationId={rejectTarget.id}
          target="stageNote"
          defaultCategory="POLITE_REJECTION"
          onInsert={(draft) => {
            setRejectReason(draft.slice(0, 1000));
            showToast(t('msgTemplates.insertedToast'));
          }}
        />
      )}

      <Dialog
        open={bulkConfirm !== null}
        onOpenChange={(open) => !open && !bulkMutation.isPending && setBulkConfirm(null)}
        title={
          bulkConfirm?.action === 'MOVE_STAGE'
            ? t('pipeline.bulkConfirmMoveTitle')
            : t('pipeline.bulkConfirmTagTitle')
        }
        description={
          bulkConfirm?.action === 'MOVE_STAGE'
            ? t('pipeline.bulkConfirmMoveDesc')
            : t('pipeline.bulkConfirmTagDesc')
        }
      >
        {bulkConfirm && (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 text-[13px] space-y-1">
              {bulkConfirm.action === 'MOVE_STAGE' ? (
                <p className="font-medium text-[var(--color-text)]">
                  {t('pipeline.bulkTargetStage')}: {COLUMN_LABELS[bulkConfirm.toStatus]}
                </p>
              ) : (
                <p className="font-medium text-[var(--color-text)]">
                  {t('pipeline.bulkTagLabel')}: {bulkConfirm.tag}
                </p>
              )}
              <p className="text-[12px] text-[var(--color-text-muted)]">
                {t('pipeline.bulkSafeNote')}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[13px] font-medium text-[var(--color-text)]">
                {t('pipeline.bulkAffectedHeading')} ({bulkConfirm.items.length})
              </p>
              <ul className="max-h-56 overflow-y-auto divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                {bulkConfirm.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[13px]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--color-text)] truncate">
                        {item.candidateName}
                      </p>
                      <p className="text-[12px] text-[var(--color-text-muted)] truncate">
                        {item.jobTitle}
                      </p>
                    </div>
                    <StageBadge status={item.status} />
                  </li>
                ))}
              </ul>
            </div>

            {bulkConfirm.action === 'MOVE_STAGE' && (
              <Textarea
                label={t('pipeline.bulkOptionalNote')}
                rows={2}
                maxLength={500}
                placeholder={t('pipeline.bulkOptionalNotePlaceholder')}
                value={bulkStageNote}
                onChange={(e) => setBulkStageNote(e.target.value)}
              />
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="quiet"
                disabled={bulkMutation.isPending}
                onClick={() => setBulkConfirm(null)}
              >
                {t('pipeline.bulkCancelBtn')}
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={bulkMutation.isPending}
                onClick={() =>
                  bulkMutation.mutate(
                    bulkConfirm.action === 'MOVE_STAGE'
                      ? {
                          action: 'MOVE_STAGE',
                          toStatus: bulkConfirm.toStatus,
                          note: bulkStageNote,
                          items: bulkConfirm.items,
                        }
                      : {
                          action: 'ADD_TAG',
                          tag: bulkConfirm.tag,
                          items: bulkConfirm.items,
                        },
                  )
                }
              >
                {t('pipeline.bulkConfirmBtn')}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={bulkReport !== null}
        onOpenChange={(open) => !open && setBulkReport(null)}
        title={t('pipeline.bulkResultTitle')}
        description={t('pipeline.bulkResultDesc')}
      >
        {bulkReport && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone="success">
                {t('pipeline.bulkSummarySucceeded')}: {bulkReport.summary.succeeded}
              </Badge>
              <Badge tone="warning">
                {t('pipeline.bulkSummarySkipped')}: {bulkReport.summary.skipped}
              </Badge>
              <Badge tone="danger">
                {t('pipeline.bulkSummaryFailed')}: {bulkReport.summary.failed}
              </Badge>
            </div>
            <ul className="max-h-64 overflow-y-auto divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)]">
              {bulkReport.results.map((item) => (
                <li
                  key={item.applicationId}
                  className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5 text-[13px]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-[var(--color-text)] truncate">
                      {item.candidateName}
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)] truncate">
                      {item.jobTitle}
                    </p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">{item.reason}</p>
                  </div>
                  <Badge tone={outcomeTone(item.outcome)}>{outcomeLabel(item.outcome)}</Badge>
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <Button type="button" variant="primary" onClick={() => setBulkReport(null)}>
                {t('pipeline.bulkCloseBtn')}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </StaffShell>
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Skeleton,
  Textarea,
  useToast,
} from './ui';

export interface ScorecardCriterion {
  id: string;
  sortOrder: number;
  name: string;
  description: string;
}

export interface ScorecardRecord {
  id: string;
  interviewId: string;
  interviewTitle: string;
  interviewStartsAt: string;
  authorId: string;
  authorName: string;
  authorRoleCode: string;
  createdAt: string;
  updatedAt: string;
  notes: string | null;
  notesCleared: boolean;
  canEdit: boolean;
  ratings: Array<{
    criterionId: string | null;
    criterionName: string;
    criterionDescription: string;
    sortOrder: number;
    score: number;
  }>;
}

interface InterviewScorecardsResponse {
  interviewId: string;
  interviewTitle: string;
  interviewStatus: string;
  applicationId: string;
  applicationStatus: string;
  candidateName: string;
  isEditableStage: boolean;
  jobId: string;
  jobTitle: string;
  rubricCriteria: ScorecardCriterion[];
  participants: Array<{ id: string; fullName: string; roleCode: string }>;
  canCurrentUserScore: boolean;
  scorecards: ScorecardRecord[];
}

export interface ScorecardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  interviewId: string | null;
  interviewTitle?: string;
  candidateName?: string;
  targetAuthorId?: string | null;
  onSaved?: () => void;
}

export function ScorecardDialog({
  open,
  onOpenChange,
  interviewId,
  interviewTitle,
  candidateName,
  targetAuthorId,
  onSaved,
}: ScorecardDialogProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const radioGroupPrefix = useId();

  const [scores, setScores] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  const detailQuery = useQuery({
    queryKey: ['hr', 'interview', interviewId, 'scorecards'],
    queryFn: () =>
      apiRequest<InterviewScorecardsResponse>(`/api/interviews/${interviewId}/scorecards`),
    enabled: Boolean(open && interviewId),
  });

  const data = detailQuery.data;
  const viewAuthorId = targetAuthorId ?? user?.id ?? null;
  const activeScorecard =
    data?.scorecards.find((s) => s.authorId === viewAuthorId) ?? null;

  const isOwnScorecard = Boolean(user && viewAuthorId === user.id);
  const isParticipant = Boolean(user && data?.participants.some((p) => p.id === user.id));
  const canEdit = Boolean(
    data &&
      isOwnScorecard &&
      isParticipant &&
      data.isEditableStage &&
      data.interviewStatus === 'COMPLETED' &&
      data.rubricCriteria.length > 0,
  );

  useEffect(() => {
    if (!open || !data) return;
    setFormError(null);
    setNotesError(null);
    const nextScores: Record<string, number> = {};
    if (activeScorecard) {
      for (const criterion of data.rubricCriteria) {
        const match =
          activeScorecard.ratings.find((r) => r.criterionId === criterion.id) ??
          activeScorecard.ratings.find(
            (r) =>
              r.criterionName.trim().toLowerCase() === criterion.name.trim().toLowerCase(),
          );
        if (match) {
          nextScores[criterion.id] = match.score;
        }
      }
      setNotes(activeScorecard.notes ?? '');
    } else {
      setNotes('');
    }
    setScores(nextScores);
  }, [open, data, activeScorecard]);

  const saveMutation = useMutation({
    mutationFn: (payload: {
      ratings: Array<{ criterionId: string; score: number }>;
      notes: string;
    }) =>
      apiRequest(`/api/interviews/${interviewId}/scorecard`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      setFormError(null);
      setNotesError(null);
      showToast(t('scorecards.savedToast'));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] }),
        queryClient.invalidateQueries({ queryKey: ['hr', 'interview', interviewId, 'scorecards'] }),
        ...(data
          ? [
              queryClient.invalidateQueries({
                queryKey: ['hr', 'application', data.applicationId],
              }),
              queryClient.invalidateQueries({
                queryKey: ['hr', 'application', data.applicationId, 'scorecards'],
              }),
            ]
          : []),
        queryClient.invalidateQueries({ queryKey: ['hr', 'dashboard'] }),
      ]);
      onOpenChange(false);
      onSaved?.();
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : t('scorecards.loadError'));
    },
  });

  const scaleLabels = [
    { value: 1, label: t('scorecards.scale1') },
    { value: 2, label: t('scorecards.scale2') },
    { value: 3, label: t('scorecards.scale3') },
    { value: 4, label: t('scorecards.scale4') },
    { value: 5, label: t('scorecards.scale5') },
  ];

  const handleSave = () => {
    if (!data) return;
    setFormError(null);
    setNotesError(null);

    const ratingsPayload: Array<{ criterionId: string; score: number }> = [];
    for (const c of data.rubricCriteria) {
      const score = scores[c.id];
      if (!score || score < 1 || score > 5) {
        setFormError(t('scorecards.validationRatings'));
        const firstRadio = document.getElementById(`${radioGroupPrefix}-${c.id}-1`);
        firstRadio?.focus();
        return;
      }
      ratingsPayload.push({ criterionId: c.id, score });
    }

    const trimmedNotes = notes.trim();
    if (trimmedNotes.length < 3) {
      setNotesError(t('scorecards.validationNotes'));
      notesRef.current?.focus();
      return;
    }

    saveMutation.mutate({ ratings: ratingsPayload, notes: trimmedNotes });
  };

  const titleText = candidateName
    ? `${t('scorecards.modalTitle')} — ${candidateName}`
    : t('scorecards.modalTitle');

  const descText =
    data && !data.isEditableStage
      ? t('scorecards.modalReadOnlyDesc')
      : interviewTitle
        ? `${interviewTitle} · ${t('scorecards.modalEditDesc')}`
        : t('scorecards.modalEditDesc');

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={titleText}
      description={descText}
    >
      <div className="max-h-[72vh] overflow-y-auto pr-1 space-y-4">
        {detailQuery.isLoading && <Skeleton className="h-44 w-full" />}
        {detailQuery.isError && (
          <ErrorState
            message={t('scorecards.loadError')}
            onRetry={() => detailQuery.refetch()}
          />
        )}

        {data && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={data.isEditableStage ? 'accent' : 'warning'}>
                {data.isEditableStage
                  ? t('scorecards.editableStageBadge')
                  : t('scorecards.readOnlyStageBadge')}
              </Badge>
              {activeScorecard && (
                <Badge tone="neutral">{activeScorecard.authorName}</Badge>
              )}
            </div>

            {formError && <ErrorState message={formError} />}

            {data.rubricCriteria.length === 0 ? (
              <EmptyState
                illustration="clipboard"
                message={t('scorecards.noRubricTitle')}
                action={
                  <Link
                    to={`/hr/jobs/${data.jobId}#rubric`}
                    onClick={() => onOpenChange(false)}
                    className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                  >
                    {t('scorecards.configureRubricLink')}
                  </Link>
                }
              />
            ) : (
              <div className="space-y-4">
                {data.rubricCriteria.map((criterion) => {
                  const legendId = `${radioGroupPrefix}-legend-${criterion.id}`;
                  const selected = scores[criterion.id];

                  return (
                    <fieldset
                      key={criterion.id}
                      className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2.5"
                    >
                      <legend
                        id={legendId}
                        className="px-1 text-[14px] font-semibold text-[var(--color-text)]"
                      >
                        {criterion.name}
                      </legend>
                      <p className="text-[12px] text-[var(--color-text-muted)]">
                        {criterion.description}
                      </p>

                      <div
                        role="radiogroup"
                        aria-labelledby={legendId}
                        className="flex flex-wrap gap-2"
                      >
                        {scaleLabels.map((opt) => {
                          const inputId = `${radioGroupPrefix}-${criterion.id}-${opt.value}`;
                          const isChecked = selected === opt.value;
                          return (
                            <label
                              key={opt.value}
                              htmlFor={inputId}
                              className={`relative flex min-h-[44px] items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                                canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-85'
                              } ${
                                isChecked
                                  ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)] text-[var(--color-primary)]'
                                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-sunken)]'
                              } focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-primary)]`}
                            >
                              <input
                                id={inputId}
                                type="radio"
                                name={`${radioGroupPrefix}-criterion-${criterion.id}`}
                                value={opt.value}
                                checked={isChecked}
                                disabled={!canEdit}
                                onChange={() => {
                                  setScores((prev) => ({
                                    ...prev,
                                    [criterion.id]: opt.value,
                                  }));
                                  if (formError) setFormError(null);
                                }}
                                className="sr-only"
                              />
                              {isChecked && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                              <span className="tabular-nums">{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  );
                })}

                {activeScorecard?.notesCleared ? (
                  <p className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 text-[13px] text-[var(--color-text-muted)]">
                    {t('scorecards.notesClearedNotice')}
                  </p>
                ) : (
                  <Textarea
                    ref={notesRef}
                    label={t('scorecards.notesLabel')}
                    rows={3}
                    disabled={!canEdit}
                    value={notes}
                    error={notesError ?? undefined}
                    placeholder={t('scorecards.notesPlaceholder')}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      if (notesError && e.target.value.trim().length >= 3) {
                        setNotesError(null);
                      }
                    }}
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="quiet"
                className="min-h-[44px] sm:min-h-[36px]"
                onClick={() => onOpenChange(false)}
              >
                {canEdit ? t('scorecards.cancelButton') : t('scorecards.closeButton')}
              </Button>
              {canEdit && (
                <Button
                  type="button"
                  variant="primary"
                  className="min-h-[44px] sm:min-h-[36px]"
                  loading={saveMutation.isPending}
                  onClick={handleSave}
                >
                  {t('scorecards.saveButton')}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

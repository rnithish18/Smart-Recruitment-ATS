import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_RUBRIC_CRITERIA } from '@ats/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  useToast,
} from './ui';

export interface DraftRubricCriterion {
  id?: string;
  name: string;
  description: string;
}

interface RubricResponse {
  jobId: string;
  jobTitle: string;
  jobStatus: string;
  criteria: Array<{
    id: string;
    sortOrder: number;
    name: string;
    description: string;
  }>;
}

export interface JobRubricEditorProps {
  jobId?: string;
  readOnly?: boolean;
  draftCriteria?: DraftRubricCriterion[];
  onDraftCriteriaChange?: (next: DraftRubricCriterion[]) => void;
}

export function JobRubricEditor({
  jobId,
  readOnly = false,
  draftCriteria,
  onDraftCriteriaChange,
}: JobRubricEditorProps) {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [items, setItems] = useState<DraftRubricCriterion[]>(draftCriteria ?? []);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const isExisting = Boolean(jobId);

  const rubricQuery = useQuery({
    queryKey: ['hr', 'job', jobId, 'rubric'],
    queryFn: () => apiRequest<RubricResponse>(`/api/jobs/${jobId}/rubric`),
    enabled: isExisting,
  });

  useEffect(() => {
    if (rubricQuery.data) {
      setItems(
        rubricQuery.data.criteria.map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
        })),
      );
    }
  }, [rubricQuery.data]);

  const updateItems = (next: DraftRubricCriterion[]) => {
    setItems(next);
    setValidationError(null);
    setSavedMessage(null);
    if (!isExisting && onDraftCriteriaChange) {
      onDraftCriteriaChange(next);
    }
  };

  const saveMutation = useMutation({
    mutationFn: (criteriaToSave: DraftRubricCriterion[]) =>
      apiRequest<RubricResponse>(`/api/jobs/${jobId}/rubric`, {
        method: 'PUT',
        body: JSON.stringify({
          criteria: criteriaToSave.map((c) => ({
            ...(c.id ? { id: c.id } : {}),
            name: c.name.trim(),
            description: c.description.trim(),
          })),
        }),
      }),
    onSuccess: async (res) => {
      setSaveError(null);
      setValidationError(null);
      const notice = t('rubric.savedToast');
      setSavedMessage(notice);
      setItems(res.criteria.map((c) => ({ id: c.id, name: c.name, description: c.description })));
      showToast(notice);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr', 'job', jobId, 'rubric'] }),
        queryClient.invalidateQueries({ queryKey: ['hr', 'job', jobId] }),
        queryClient.invalidateQueries({ queryKey: ['hr', 'interviews'] }),
      ]);
    },
    onError: (err) => {
      setSavedMessage(null);
      setSaveError(err instanceof ApiClientError ? err.message : t('rubric.loadError'));
    },
  });

  const validateLocal = (): boolean => {
    const seen = new Set<string>();
    for (const c of items) {
      const n = c.name.trim();
      const d = c.description.trim();
      if (n.length < 2) {
        setValidationError(t('rubric.validationName'));
        return false;
      }
      if (d.length < 3 || /[\r\n]/.test(d)) {
        setValidationError(t('rubric.validationDesc'));
        return false;
      }
      const key = n.toLowerCase();
      if (seen.has(key)) {
        setValidationError(t('rubric.validationDuplicate'));
        return false;
      }
      seen.add(key);
    }
    return true;
  };

  const handleSave = () => {
    setSaveError(null);
    setSavedMessage(null);
    if (!validateLocal()) return;
    saveMutation.mutate(items);
  };

  const handleAdd = () => {
    if (items.length >= MAX_RUBRIC_CRITERIA) return;
    updateItems([...items, { name: '', description: '' }]);
  };

  const handleRemove = (index: number) => {
    updateItems(items.filter((_, idx) => idx !== index));
  };

  return (
    <section
      id="rubric"
      data-testid="job-rubric-editor"
      aria-labelledby="job-rubric-heading"
      className="saas-card p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="job-rubric-heading"
              className="text-[16px] font-semibold text-[var(--color-text)]"
            >
              {t('rubric.sectionTitle')}
            </h2>
            <Badge tone="neutral">
              {items.length} / {MAX_RUBRIC_CRITERIA}
            </Badge>
          </div>
          <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
            {isExisting ? t('rubric.sectionSub') : t('rubric.saveNewHint')}
          </p>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px] sm:min-h-[36px]"
              disabled={items.length >= MAX_RUBRIC_CRITERIA}
              onClick={handleAdd}
            >
              <Plus className="h-4 w-4" />
              {t('rubric.addCriterion')}
            </Button>
            {isExisting && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="min-h-[44px] sm:min-h-[36px]"
                loading={saveMutation.isPending}
                onClick={handleSave}
              >
                {t('rubric.saveButton')}
              </Button>
            )}
          </div>
        )}
      </div>

      {isExisting && rubricQuery.isLoading && <Skeleton className="h-28 w-full" />}
      {isExisting && rubricQuery.isError && (
        <ErrorState message={t('rubric.loadError')} onRetry={() => rubricQuery.refetch()} />
      )}
      {validationError && <ErrorState message={validationError} />}
      {saveError && <ErrorState message={saveError} />}
      {savedMessage && (
        <div
          role="status"
          className="rounded-[10px] border border-[var(--color-success)]/30 bg-[var(--color-success-soft)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--color-success)]"
        >
          {savedMessage}
        </div>
      )}

      {(!isExisting || rubricQuery.data) && items.length === 0 && (
        <EmptyState illustration="clipboard" message={t('rubric.empty')} />
      )}

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={item.id ?? `draft-${idx}`}
              data-testid="rubric-criterion-row"
              className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--color-text-muted)] tabular-nums">
                  {idx + 1} / {MAX_RUBRIC_CRITERIA}
                </span>
                {!readOnly && (
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    className="min-h-[44px] sm:min-h-[34px]"
                    aria-label={`${t('rubric.removeCriterion')} ${idx + 1}`}
                    onClick={() => handleRemove(idx)}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span className="sr-only sm:not-sr-only">{t('rubric.removeCriterion')}</span>
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr]">
                <Input
                  label={`${t('rubric.nameLabel')} ${idx + 1}`}
                  value={item.name}
                  disabled={readOnly}
                  maxLength={80}
                  onChange={(e) => {
                    const next = items.slice();
                    next[idx] = { ...item, name: e.target.value };
                    updateItems(next);
                  }}
                />
                <Input
                  label={`${t('rubric.descLabel')} ${idx + 1}`}
                  value={item.description}
                  disabled={readOnly}
                  maxLength={240}
                  onChange={(e) => {
                    const next = items.slice();
                    next[idx] = { ...item, description: e.target.value };
                    updateItems(next);
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  MESSAGE_TEMPLATE_CATEGORIES,
  type MAX_MESSAGE_TEMPLATES_PER_COMPANY,
  type MessageTemplateCategory,
  type RenderedMessageTemplate,
} from '@ats/shared';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
} from './ui';

export interface MessageTemplateSummary {
  id: string;
  category: MessageTemplateCategory;
  name: string;
  subject: string;
  body: string;
  isStarter: boolean;
  warnings: Array<{ code: string; placeholder?: string; message: string }>;
}

interface ListTemplatesResponse {
  data: MessageTemplateSummary[];
  meta: {
    totalCount: number;
    maxTemplates: typeof MAX_MESSAGE_TEMPLATES_PER_COMPANY;
  };
}

interface PreviewResponse {
  applicationId: string;
  templateId: string | null;
  templateName: string | null;
  context: {
    hasScheduledInterview: boolean;
    interviewTime: string | null;
  };
  rendered: RenderedMessageTemplate;
}

export interface MessageTemplatePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applicationId: string;
  target: 'chat' | 'stageNote';
  defaultCategory?: MessageTemplateCategory | 'ALL';
  onInsert: (text: string) => void;
}

export function MessageTemplatePickerDialog({
  open,
  onOpenChange,
  applicationId,
  target,
  defaultCategory = 'ALL',
  onInsert,
}: MessageTemplatePickerDialogProps) {
  const { t } = useLanguage();
  const [categoryFilter, setCategoryFilter] = useState<string>(defaultCategory);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCategoryFilter(defaultCategory);
    }
  }, [open, defaultCategory]);

  const templatesQuery = useQuery({
    queryKey: ['hr', 'message-templates'],
    queryFn: () => apiRequest<ListTemplatesResponse>('/api/message-templates'),
    enabled: open,
  });

  const templates = templatesQuery.data?.data ?? [];
  const filtered =
    categoryFilter === 'ALL'
      ? templates
      : templates.filter((item) => item.category === categoryFilter);

  useEffect(() => {
    if (!open) return;
    if (filtered.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filtered.some((item) => item.id === selectedId)) {
      setSelectedId(filtered[0]!.id);
    }
  }, [open, filtered, selectedId]);

  const previewMutation = useMutation({
    mutationFn: (templateId: string) =>
      apiRequest<PreviewResponse>(`/api/applications/${applicationId}/message-templates/preview`, {
        method: 'POST',
        body: JSON.stringify({ templateId }),
      }),
  });

  useEffect(() => {
    if (open && selectedId && applicationId) {
      previewMutation.mutate(selectedId);
    }
    // Only re-preview when dialog opens or selected template changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedId, applicationId]);

  const categoryLabel = (cat: MessageTemplateCategory) =>
    t(`msgTemplates.category.${cat}` as Parameters<typeof t>[0]);

  const rendered = previewMutation.data?.rendered;

  const handleConfirmInsert = () => {
    if (!rendered) return;
    const textToInsert = target === 'chat' ? rendered.chatDraft : rendered.stageNoteDraft;
    onInsert(textToInsert);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('msgTemplates.pickerTitle')}
      description={t('msgTemplates.pickerDesc')}
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[200px] flex-1">
            <Select
              label={t('msgTemplates.filterCategory')}
              value={categoryFilter}
              onValueChange={setCategoryFilter}
              options={[
                { value: 'ALL', label: t('msgTemplates.allCategories') },
                ...MESSAGE_TEMPLATE_CATEGORIES.map((c) => ({
                  value: c,
                  label: categoryLabel(c),
                })),
              ]}
            />
          </div>
          <Link
            to="/hr/message-templates"
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
          >
            {t('msgTemplates.manageLink')}
          </Link>
        </div>

        {templatesQuery.isLoading && <Skeleton className="h-32 w-full" />}
        {templatesQuery.isError && (
          <ErrorState
            message={t('msgTemplates.loadError')}
            onRetry={() => templatesQuery.refetch()}
          />
        )}

        {templatesQuery.data && filtered.length === 0 && (
          <EmptyState illustration="clipboard" message={t('msgTemplates.empty')} />
        )}

        {filtered.length > 0 && (
          <div
            role="radiogroup"
            aria-label={t('msgTemplates.chooseTemplate')}
            className="grid gap-2 max-h-[190px] overflow-y-auto pr-1"
            onKeyDown={(e) => {
              if (filtered.length === 0) return;
              if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
              e.preventDefault();
              const currentIdx = Math.max(
                0,
                filtered.findIndex((item) => item.id === selectedId),
              );
              const nextIdx =
                e.key === 'ArrowDown'
                  ? (currentIdx + 1) % filtered.length
                  : (currentIdx - 1 + filtered.length) % filtered.length;
              const nextTpl = filtered[nextIdx];
              if (nextTpl) {
                setSelectedId(nextTpl.id);
                const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
                buttons[nextIdx]?.focus();
              }
            }}
          >
            {filtered.map((tpl) => {
              const isSelected = tpl.id === selectedId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedId(tpl.id)}
                  className={`flex min-h-[44px] w-full flex-col items-start gap-1 rounded-[10px] border p-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)]/50'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-sunken)]'
                  }`}
                >
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--color-text)]">
                      <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {tpl.name}
                    </span>
                    <Badge tone={tpl.isStarter ? 'info' : 'neutral'}>
                      {categoryLabel(tpl.category)}
                    </Badge>
                  </div>
                  <p className="text-[12px] text-[var(--color-text-muted)] line-clamp-1">
                    {tpl.subject}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {selectedId && previewMutation.isPending && (
          <div role="status" className="text-[13px] text-[var(--color-text-muted)]">
            {t('msgTemplates.previewLoading')}
          </div>
        )}

        {previewMutation.isError && (
          <ErrorState
            message={
              previewMutation.error instanceof ApiClientError
                ? previewMutation.error.message
                : t('msgTemplates.previewError')
            }
          />
        )}

        {rendered && (
          <div
            data-testid="template-preview-panel"
            className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2.5"
          >
            {rendered.warnings.length > 0 && (
              <div
                role="alert"
                data-testid="template-preview-warnings"
                className="rounded-[10px] border border-[var(--color-warning)]/35 bg-[var(--color-warning-soft)] p-3 text-[12px] text-[var(--color-warning)] space-y-1"
              >
                <p className="inline-flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {t('msgTemplates.warningHeading')}
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {rendered.warnings.map((w, idx) => (
                    <li key={`${w.code}-${w.placeholder ?? idx}`}>{w.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                {t('msgTemplates.previewSubject')}
              </p>
              <p className="text-[13px] font-medium text-[var(--color-text)]">
                {rendered.renderedSubject}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                {t('msgTemplates.previewBody')}
              </p>
              <p
                data-testid="template-preview-body"
                className="whitespace-pre-line text-[13px] text-[var(--color-text)]"
              >
                {rendered.renderedBody}
              </p>
            </div>
            <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
              {t('msgTemplates.reviewNotice')}
            </p>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="quiet"
            className="min-h-[44px] sm:min-h-[38px]"
            onClick={() => onOpenChange(false)}
          >
            {t('msgTemplates.cancelBtn')}
          </Button>
          <Button
            type="button"
            variant="primary"
            className="min-h-[44px] sm:min-h-[38px]"
            disabled={!rendered || previewMutation.isPending}
            onClick={handleConfirmInsert}
          >
            {t('msgTemplates.useDraftBtn')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

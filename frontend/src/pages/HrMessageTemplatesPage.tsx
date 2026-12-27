import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  createMessageTemplateSchema,
  MAX_MESSAGE_TEMPLATE_BODY_LENGTH,
  MAX_MESSAGE_TEMPLATE_NAME_LENGTH,
  MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH,
  MAX_MESSAGE_TEMPLATES_PER_COMPANY,
  MESSAGE_TEMPLATE_CATEGORIES,
  renderMessageTemplate,
  SUPPORTED_MESSAGE_PLACEHOLDERS,
  type MessageTemplateCategory,
} from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface MessageTemplateRow {
  id: string;
  category: MessageTemplateCategory;
  name: string;
  subject: string;
  body: string;
  isStarter: boolean;
  creatorName: string;
  updatedBy: string | null;
  updaterName: string | null;
  createdAt: string;
  updatedAt: string;
  warnings: Array<{ code: string; placeholder?: string; message: string }>;
}

interface ListTemplatesResponse {
  data: MessageTemplateRow[];
  meta: {
    totalCount: number;
    maxTemplates: number;
  };
}

const SAMPLE_PREVIEW_CONTEXT = {
  candidate_name: 'Asha Nair',
  job_title: 'Senior Backend Engineer',
  company_name: 'Tidewell Labs',
  department: 'Engineering',
  interview_time: '28 Dec 2026, 11:00 am (Asia/Kolkata)',
} as const;

export function HrMessageTemplatesPage() {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<MessageTemplateRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MessageTemplateRow | null>(null);

  const [category, setCategory] = useState<MessageTemplateCategory>('GENERAL');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    subject?: string;
    body?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const templatesQuery = useQuery({
    queryKey: ['hr', 'message-templates'],
    queryFn: () => apiRequest<ListTemplatesResponse>('/api/message-templates'),
  });

  const livePreview = useMemo(
    () => renderMessageTemplate({ subject, body }, SAMPLE_PREVIEW_CONTEXT),
    [subject, body],
  );

  const openCreateModal = () => {
    setEditing(null);
    setCategory('GENERAL');
    setName('');
    setSubject('');
    setBody('');
    setFieldErrors({});
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (tpl: MessageTemplateRow) => {
    setEditing(tpl);
    setCategory(tpl.category);
    setName(tpl.name);
    setSubject(tpl.subject);
    setBody(tpl.body);
    setFieldErrors({});
    setFormError(null);
    setEditorOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? apiRequest(`/api/message-templates/${editing.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ category, name, subject, body }),
          })
        : apiRequest('/api/message-templates', {
            method: 'POST',
            body: JSON.stringify({ category, name, subject, body }),
          }),
    onSuccess: async () => {
      setEditorOpen(false);
      setEditing(null);
      setFormError(null);
      setFieldErrors({});
      showToast(t('msgTemplates.savedToast'));
      await queryClient.invalidateQueries({ queryKey: ['hr', 'message-templates'] });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.fields) {
        const nextErrs: { name?: string; subject?: string; body?: string } = {};
        if (typeof err.fields.name === 'string') nextErrs.name = err.fields.name;
        if (typeof err.fields.subject === 'string') nextErrs.subject = err.fields.subject;
        if (typeof err.fields.body === 'string') nextErrs.body = err.fields.body;
        setFieldErrors(nextErrs);
      }
      setFormError(err instanceof ApiClientError ? err.message : t('msgTemplates.saveError'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/message-templates/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      setDeleteTarget(null);
      showToast(t('msgTemplates.deletedToast'));
      await queryClient.invalidateQueries({ queryKey: ['hr', 'message-templates'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : t('msgTemplates.deleteError'));
    },
  });

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = createMessageTemplateSchema.safeParse({
      category,
      name,
      subject,
      body,
    });
    if (!parsed.success) {
      const nextErrs: { name?: string; subject?: string; body?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'name' && !nextErrs.name) nextErrs.name = issue.message;
        if (field === 'subject' && !nextErrs.subject) nextErrs.subject = issue.message;
        if (field === 'body' && !nextErrs.body) nextErrs.body = issue.message;
      }
      setFieldErrors(nextErrs);
      if (nextErrs.name) nameRef.current?.focus();
      else if (nextErrs.subject) subjectRef.current?.focus();
      else if (nextErrs.body) bodyRef.current?.focus();
      return;
    }
    setFieldErrors({});
    saveMutation.mutate();
  };

  const categoryLabel = (cat: MessageTemplateCategory) =>
    t(`msgTemplates.category.${cat}` as Parameters<typeof t>[0]);

  const templates = templatesQuery.data?.data ?? [];
  const totalCount = templatesQuery.data?.meta.totalCount ?? templates.length;
  const maxTemplates = templatesQuery.data?.meta.maxTemplates ?? MAX_MESSAGE_TEMPLATES_PER_COMPANY;
  const atLimit = totalCount >= maxTemplates;

  return (
    <StaffShell
      title={t('msgTemplates.title')}
      primaryAction={
        <Button
          type="button"
          variant="primary"
          className="min-h-[44px] sm:min-h-[38px]"
          disabled={atLimit}
          onClick={openCreateModal}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('msgTemplates.createBtn')}
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="saas-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                {t('msgTemplates.placeholdersHeading')}
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--color-text-muted)]">
                {t('msgTemplates.subtitle')}
              </p>
            </div>
            <Badge tone={atLimit ? 'warning' : 'neutral'} className="tabular-nums">
              {t('msgTemplates.quotaLabel')}: {totalCount} / {maxTemplates}
            </Badge>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SUPPORTED_MESSAGE_PLACEHOLDERS.map((token) => (
              <span
                key={token}
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-0.5 font-mono text-[12px] text-[var(--color-text)]"
              >
                {`{${token}}`}
              </span>
            ))}
          </div>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            {t('msgTemplates.placeholdersSub')}
          </p>
        </div>

        {templatesQuery.isLoading && <Skeleton className="h-48 w-full" />}
        {templatesQuery.isError && (
          <ErrorState
            message={t('msgTemplates.loadError')}
            onRetry={() => templatesQuery.refetch()}
          />
        )}

        {templatesQuery.data && templates.length === 0 && (
          <div className="saas-card p-6">
            <EmptyState illustration="clipboard" message={t('msgTemplates.empty')} />
          </div>
        )}

        {templates.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {templates.map((tpl) => (
              <article
                key={tpl.id}
                data-testid="message-template-card"
                className="saas-card flex flex-col justify-between gap-4 p-5"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText
                        className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
                        aria-hidden="true"
                      />
                      <h3 className="text-[15px] font-semibold text-[var(--color-text)] truncate">
                        {tpl.name}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="info">{categoryLabel(tpl.category)}</Badge>
                      <Badge tone={tpl.isStarter ? 'neutral' : 'violet'}>
                        {tpl.isStarter
                          ? t('msgTemplates.starterBadge')
                          : t('msgTemplates.customBadge')}
                      </Badge>
                    </div>
                  </div>

                  <p className="text-[13px] font-medium text-[var(--color-text)] break-words">
                    {tpl.subject}
                  </p>
                  <p className="whitespace-pre-line text-[13px] text-[var(--color-text-muted)] break-words">
                    {tpl.body}
                  </p>

                  {tpl.warnings.length > 0 && (
                    <div
                      role="status"
                      className="rounded-[10px] border border-[var(--color-warning)]/35 bg-[var(--color-warning-soft)] px-3 py-2 text-[12px] text-[var(--color-warning)]"
                    >
                      {tpl.warnings.map((w, idx) => (
                        <p key={`${tpl.id}-warn-${idx}`}>{w.message}</p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
                  <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                    {new Date(tpl.updatedAt).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="min-h-[44px] sm:min-h-[34px]"
                      aria-label={`${t('msgTemplates.editBtn')} ${tpl.name}`}
                      onClick={() => openEditModal(tpl)}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('msgTemplates.editBtn')}
                    </Button>
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      className="min-h-[44px] sm:min-h-[34px] text-[var(--color-danger)]"
                      aria-label={`${t('msgTemplates.deleteBtn')} ${tpl.name}`}
                      onClick={() => {
                        setFormError(null);
                        setDeleteTarget(tpl);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('msgTemplates.deleteBtn')}
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        title={editing ? t('msgTemplates.editTitle') : t('msgTemplates.createTitle')}
      >
        <form noValidate onSubmit={handleSaveSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {formError && <ErrorState message={formError} />}

          <Select
            label={t('msgTemplates.categoryLabel')}
            value={category}
            onValueChange={(val) => setCategory(val as MessageTemplateCategory)}
            options={MESSAGE_TEMPLATE_CATEGORIES.map((c) => ({
              value: c,
              label: categoryLabel(c),
            }))}
          />

          <Input
            ref={nameRef}
            label={t('msgTemplates.nameLabel')}
            placeholder={t('msgTemplates.namePlaceholder')}
            maxLength={MAX_MESSAGE_TEMPLATE_NAME_LENGTH}
            value={name}
            error={fieldErrors.name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }}
          />

          <Input
            ref={subjectRef}
            label={t('msgTemplates.subjectLabel')}
            placeholder={t('msgTemplates.subjectPlaceholder')}
            maxLength={MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH}
            value={subject}
            error={fieldErrors.subject}
            hint={`${subject.length}/${MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH}`}
            onChange={(e) => {
              setSubject(e.target.value);
              if (fieldErrors.subject) setFieldErrors((prev) => ({ ...prev, subject: undefined }));
            }}
          />

          <div className="space-y-1.5">
            <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
              {t('msgTemplates.insertTokenLabel')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORTED_MESSAGE_PLACEHOLDERS.map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() =>
                    setBody((prev) => (prev.trim().length > 0 ? `${prev} {${token}}` : `{${token}}`))
                  }
                  className="min-h-[34px] rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-[12px] font-mono text-[var(--color-text)] hover:bg-[var(--color-sunken)] cursor-pointer"
                >
                  {`+{${token}}`}
                </button>
              ))}
            </div>
          </div>

          <Textarea
            ref={bodyRef}
            label={t('msgTemplates.bodyLabel')}
            placeholder={t('msgTemplates.bodyPlaceholder')}
            rows={4}
            maxLength={MAX_MESSAGE_TEMPLATE_BODY_LENGTH}
            value={body}
            error={fieldErrors.body}
            hint={`${body.length}/${MAX_MESSAGE_TEMPLATE_BODY_LENGTH}`}
            onChange={(e) => {
              setBody(e.target.value);
              if (fieldErrors.body) setFieldErrors((prev) => ({ ...prev, body: undefined }));
            }}
          />

          {(livePreview.unknownPlaceholders.length > 0 || livePreview.hasUnmatchedBraces) && (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--color-warning)]/35 bg-[var(--color-warning-soft)] p-3 text-[12px] text-[var(--color-warning)] space-y-1"
            >
              <p className="inline-flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t('msgTemplates.unknownTokenWarning')}
              </p>
              <ul className="list-disc pl-5">
                {livePreview.warnings.map((w, idx) => (
                  <li key={`${w.code}-${w.placeholder ?? idx}`}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

          {(livePreview.renderedSubject || livePreview.renderedBody) && (
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                {t('msgTemplates.livePreviewHeading')}
              </p>
              {livePreview.renderedSubject && (
                <p className="text-[13px] font-medium text-[var(--color-text)]">
                  {livePreview.renderedSubject}
                </p>
              )}
              {livePreview.renderedBody && (
                <p className="whitespace-pre-line text-[13px] text-[var(--color-text-muted)]">
                  {livePreview.renderedBody}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="quiet"
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={() => setEditorOpen(false)}
            >
              {t('msgTemplates.cancelBtn')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="min-h-[44px] sm:min-h-[38px]"
              loading={saveMutation.isPending}
            >
              {t('msgTemplates.saveBtn')}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={
          deleteTarget
            ? `${t('msgTemplates.deleteTitle')}: "${deleteTarget.name}"`
            : t('msgTemplates.deleteTitle')
        }
        description={t('msgTemplates.deleteConfirmDesc')}
      >
        <div className="space-y-4">
          {formError && <ErrorState message={formError} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="quiet"
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={() => setDeleteTarget(null)}
            >
              {t('msgTemplates.cancelBtn')}
            </Button>
            <Button
              type="button"
              variant="danger"
              className="min-h-[44px] sm:min-h-[38px]"
              loading={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {t('msgTemplates.confirmDeleteBtn')}
            </Button>
          </div>
        </div>
      </Dialog>
    </StaffShell>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ALLOWED_OFFER_PLACEHOLDERS, type OfferTemplateStatus } from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  TableSkeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface OfferTemplateRow {
  id: string;
  name: string;
  body: string;
  status: OfferTemplateStatus;
  creator: { fullName: string };
  approver: { fullName: string } | null;
  updatedAt: string;
}

export function HrOfferTemplatesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<OfferTemplateRow | null>(null);
  const [name, setName] = useState('');
  const [body, setBody] = useState(
    'Dear {{candidate_name}},\n\nWe are pleased to offer you {{job_title}} at {{company_name}} with compensation {{salary}} ({{currency}}), starting {{start_date}}.\n\nIssued {{offer_date}}.',
  );
  const [formError, setFormError] = useState<string | null>(null);

  const templatesQuery = useQuery({
    queryKey: ['hr', 'offer-templates'],
    queryFn: () => apiRequest<{ data: OfferTemplateRow[] }>('/api/offer-templates'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? apiRequest(`/api/offer-templates/${editing.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ name, body }),
          })
        : apiRequest('/api/offer-templates', {
            method: 'POST',
            body: JSON.stringify({ name, body }),
          }),
    onSuccess: async () => {
      setFormError(null);
      setEditorOpen(false);
      setEditing(null);
      showToast('Offer template saved as draft');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'offer-templates'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not save template.');
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/offer-templates/${id}/approve`, { method: 'POST' }),
    onSuccess: async () => {
      showToast('Offer template approved');
      await queryClient.invalidateQueries({ queryKey: ['hr', 'offer-templates'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not approve template.');
    },
  });

  return (
    <StaffShell
      title="Offer templates"
      primaryAction={
        <Button
          variant="primary"
          onClick={() => {
            setEditing(null);
            setName('');
            setFormError(null);
            setEditorOpen(true);
          }}
        >
          Create template
        </Button>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] text-[var(--color-text-muted)]">
          Allowed placeholders:{' '}
          <span className="font-mono-id">
            {ALLOWED_OFFER_PLACEHOLDERS.map((p) => `{{${p}}}`).join(', ')}
          </span>
        </p>

        {templatesQuery.isLoading && <TableSkeleton rows={4} />}
        {templatesQuery.isError && (
          <ErrorState
            message="Could not load offer templates."
            onRetry={() => templatesQuery.refetch()}
          />
        )}

        {templatesQuery.data && templatesQuery.data.data.length === 0 && (
          <EmptyState message="No offer templates created yet." />
        )}

        {templatesQuery.data && templatesQuery.data.data.length > 0 && (
          <div className="divide-y divide-[var(--color-border)] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)]">
            {templatesQuery.data.data.map((tpl) => (
              <div key={tpl.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-[15px] font-semibold text-[var(--color-text)]">{tpl.name}</p>
                    <Badge tone={tpl.status === 'APPROVED' ? 'success' : 'neutral'}>
                      {tpl.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditing(tpl);
                        setName(tpl.name);
                        setBody(tpl.body);
                        setFormError(null);
                        setEditorOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    {user?.role === 'ADMIN' && tpl.status === 'DRAFT' && (
                      <Button
                        variant="primary"
                        size="sm"
                        loading={approveMutation.isPending}
                        onClick={() => approveMutation.mutate(tpl.id)}
                      >
                        Approve template
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-[12px] text-[var(--color-text-muted)]">
                  Created by {tpl.creator.fullName}
                  {tpl.approver ? ` · Approved by ${tpl.approver.fullName}` : ''}
                </p>
                <pre className="whitespace-pre-wrap rounded-[6px] bg-[var(--color-canvas)] p-3 text-[12px] text-[var(--color-text)]">
                  {tpl.body}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        title={editing ? `Edit "${editing.name}"` : 'Create offer template'}
        description={
          editing?.status === 'APPROVED'
            ? 'Editing an approved template returns it to DRAFT for re-approval.'
            : undefined
        }
      >
        <div className="space-y-4">
          {formError && <ErrorState message={formError} />}
          <Input label="Template name" value={name} onChange={(e) => setName(e.target.value)} />
          <Textarea
            label="Letter body"
            rows={7}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              Save template
            </Button>
          </div>
        </div>
      </Dialog>
    </StaffShell>
  );
}

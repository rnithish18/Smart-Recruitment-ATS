import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, MessageSquare, Send } from 'lucide-react';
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
import { ApiClientError, apiRequest } from '../lib/api';

interface AppMessageRow {
  id: string;
  applicationId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  isOwn: boolean;
  body: string;
  reported: boolean;
  reportedAt: string | null;
  createdAt: string;
}

export function ApplicationMessagesCard({
  mode,
  applicationId,
}: {
  mode: 'candidate' | 'staff';
  applicationId: string;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [body, setBody] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<AppMessageRow | null>(null);
  const [reportReason, setReportReason] = useState('');

  const basePath =
    mode === 'candidate'
      ? `/api/me/applications/${applicationId}/messages`
      : `/api/applications/${applicationId}/messages`;

  const messagesQuery = useQuery({
    queryKey: ['application-messages', mode, applicationId],
    queryFn: () => apiRequest<{ data: AppMessageRow[] }>(basePath),
    enabled: Boolean(applicationId),
    refetchInterval: 10_000,
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: AppMessageRow }>(basePath, {
        method: 'POST',
        body: JSON.stringify({ body: body.trim() }),
      }),
    onSuccess: async () => {
      setBody('');
      setSendError(null);
      await queryClient.invalidateQueries({ queryKey: ['application-messages', mode, applicationId] });
      showToast('Message sent');
    },
    onError: (err) => {
      setSendError(err instanceof ApiClientError ? err.message : 'Could not send message.');
    },
  });

  const reportMutation = useMutation({
    mutationFn: (vars: { messageId: string; reason: string }) =>
      apiRequest<{ message: AppMessageRow }>(`${basePath}/${vars.messageId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: vars.reason }),
      }),
    onSuccess: async () => {
      setReportTarget(null);
      setReportReason('');
      await queryClient.invalidateQueries({ queryKey: ['application-messages', mode, applicationId] });
      showToast('Message reported for review');
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Could not submit report.', 'error');
    },
  });

  const messages = messagesQuery.data?.data ?? [];

  return (
    <section className="saas-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" />
          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
            Application messages
          </h2>
        </div>
        <span className="text-[12px] text-[var(--color-text-muted)]">
          Text-only · Refreshes every 10s
        </span>
      </div>

      {messagesQuery.isLoading && <Skeleton className="h-28 w-full" />}
      {messagesQuery.isError && (
        <ErrorState
          message="Could not load messages for this application."
          onRetry={() => messagesQuery.refetch()}
        />
      )}
      {messagesQuery.data && messages.length === 0 && (
        <EmptyState
          illustration="clipboard"
          message="No messages on this application yet. Use the form below for text updates or scheduling questions."
        />
      )}

      {messages.length > 0 && (
        <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-[12px] border p-3.5 text-[13px] ${
                m.isOwn
                  ? 'border-[var(--color-primary)]/35 bg-[var(--color-accent-soft)]/30'
                  : 'border-[var(--color-border)] bg-[var(--color-canvas)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--color-text)]">{m.senderName}</span>
                  <Badge tone={m.senderRole === 'CANDIDATE' ? 'info' : 'violet'}>
                    {m.senderRole === 'CANDIDATE' ? 'Candidate' : 'Staff'}
                  </Badge>
                  {m.reported && <Badge tone="danger">Reported</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                    {new Date(m.createdAt).toLocaleString('en-IN')}
                  </span>
                  {!m.isOwn && !m.reported && (
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      onClick={() => {
                        setReportReason('');
                        setReportTarget(m);
                      }}
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Report
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-1.5 whitespace-pre-line text-[var(--color-text)]">{m.body}</p>
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) sendMutation.mutate();
        }}
        className="space-y-3 border-t border-[var(--color-border)] pt-3"
      >
        {sendError && <ErrorState message={sendError} />}
        <Textarea
          label="Write a message"
          rows={3}
          maxLength={2000}
          placeholder="e.g. Confirming availability for Friday afternoon interview..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
          hint={`${body.length}/2000 characters · Plain text only`}
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={sendMutation.isPending}
            disabled={body.trim().length === 0}
          >
            <Send className="h-3.5 w-3.5" />
            Send message
          </Button>
        </div>
      </form>

      <Dialog
        open={reportTarget !== null}
        onOpenChange={(open) => !open && setReportTarget(null)}
        title="Report message"
        description="Flag this message for audit review. Reporting records the reason in the company audit trail."
      >
        <div className="space-y-4">
          <Textarea
            label="Reason for reporting"
            rows={3}
            maxLength={500}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="e.g. Unsolicited request outside interview process"
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setReportTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={reportMutation.isPending}
              disabled={reportReason.trim().length < 3}
              onClick={() =>
                reportTarget &&
                reportMutation.mutate({ messageId: reportTarget.id, reason: reportReason.trim() })
              }
            >
              Submit report
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}

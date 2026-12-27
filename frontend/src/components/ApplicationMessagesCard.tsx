import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Flag, MessageSquare, Radio, Send } from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { createApplicationMessageSchema } from '@ats/shared';
import { MessageTemplatePickerDialog } from './MessageTemplatePickerDialog';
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
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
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

interface RealtimeTokenResponse {
  token: string;
  expiresInSeconds: number;
  socketUrl: string;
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
  const { user } = useAuth();
  const { lang, t } = useLanguage();

  const [body, setBody] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<AppMessageRow | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const messageTextareaRef = useRef<HTMLTextAreaElement>(null);

  const basePath =
    mode === 'candidate'
      ? `/api/me/applications/${applicationId}/messages`
      : `/api/applications/${applicationId}/messages`;

  const messagesQuery = useQuery({
    queryKey: ['application-messages', mode, applicationId],
    queryFn: () => apiRequest<{ data: AppMessageRow[] }>(basePath),
    enabled: Boolean(applicationId),
    // Keep polling active automatically whenever WebSocket is unavailable
    refetchInterval: socketConnected ? false : 10_000,
  });

  useEffect(() => {
    if (!applicationId || !user) return undefined;

    let cancelled = false;
    let activeSocket: Socket | null = null;

    async function connectSocket() {
      try {
        const { token, socketUrl } = await apiRequest<RealtimeTokenResponse>(
          '/api/realtime/token',
          { method: 'POST', body: JSON.stringify({}) },
        );
        if (cancelled) return;

        activeSocket = io(socketUrl || undefined, {
          auth: { token },
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 2,
          timeout: 6000,
        });
        socketRef.current = activeSocket;

        activeSocket.on('connect', () => {
          if (cancelled || !activeSocket) return;
          activeSocket.emit(
            'application:join',
            { applicationId },
            (ack?: { ok: boolean }) => {
              if (!cancelled) {
                setSocketConnected(Boolean(ack?.ok));
              }
            },
          );
        });

        activeSocket.on('disconnect', () => {
          if (!cancelled) setSocketConnected(false);
        });

        activeSocket.on('connect_error', () => {
          if (!cancelled) setSocketConnected(false);
        });

        activeSocket.on('application:message', (payload: { message?: AppMessageRow }) => {
          const incoming = payload?.message;
          if (!incoming || incoming.applicationId !== applicationId) return;
          const normalized: AppMessageRow = {
            ...incoming,
            isOwn: incoming.senderId === user?.id,
          };
          queryClient.setQueryData<{ data: AppMessageRow[] }>(
            ['application-messages', mode, applicationId],
            (prev) => {
              const existing = prev?.data ?? [];
              if (existing.some((item) => item.id === normalized.id)) {
                return prev ?? { data: existing };
              }
              return { data: [...existing, normalized] };
            },
          );
        });
      } catch {
        if (!cancelled) setSocketConnected(false);
      }
    }

    void connectSocket();

    return () => {
      cancelled = true;
      setSocketConnected(false);
      if (activeSocket) {
        activeSocket.emit('application:leave', { applicationId });
        activeSocket.disconnect();
      }
      if (socketRef.current === activeSocket) {
        socketRef.current = null;
      }
    };
  }, [applicationId, mode, queryClient, user]);

  const sendMessageViaHttp = (trimmedBody: string) =>
    apiRequest<{ message: AppMessageRow }>(basePath, {
      method: 'POST',
      body: JSON.stringify({ body: trimmedBody }),
    });

  const sendMutation = useMutation({
    mutationFn: async () => {
      const trimmedBody = body.trim();
      const socket = socketRef.current;
      if (socket && socket.connected && socketConnected) {
        try {
          const socketResult = await new Promise<{ message: AppMessageRow }>((resolve, reject) => {
            const timer = window.setTimeout(() => reject(new Error('TRANSPORT_TIMEOUT')), 4000);
            socket.emit(
              'application:send',
              { applicationId, body: trimmedBody },
              (ack?: { ok: boolean; error?: string; code?: string; message?: AppMessageRow }) => {
                window.clearTimeout(timer);
                if (ack?.ok && ack.message) {
                  resolve({ message: ack.message });
                  return;
                }
                const err = new Error(ack?.error || 'Socket send failed');
                (err as Error & { code?: string }).code = ack?.code;
                reject(err);
              },
            );
          });
          return socketResult;
        } catch (err) {
          const code = (err as Error & { code?: string }).code;
          if (code === 'VALIDATION_ERROR' || code === 'RATE_LIMITED') {
            throw err;
          }
          setSocketConnected(false);
          return sendMessageViaHttp(trimmedBody);
        }
      }

      return sendMessageViaHttp(trimmedBody);
    },
    onSuccess: async () => {
      setBody('');
      setSendError(null);
      await queryClient.invalidateQueries({ queryKey: ['application-messages', mode, applicationId] });
      showToast(t('chat.sentToast'));
    },
    onError: (err) => {
      setSendError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : t('chat.loadError'),
      );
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
      showToast(t('chat.reportSent'));
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : t('chat.reportError'), 'error');
    },
  });

  const messages = messagesQuery.data?.data ?? [];

  return (
    <section className="saas-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[var(--color-primary)]" />
          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
            {t('chat.title')}
          </h2>
        </div>
        <span
          className="inline-flex items-center gap-1.5 text-[12px] text-[var(--color-text-muted)]"
          data-testid="chat-transport-status"
        >
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          {socketConnected ? t('chat.liveConnected') : t('chat.pollingFallback')}
        </span>
      </div>

      {messagesQuery.isLoading && <Skeleton className="h-28 w-full" />}
      {messagesQuery.isError && (
        <ErrorState
          message={t('chat.loadError')}
          onRetry={() => messagesQuery.refetch()}
        />
      )}
      {messagesQuery.data && messages.length === 0 && (
        <EmptyState
          illustration="clipboard"
          message={t('chat.empty')}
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
                    {new Date(m.createdAt).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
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
                      {t('chat.report')}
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
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = createApplicationMessageSchema.safeParse({ body });
          if (!parsed.success) {
            setFieldError(parsed.error.issues[0]?.message ?? 'Enter a message');
            messageTextareaRef.current?.focus();
            return;
          }
          setFieldError(null);
          sendMutation.mutate();
        }}
        className="space-y-3 border-t border-[var(--color-border)] pt-3"
      >
        {sendError && <ErrorState message={sendError} />}
        <Textarea
          ref={messageTextareaRef}
          label={t('chat.writeMessage')}
          rows={3}
          placeholder={t('chat.placeholder')}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (fieldError && e.target.value.trim().length > 0 && e.target.value.trim().length <= 2000) {
              setFieldError(null);
            }
          }}
          error={fieldError ?? undefined}
          hint={`${body.length}/2000 ${t('chat.limitHint')}`}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {mode === 'staff' ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px] sm:min-h-[36px]"
              onClick={() => setTemplatePickerOpen(true)}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              {t('msgTemplates.insertBtn')}
            </Button>
          ) : (
            <span />
          )}
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="min-h-[44px] sm:min-h-[36px]"
            loading={sendMutation.isPending}
          >
            <Send className="h-3.5 w-3.5" />
            {t('chat.send')}
          </Button>
        </div>
      </form>

      {mode === 'staff' && (
        <MessageTemplatePickerDialog
          open={templatePickerOpen}
          onOpenChange={setTemplatePickerOpen}
          applicationId={applicationId}
          target="chat"
          onInsert={(draft) => {
            setBody((prev) => (prev.trim().length > 0 ? `${prev.trim()}\n\n${draft}` : draft));
            setFieldError(null);
            showToast(t('msgTemplates.insertedToast'));
            requestAnimationFrame(() => messageTextareaRef.current?.focus());
          }}
        />
      )}

      <Dialog
        open={reportTarget !== null}
        onOpenChange={(open) => !open && setReportTarget(null)}
        title={t('chat.reportTitle')}
        description={t('chat.reportDesc')}
      >
        <div className="space-y-4">
          <Textarea
            label={t('chat.reportReason')}
            rows={3}
            maxLength={500}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="e.g. Unsolicited request outside interview process"
          />
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setReportTarget(null)}>
              {t('chat.cancel')}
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
              {t('chat.reportSubmit')}
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}

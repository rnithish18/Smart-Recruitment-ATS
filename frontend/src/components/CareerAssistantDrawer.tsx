import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Minus, Send, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  AI_GENERATED_NOTICE,
  SUGGESTED_ASSISTANT_PROMPTS,
  sanitizeAssistantActions,
  type AssistantMessageDto,
} from '@ats/shared';
import { useRuntimeConfig } from '../context/RuntimeContext';
import { ApiClientError, apiRequest } from '../lib/api';
import { CareerAssistantAiTools, type AssistantToolMode } from './CareerAssistantAiTools';

function AssistantRobotBadgeSvg() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="2.5" r="1.2" fill="currentColor" />
      <rect
        x="4"
        y="6.5"
        width="16"
        height="13"
        rx="4"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="9.2" cy="12.5" r="1.4" fill="currentColor" />
      <circle cx="14.8" cy="12.5" r="1.4" fill="currentColor" />
      <path d="M9.5 16.2h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Lazy-loaded persisted Career assistant drawer for signed-in candidates.
 */
export default function CareerAssistantDrawer({
  onClose,
}: {
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { aiEnabled } = useRuntimeConfig();
  const [activeTool, setActiveTool] = useState<'chat' | AssistantToolMode>('chat');
  const [useAiChat, setUseAiChat] = useState(false);
  const [aiChatConsent, setAiChatConsent] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const messagesQuery = useQuery({
    queryKey: ['candidate', 'assistant', 'messages'],
    queryFn: () => apiRequest<{ data: AssistantMessageDto[] }>('/api/me/assistant/messages'),
  });

  const sendMutation = useMutation({
    mutationFn: (vars: { content: string; useAi?: boolean; aiConsent?: boolean }) =>
      apiRequest<{
        userMessage: AssistantMessageDto;
        assistantMessage: AssistantMessageDto;
      }>('/api/me/assistant/messages', {
        method: 'POST',
        body: JSON.stringify(
          vars.useAi ? { content: vars.content, useAi: true, aiConsent: vars.aiConsent } : { content: vars.content },
        ),
      }),
    onSuccess: (res) => {
      setSendError(null);
      queryClient.setQueryData<{ data: AssistantMessageDto[] }>(
        ['candidate', 'assistant', 'messages'],
        (prev) => ({
          data: [...(prev?.data ?? []), res.userMessage, res.assistantMessage],
        }),
      );
    },
    onError: (err) => {
      setSendError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Could not reach Career assistant.',
      );
    },
  });

  const clearMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ deletedCount: number }>('/api/me/assistant/messages', {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setSendError(null);
      queryClient.setQueryData(['candidate', 'assistant', 'messages'], { data: [] });
    },
  });

  const messages = messagesQuery.data?.data ?? [];

  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages.length, sendMutation.isPending]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || sendMutation.isPending) return;
    if (aiEnabled && useAiChat && !aiChatConsent) return;
    setPrompt('');
    sendMutation.mutate({
      content: trimmed,
      useAi: aiEnabled && useAiChat,
      aiConsent: aiEnabled && useAiChat ? aiChatConsent : undefined,
    });
  };

  return (
    <section
      id="career-assistant-drawer"
      role="dialog"
      aria-modal="false"
      aria-label="Career assistant"
      className="fixed bottom-20 right-3 z-50 flex h-[min(520px,calc(100vh-110px))] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] sm:bottom-24 sm:right-6"
      style={{ boxShadow: 'var(--shadow-overlay)' }}
    >
      {/* Header */}
      <header
        className="flex items-center justify-between gap-2 px-4 py-3 text-white"
        style={{ background: 'linear-gradient(135deg, #0F1B3D 0%, #2457D6 65%, #5B3FD0 100%)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/15 text-white">
            <AssistantRobotBadgeSvg />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold text-white">Career assistant</h2>
            <p className="truncate text-[11px] text-[#E6EAF7]">
              {aiEnabled ? 'Career guide · Optional AI tools' : 'Rule-based career guide · Read-only'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={messages.length === 0 || clearMutation.isPending}
            onClick={() => clearMutation.mutate()}
            aria-label="Delete all assistant messages"
            title="Delete all"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] px-2 text-[11px] font-medium text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete all</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimise Career assistant"
            title="Minimise"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-white hover:bg-white/15 cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Career assistant"
            title="Close"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {aiEnabled && (
        <div
          role="tablist"
          aria-label="Career assistant tools"
          className="flex items-center gap-1 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 overflow-x-auto"
        >
          {(
            [
              { id: 'chat', label: 'Chat' },
              { id: 'resume', label: 'Resume tips' },
              { id: 'cover-letter', label: 'Cover letter' },
              { id: 'mock-questions', label: 'Mock questions' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTool === tab.id}
              onClick={() => setActiveTool(tab.id)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium cursor-pointer ${
                activeTool === tab.id
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {aiEnabled && activeTool !== 'chat' ? (
        <CareerAssistantAiTools mode={activeTool} />
      ) : (
        <>
      {/* Thread */}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--color-canvas)]"
      >
        {messages.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2.5">
            <p className="text-[13px] text-[var(--color-text)]">
              Ask me about your application status, Smart match roles, missing skills, onboarding tasks, or interview prep.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_ASSISTANT_PROMPTS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => sendMutation.mutate({ content: suggestion })}
                  disabled={sendMutation.isPending}
                  className="inline-flex min-h-[34px] items-center rounded-full border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 text-[12px] font-medium text-[var(--color-primary)] hover:border-[var(--color-primary)] cursor-pointer text-left"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'USER';
            const safeActions = sanitizeAssistantActions(msg.actions ?? []);
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-[12px] px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    isUser
                      ? 'bg-[#2457D6] text-white'
                      : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]'
                  }`}
                >
                  <p>{msg.content}</p>
                  {!isUser && msg.isAiGenerated && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                      <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 font-semibold text-[var(--color-primary)]">
                        AI
                      </span>
                      <span>{msg.aiDisclaimer ?? AI_GENERATED_NOTICE}</span>
                    </div>
                  )}
                  {!isUser && safeActions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {safeActions.map((act) => (
                        <button
                          key={act.to}
                          type="button"
                          onClick={() => navigate(act.to)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-[8px] border border-[var(--color-primary)]/30 bg-[var(--color-accent-soft)] px-2.5 text-[11.5px] font-medium text-[var(--color-primary)] hover:border-[var(--color-primary)] cursor-pointer"
                        >
                          <span>{act.label}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {sendMutation.isPending && (
          <div
            data-testid="assistant-typing-indicator"
            className="inline-flex items-center gap-1.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-[12px] text-[var(--color-text-muted)]"
          >
            <span>Checking your workspace...</span>
          </div>
        )}

        {sendError && (
          <p className="rounded-[10px] border border-[var(--color-danger)]/35 bg-[var(--color-danger-soft)] px-3 py-2 text-[12px] text-[var(--color-danger)]">
            {sendError}
          </p>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Quick suggestions compact strip when chat already active */}
      {messages.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
          {SUGGESTED_ASSISTANT_PROMPTS.slice(0, 3).map((suggestion) => (
            <button
              key={`quick-${suggestion}`}
              type="button"
              onClick={() => sendMutation.mutate({ content: suggestion })}
              disabled={sendMutation.isPending}
              className="shrink-0 rounded-full border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      {/* Input bar */}
      {aiEnabled && (
        <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 space-y-1.5">
          <label className="flex items-center gap-2 text-[11.5px] font-medium text-[var(--color-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={useAiChat}
              onChange={(e) => {
                setUseAiChat(e.target.checked);
                if (!e.target.checked) setAiChatConsent(false);
              }}
              className="h-3.5 w-3.5 accent-[var(--color-primary)]"
            />
            <span>Use AI model for this reply</span>
          </label>
          {useAiChat && (
            <label className="flex items-start gap-2 text-[11px] text-[var(--color-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={aiChatConsent}
                onChange={(e) => setAiChatConsent(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-[var(--color-primary)]"
              />
              <span>
                I consent to send this prompt and my workspace summary to the AI model.{' '}
                {AI_GENERATED_NOTICE}
              </span>
            </label>
          )}
        </div>
      )}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface)] p-3"
      >
        <input
          ref={inputRef}
          type="text"
          aria-label="Ask Career assistant"
          placeholder="e.g. What is my application status?"
          value={prompt}
          maxLength={500}
          onChange={(e) => setPrompt(e.target.value)}
          className="min-h-[44px] flex-1 rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-canvas)] px-3 text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={!prompt.trim() || sendMutation.isPending || (aiEnabled && useAiChat && !aiChatConsent)}
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] text-white disabled:opacity-50 cursor-pointer"
          style={{ background: 'var(--gradient-brand)' }}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
        </>
      )}
    </section>
  );
}

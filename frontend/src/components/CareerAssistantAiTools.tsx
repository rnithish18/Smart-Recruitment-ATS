import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AI_GENERATED_NOTICE,
  type AiCoverLetterDraftResponse,
  type AiMockInterviewResponse,
  type AiResumeSuggestionsResponse,
} from '@ats/shared';
import { ApiClientError, apiRequest } from '../lib/api';

export type AssistantToolMode = 'resume' | 'cover-letter' | 'mock-questions';

export function CareerAssistantAiTools({ mode }: { mode: AssistantToolMode }) {
  const [targetRole, setTargetRole] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [notes, setNotes] = useState('');
  const [tone, setTone] = useState<'professional' | 'concise' | 'enthusiastic'>('professional');
  const [consent, setConsent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resumeMutation = useMutation({
    mutationFn: () =>
      apiRequest<AiResumeSuggestionsResponse>('/api/me/ai/resume-suggestions', {
        method: 'POST',
        body: JSON.stringify({
          targetRole: targetRole.trim(),
          focusNotes: notes.trim() || undefined,
          aiConsent: true,
        }),
      }),
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Request failed.'),
    onSuccess: () => setErrorMsg(null),
  });

  const coverMutation = useMutation({
    mutationFn: () =>
      apiRequest<AiCoverLetterDraftResponse>('/api/me/ai/cover-letter-draft', {
        method: 'POST',
        body: JSON.stringify({
          targetTitle: targetRole.trim(),
          companyName: companyName.trim() || undefined,
          tone,
          keyPoints: notes.trim() || undefined,
          aiConsent: true,
        }),
      }),
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Request failed.'),
    onSuccess: () => setErrorMsg(null),
  });

  const mockMutation = useMutation({
    mutationFn: () =>
      apiRequest<AiMockInterviewResponse>('/api/me/ai/mock-interview-questions', {
        method: 'POST',
        body: JSON.stringify({
          targetRole: targetRole.trim(),
          focusArea: notes.trim() || undefined,
          count: 4,
          aiConsent: true,
        }),
      }),
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Request failed.'),
    onSuccess: () => setErrorMsg(null),
  });

  const isPending =
    resumeMutation.isPending || coverMutation.isPending || mockMutation.isPending;

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRole.trim() || !consent || isPending) return;
    if (mode === 'resume') resumeMutation.mutate();
    else if (mode === 'cover-letter') coverMutation.mutate();
    else mockMutation.mutate();
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--color-canvas)] p-4 space-y-3 text-[13px]">
      <form
        onSubmit={handleGenerate}
        className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--color-text)]">
            {mode === 'resume'
              ? 'AI resume suggestions'
              : mode === 'cover-letter'
                ? 'AI cover letter draft'
                : 'AI mock interview questions'}
          </span>
          <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
            AI
          </span>
        </div>

        <label className="block space-y-1">
          <span className="text-[12px] font-medium text-[var(--color-text)]">Target role</span>
          <input
            type="text"
            required
            placeholder="e.g. Backend Engineer"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            className="min-h-[38px] w-full rounded-[8px] border border-[var(--color-input-border)] bg-[var(--color-canvas)] px-2.5 text-[13px] text-[var(--color-text)]"
          />
        </label>

        {mode === 'cover-letter' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--color-text)]">
                Company (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. Tidewell Labs"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--color-input-border)] bg-[var(--color-canvas)] px-2.5 text-[13px] text-[var(--color-text)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--color-text)]">Tone</span>
              <select
                value={tone}
                onChange={(e) =>
                  setTone(e.target.value as 'professional' | 'concise' | 'enthusiastic')
                }
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--color-input-border)] bg-[var(--color-canvas)] px-2 text-[13px] text-[var(--color-text)]"
              >
                <option value="professional">Professional</option>
                <option value="concise">Concise</option>
                <option value="enthusiastic">Enthusiastic</option>
              </select>
            </label>
          </div>
        )}

        <label className="block space-y-1">
          <span className="text-[12px] font-medium text-[var(--color-text)]">
            {mode === 'mock-questions' ? 'Focus area (optional)' : 'Key notes (optional)'}
          </span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. API design, TypeScript, testing"
            className="w-full rounded-[8px] border border-[var(--color-input-border)] bg-[var(--color-canvas)] p-2 text-[13px] text-[var(--color-text)]"
          />
        </label>

        <label className="flex items-start gap-2 text-[11.5px] text-[var(--color-text-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
          />
          <span>
            I consent to send my role prompt and profile skills to the configured AI model (no
            email or phone shared). {AI_GENERATED_NOTICE}
          </span>
        </label>

        <button
          type="submit"
          disabled={!targetRole.trim() || !consent || isPending}
          className="w-full min-h-[38px] rounded-[8px] px-3 text-[12.5px] font-medium text-white disabled:opacity-50 cursor-pointer"
          style={{ background: 'var(--gradient-brand)' }}
        >
          {isPending ? 'Generating...' : 'Generate with AI'}
        </button>
      </form>

      {errorMsg && (
        <p className="rounded-[10px] border border-[var(--color-danger)]/35 bg-[var(--color-danger-soft)] px-3 py-2 text-[12px] text-[var(--color-danger)]">
          {errorMsg}
        </p>
      )}

      {mode === 'resume' && resumeMutation.data && (
        <div
          data-testid="ai-resume-result"
          className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
              AI
            </span>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {resumeMutation.data.disclaimer}
            </span>
          </div>
          <p className="font-medium text-[var(--color-text)]">{resumeMutation.data.summary}</p>
          <ul className="list-disc pl-4 space-y-1 text-[12.5px] text-[var(--color-text)]">
            {resumeMutation.data.suggestions.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {mode === 'cover-letter' && coverMutation.data && (
        <div
          data-testid="ai-cover-letter-result"
          className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
              AI
            </span>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {coverMutation.data.disclaimer}
            </span>
          </div>
          <pre className="whitespace-pre-wrap font-[var(--font-sans)] text-[12.5px] leading-relaxed text-[var(--color-text)]">
            {coverMutation.data.draft}
          </pre>
        </div>
      )}

      {mode === 'mock-questions' && mockMutation.data && (
        <div
          data-testid="ai-mock-questions-result"
          className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
              AI
            </span>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {mockMutation.data.disclaimer}
            </span>
          </div>
          <ol className="list-decimal pl-4 space-y-2 text-[12.5px]">
            {mockMutation.data.questions.map((q, idx) => (
              <li key={idx} className="space-y-0.5 text-[var(--color-text)]">
                <p className="font-medium">{q.question}</p>
                <p className="text-[11px] text-[var(--color-text-muted)]">Focus: {q.focus}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

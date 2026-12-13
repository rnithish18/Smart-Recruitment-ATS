import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { PublicFooter } from '../components/layout/PublicFooter';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Badge, Button, Checkbox, ErrorState, Skeleton, Textarea } from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface PublicReferencePrompt {
  status: 'PENDING' | 'SUBMITTED' | 'EXPIRED' | 'CANCELLED';
  refereeName: string;
  relationship: string;
  candidateName: string;
  jobTitle: string;
  companyName: string;
  expiresAt: string;
  respondedAt: string | null;
}

export function PublicReferencePage() {
  const { token } = useParams();
  const { t } = useLanguage();
  const [feedbackText, setFeedbackText] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [submittedDone, setSubmittedDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const promptQuery = useQuery({
    queryKey: ['public', 'reference', token],
    queryFn: () =>
      apiRequest<{ reference: PublicReferencePrompt }>(`/api/public/references/${token}`),
    enabled: Boolean(token),
    retry: false,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/public/references/${token}`, {
        method: 'POST',
        body: JSON.stringify({
          feedbackText: feedbackText.trim(),
          consentConfirmed: true,
        }),
      }),
    onSuccess: () => {
      setFormError(null);
      setSubmittedDone(true);
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Could not submit reference feedback.',
      );
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!consentConfirmed) {
      setFormError(t('references.consentLabel'));
      return;
    }
    if (feedbackText.trim().length < 10) {
      setFormError('Enter at least 10 characters of feedback.');
      return;
    }
    setFormError(null);
    submitMutation.mutate();
  };

  const refData = promptQuery.data?.reference;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-[680px] flex-1 px-4 py-10">
        <div className="saas-card p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-[24px] font-semibold text-[var(--color-text)]">
              {t('references.publicTitle')}
            </h1>
          </div>

          {promptQuery.isLoading && <Skeleton className="h-36 w-full" />}
          {promptQuery.isError && (
            <ErrorState
              message={
                promptQuery.error instanceof ApiClientError
                  ? promptQuery.error.message
                  : 'Reference link is invalid or has expired.'
              }
            />
          )}

          {refData && (submittedDone || refData.status === 'SUBMITTED') && (
            <div className="rounded-[12px] border border-[var(--color-success)]/35 bg-[var(--color-success-soft)] p-4 text-[14px] text-[var(--color-success)]">
              {t('references.submittedNote')}
            </div>
          )}

          {refData && refData.status === 'PENDING' && !submittedDone && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 text-[13px] space-y-1">
                <p className="font-semibold text-[var(--color-text)]">
                  {refData.companyName} · {refData.jobTitle}
                </p>
                <p className="text-[var(--color-text-muted)]">
                  Candidate: {refData.candidateName} · Referee: {refData.refereeName} (
                  {refData.relationship})
                </p>
                <div className="pt-1">
                  <Badge tone="info">
                    Expires {new Date(refData.expiresAt).toLocaleDateString('en-IN')}
                  </Badge>
                </div>
              </div>

              {formError && <ErrorState message={formError} />}

              <Textarea
                label={t('references.feedbackLabel')}
                rows={4}
                required
                minLength={10}
                maxLength={2000}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
              />

              <Checkbox
                label={t('references.consentLabel')}
                checked={consentConfirmed}
                onCheckedChange={setConsentConfirmed}
              />

              <div className="flex justify-end">
                <Button type="submit" variant="primary" loading={submitMutation.isPending}>
                  {t('references.submitBtn')}
                </Button>
              </div>
            </form>
          )}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

import { ShieldCheck, FileText, Trash2, Download, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CURRENT_PRIVACY_NOTICE_VERSION } from '@ats/shared';
import { PublicFooter } from '../components/layout/PublicFooter';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Badge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useRuntimeConfig } from '../context/RuntimeContext';
import { usePageSeo } from '../lib/seo';

export function PrivacyNoticePage() {
  const { user } = useAuth();
  const { demoMode, maxUploadMb, dataRetentionDays, privacyContactEmail, mailMode } =
    useRuntimeConfig();

  usePageSeo({
    title: 'Privacy notice | Smart Recruitment ATS',
    description:
      'How candidate accounts, resumes, applications, retention periods, exports, and account deletions are handled.',
    canonicalPath: '/privacy',
  });

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />

      <section className="text-white" style={{ background: 'var(--gradient-brand)' }}>
        <div className="mx-auto max-w-[1000px] space-y-2 px-4 py-7 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">Notice version {CURRENT_PRIVACY_NOTICE_VERSION}</Badge>
            {demoMode && <Badge tone="warning">Demo environment active</Badge>}
          </div>
          <h1 className="text-[28px] font-semibold leading-tight text-white sm:text-[32px]">
            Privacy notice and data handling
          </h1>
          <p className="max-w-[700px] text-[14px] text-white/90">
            Plain-language summary of what recruitment data is stored, who can view it, how long it is kept, and how you can export or erase your account.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-[1000px] space-y-6 px-4 py-8 sm:px-6">
        {demoMode && (
          <div
            role="note"
            className="rounded-[12px] border border-[var(--color-warning)]/30 bg-[var(--color-warning-soft)] px-4 py-3 text-[13px] text-[var(--color-warning)]"
          >
            Demo mode is enabled (`DEMO_MODE=true`). Register and test using synthetic sample data only; do not upload real personal identification or confidential resumes.
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <section className="saas-card space-y-3 p-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--color-info-soft)] text-[var(--color-primary)]">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                What data we collect
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-[14px] text-[var(--color-text-muted)]">
              <li>Account credentials (name, email, salted argon2id password hash, and privacy consent timestamp).</li>
              <li>Candidate profile details you choose to add (headline, city, skills, education, work history, projects, certifications, and links).</li>
              <li>Uploaded PDF/DOCX resumes and verification files (capped at {maxUploadMb} MB, checked by file signature, stored privately outside web roots).</li>
              <li>Application stage updates, interview notes shared with you, messages, and offer records. Bank details are never collected.</li>
            </ul>
          </section>

          <section className="saas-card space-y-3 p-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--color-success-soft)] text-[var(--color-success)]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                Who sees your information
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-[14px] text-[var(--color-text-muted)]">
              <li>Authorized HR and Admin staff at a company can view only applications submitted to their own company. Cross-company and cross-candidate lookups return 404.</li>
              <li>Profile photos are hidden from recruiters by default unless you explicitly turn sharing on in your profile.</li>
              <li>Match tips ("Smart match"), skill gaps, and Career assistant guidance run via deterministic rules. Hiring teams never see candidate match scores, peer rankings, or assistant chat history.</li>
              <li>Email notifications are currently configured in {mailMode === 'smtp' ? 'SMTP delivery mode' : 'simulated local mode (MAIL_MODE=simulated)'}.</li>
            </ul>
          </section>

          <section className="saas-card space-y-3 p-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--color-warning-soft)] text-[var(--color-warning)]">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                Data retention
              </h2>
            </div>
            <p className="text-[14px] text-[var(--color-text-muted)]">
              The default retention window is <strong className="text-[var(--color-text)]">{dataRetentionDays} days</strong> from the completion or withdrawal of closed hiring activity (companies may set a tailored policy between 30 and 3650 days). Administrators can preview and purge aged cover notes, notification logs, and abandoned application drafts past the retention cutoff.
            </p>
          </section>

          <section className="saas-card space-y-3 p-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--color-violet)]/12 text-[var(--color-violet)]">
                <Download className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                Your export and deletion rights
              </h2>
            </div>
            <ul className="list-disc space-y-2 pl-5 text-[14px] text-[var(--color-text-muted)]">
              <li>
                <strong className="text-[var(--color-text)]">Download your data:</strong> candidates can download a structured JSON export of their profile, consent timestamp, applications, resumes metadata, messages, alerts, and onboarding records anytime.
              </li>
              <li>
                <strong className="text-[var(--color-text)]">Delete your account:</strong> deleting your account immediately removes profile fields, resumes, photo bytes, onboarding documents, alerts, sessions, and credentials; de-identified hiring stage timestamps remain for employer compliance.
              </li>
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              {user?.role === 'CANDIDATE' ? (
                <Link
                  to="/candidate/profile#data-privacy"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium text-white"
                  style={{ background: 'var(--gradient-brand)' }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Manage export and deletion
                </Link>
              ) : (
                <Link
                  to="/register"
                  className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  Go to registration
                </Link>
              )}
              <Link
                to="/jobs"
                className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                Browse open roles
              </Link>
            </div>
          </section>
        </div>

        <section className="saas-card p-6 text-[14px] text-[var(--color-text-muted)]">
          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
            Privacy questions and contact
          </h2>
          <p className="mt-1">
            For data corrections, retention questions, or privacy inquiries, contact{' '}
            <span className="font-medium text-[var(--color-text)]">{privacyContactEmail}</span>.
          </p>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

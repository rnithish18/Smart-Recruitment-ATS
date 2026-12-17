import { Link } from 'react-router-dom';
import { BookOpen, KeyRound, ShieldCheck } from 'lucide-react';
import { StaffShell } from '../components/layout/AppShell';
import { Badge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export function PublicApiDocsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://smart-recruitment-ats-backend-five.vercel.app';

  const curlExample = `curl -sS -H "Authorization: Bearer <YOUR_API_KEY>" \\\n  "${origin}/api/v1/jobs?page=1&pageSize=20"`;

  return (
    <StaffShell title={t('apiDocs.pageTitle')} fullWidth>
      <div className="space-y-6">
        <section
          className="rounded-[16px] border border-[var(--color-border)] px-6 py-5"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
                {t('apiDocs.pageTitle')}
              </h2>
              <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
                {t('apiDocs.subtitle')}
              </p>
            </div>
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin/company"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {t('apiDocs.manageKeysLink')}
              </Link>
            )}
          </div>
        </section>

        <section className="saas-card p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
              {t('apiDocs.authTitle')}
            </h3>
          </div>
          <p className="text-[13px] text-[var(--color-text-muted)] leading-relaxed">
            {t('apiDocs.authDesc')}
          </p>
        </section>

        <section className="saas-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
              {t('apiDocs.endpointsTitle')}
            </h3>
          </div>
          <div className="divide-y divide-[var(--color-border)] rounded-[12px] border border-[var(--color-border)]">
            {[
              {
                method: 'GET',
                path: '/api/v1/jobs?page=1&pageSize=20',
                scope: 'jobs:read',
                desc: 'Paginated open jobs for your company.',
              },
              {
                method: 'GET',
                path: '/api/v1/jobs/:slug',
                scope: 'jobs:read',
                desc: 'Single open job detail by slug.',
              },
              {
                method: 'GET',
                path: '/api/v1/feed.json',
                scope: 'feed:read',
                desc: 'JSON Feed 1.1 of open roles.',
              },
              {
                method: 'GET',
                path: '/api/v1/feed.rss',
                scope: 'feed:read',
                desc: 'RSS 2.0 XML feed of open roles.',
              },
            ].map((ep) => (
              <div
                key={ep.path}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">{ep.method}</Badge>
                    <code className="font-mono text-[12px] text-[var(--color-text)]">{ep.path}</code>
                  </div>
                  <p className="text-[12px] text-[var(--color-text-muted)]">{ep.desc}</p>
                </div>
                <Badge tone="neutral">{ep.scope}</Badge>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="saas-card p-6 space-y-3">
            <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
              {t('apiDocs.scopesTitle')}
            </h3>
            <ul className="space-y-2 text-[13px] text-[var(--color-text-muted)]">
              <li>
                <code className="font-mono text-[var(--color-text)]">jobs:read</code> — Read open
                postings via <code className="font-mono">/api/v1/jobs</code>
              </li>
              <li>
                <code className="font-mono text-[var(--color-text)]">feed:read</code> — Read JSON
                and RSS job feeds
              </li>
            </ul>
          </section>

          <section className="saas-card p-6 space-y-3">
            <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
              {t('apiDocs.rateLimitsTitle')}
            </h3>
            <p className="text-[13px] text-[var(--color-text-muted)] leading-relaxed">
              {t('apiDocs.rateLimitsDesc')}
            </p>
          </section>
        </div>

        <section className="saas-card p-6 space-y-3">
          <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
            {t('apiDocs.exampleTitle')}
          </h3>
          <pre
            tabIndex={0}
            aria-label={t('apiDocs.exampleTitle')}
            className="overflow-x-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-4 font-mono text-[12px] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
          >
            {curlExample}
          </pre>
        </section>
      </div>
    </StaffShell>
  );
}

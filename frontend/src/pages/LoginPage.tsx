import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { BarChart3, CheckCircle2, Lock, MousePointerClick } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { loginSchema, type LoginInput } from '@ats/shared';
import { PublicFooter } from '../components/layout/PublicFooter';
import { PublicHeader } from '../components/layout/PublicHeader';
import { BrandLogo, Button, ErrorState, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useRuntimeConfig } from '../context/RuntimeContext';
import { ApiClientError } from '../lib/api';
import { usePageSeo } from '../lib/seo';

const INTRO_POINTS = [
  { icon: CheckCircle2, label: 'Smart match (rule-based)' },
  { icon: MousePointerClick, label: 'One-click apply' },
  { icon: BarChart3, label: 'Hiring analytics' },
  { icon: Lock, label: 'Secure uploads' },
];

const OAUTH_ERROR_KEYS = {
  google_access_denied: 'auth.googleAccessDenied',
  google_state_expired: 'auth.googleStateExpired',
  google_state_invalid: 'auth.googleStateInvalid',
  google_email_unverified: 'auth.googleEmailUnverified',
  google_unverified_local: 'auth.googleUnverifiedLocal',
  google_account_conflict: 'auth.googleAccountConflict',
  google_provider_error: 'auth.googleProviderError',
  google_session_failed: 'auth.googleSessionFailed',
  google_signin_failed: 'auth.googleFailed',
} as const;

function isSafeRelativeReturnTo(value: string | null): value is string {
  if (!value) return false;
  return (
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/\\') &&
    !value.includes('\\') &&
    !value.includes('@') &&
    !value.includes(':')
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const { googleAuthEnabled } = useRuntimeConfig();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const oauthError = searchParams.get('oauth_error');
  const rawReturnTo = searchParams.get('returnTo');
  const [formError, setFormError] = useState<string | null>(null);

  const oauthErrorMessage = oauthError
    ? t(
        oauthError in OAUTH_ERROR_KEYS
          ? OAUTH_ERROR_KEYS[oauthError as keyof typeof OAUTH_ERROR_KEYS]
          : 'auth.googleFailed',
      )
    : null;
  const activeError = formError ?? oauthErrorMessage;
  const googleAuthHref = isSafeRelativeReturnTo(rawReturnTo)
    ? `/api/auth/google?returnTo=${encodeURIComponent(rawReturnTo)}`
    : '/api/auth/google';

  usePageSeo({
    title: 'Sign in | Smart Recruitment ATS',
    description:
      'Sign in to Smart Recruitment ATS to manage applications, interviews, onboarding tasks, and hiring pipelines.',
    canonicalPath: '/login',
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    setFormError(null);
    try {
      const user = await login(values);
      if (user.mustChangePassword) {
        navigate('/change-password');
        return;
      }
      if (user.role === 'ADMIN') navigate('/admin');
      else if (user.role === 'HR') navigate('/hr');
      else navigate('/candidate');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('Could not sign in. Try again.');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />

      {/* Slim brand gradient intro band */}
      <section className="text-white" style={{ background: 'var(--gradient-brand)' }}>
        <div className="mx-auto flex max-w-[1000px] flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3.5 py-1">
            <BrandLogo alt="Smart Recruitment ATS" />
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-wide text-white/95">
                Hire smarter. Grow faster.
              </p>
              <p className="text-[16px] font-semibold text-white">
                Structured recruitment for candidates and hiring teams
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-[12px] text-white/95">
            {INTRO_POINTS.map((p) => {
              const Icon = p.icon;
              return (
                <span
                  key={p.label}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1B3D]/35 px-3 py-1"
                >
                  <Icon className="h-3.5 w-3.5" />
                  {p.label}
                </span>
              );
            })}
          </div>
        </div>
      </section>

      <div className="flex items-center justify-center px-4 py-10">
        <div className="saas-card w-full max-w-[420px] p-6">
          <div className="mb-6">
            <Link to="/" className="text-[13px] font-medium text-[var(--color-primary)] hover:underline">
              Back to job board
            </Link>
            <h1 className="mt-3 text-[28px] font-semibold leading-tight text-[var(--color-text)]">
              Sign in
            </h1>
            <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
              Access your candidate, HR, or admin workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {activeError && <ErrorState message={activeError} />}

            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="flex justify-end">
              <Link
                to="/forgot-password"
                className="text-[12px] font-medium text-[var(--color-primary)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={isSubmitting}
              loadingText="Signing in..."
            >
              {t('nav.signIn')}
            </Button>
          </form>

          {googleAuthEnabled && (
            <div className="mt-4 space-y-3 border-t border-[var(--color-border)] pt-4">
              <a
                href={googleAuthHref}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[14px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                {t('auth.continueWithGoogle')}
              </a>
            </div>
          )}

          <p className="mt-6 border-t border-[var(--color-border)] pt-4 text-[13px] text-[var(--color-text-muted)]">
            Looking for a role?{' '}
            <Link to="/register" className="font-medium text-[var(--color-primary)] hover:underline">
              Create a candidate account
            </Link>
          </p>
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}

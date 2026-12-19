import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { registerSchema, type RegisterInput } from '@ats/shared';
import { PublicFooter } from '../components/layout/PublicFooter';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Button, Checkbox, ErrorState, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useRuntimeConfig } from '../context/RuntimeContext';
import { ApiClientError } from '../lib/api';

export function RegisterPage() {
  const { register: registerCandidate } = useAuth();
  const { demoMode, googleAuthEnabled } = useRuntimeConfig();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      privacyAccepted: false as unknown as true,
    },
  });

  const onSubmit = async (values: RegisterInput) => {
    setFormError(null);
    try {
      await registerCandidate(values);
      navigate('/candidate');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields) {
          for (const [k, msg] of Object.entries(err.fields)) {
            if (
              k === 'email' ||
              k === 'password' ||
              k === 'fullName' ||
              k === 'privacyAccepted'
            ) {
              setError(k, { message: msg });
            }
          }
        }
        setFormError(err.message);
      } else {
        setFormError('Could not create account. Try again.');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />
      <section className="text-white" style={{ background: 'var(--gradient-brand)' }}>
        <div className="mx-auto max-w-[1000px] px-4 py-5 sm:px-6">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-white/90">
            Hire smarter. Grow faster.
          </p>
          <p className="text-[16px] font-semibold text-white">
            Create your candidate profile to match open roles and track interviews
          </p>
        </div>
      </section>

      <div className="flex items-center justify-center px-4 py-10">
        <div className="saas-card w-full max-w-[420px] p-6">
          <div className="mb-6">
            <Link to="/" className="text-[13px] font-medium text-[var(--color-primary)] hover:underline">
              Back to job board
            </Link>
            <h1 className="mt-3 text-[28px] font-semibold leading-tight text-[var(--color-text)]">
              Create candidate account
            </h1>
            <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
              Apply to open positions and track your application status.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {demoMode && (
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-[10px] border border-[var(--color-warning)]/30 bg-[var(--color-warning-soft)] px-3.5 py-2.5 text-[12px] text-[var(--color-warning)]"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Demo environment: register using synthetic details only. Do not enter real personal information or upload real documents.
                </span>
              </div>
            )}
            {formError && <ErrorState message={formError} />}

            <Input
              label="Full name"
              autoComplete="name"
              error={errors.fullName?.message}
              {...register('fullName')}
            />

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
              autoComplete="new-password"
              hint="At least 10 characters"
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="space-y-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)]/70 px-3 py-2.5">
              <div className="flex items-start gap-2.5">
                <Controller
                  name="privacyAccepted"
                  control={control}
                  render={({ field }) => (
                    <Checkbox
                      ref={field.ref}
                      id="privacy-consent"
                      label=""
                      aria-label="I accept the Privacy notice and consent to recruitment data processing"
                      aria-invalid={errors.privacyAccepted ? true : undefined}
                      aria-describedby={errors.privacyAccepted ? 'privacy-consent-error' : undefined}
                      checked={field.value === true}
                      onCheckedChange={(checked) => field.onChange(checked)}
                    />
                  )}
                />
                <label
                  htmlFor="privacy-consent"
                  className="cursor-pointer pt-1 text-[13px] leading-snug text-[var(--color-text)]"
                >
                  I have read the{' '}
                  <Link
                    to="/privacy"
                    className="font-medium text-[var(--color-primary)] underline-offset-2 hover:underline"
                  >
                    Privacy notice
                  </Link>{' '}
                  and consent to process my profile, resumes, and applications.
                </label>
              </div>
              {errors.privacyAccepted?.message && (
                <p
                  id="privacy-consent-error"
                  role="alert"
                  className="text-[12px] font-medium text-[var(--color-danger)]"
                >
                  {errors.privacyAccepted.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={isSubmitting}
              loadingText="Creating account..."
            >
              Create account
            </Button>
          </form>

          {googleAuthEnabled && (
            <div className="mt-4 space-y-3 border-t border-[var(--color-border)] pt-4">
              <a
                href="/api/auth/google"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[14px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                {t('auth.continueWithGoogle')}
              </a>
            </div>
          )}

          <p className="mt-6 border-t border-[var(--color-border)] pt-4 text-[13px] text-[var(--color-text-muted)]">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-[var(--color-primary)] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { registerSchema, type RegisterInput } from '@ats/shared';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Button, ErrorState, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useRuntimeConfig } from '../context/RuntimeContext';
import { ApiClientError } from '../lib/api';

export function RegisterPage() {
  const { register: registerCandidate } = useAuth();
  const { demoMode } = useRuntimeConfig();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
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
            if (k === 'email' || k === 'password' || k === 'fullName') {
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

          <p className="mt-6 border-t border-[var(--color-border)] pt-4 text-[13px] text-[var(--color-text-muted)]">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-[var(--color-primary)] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

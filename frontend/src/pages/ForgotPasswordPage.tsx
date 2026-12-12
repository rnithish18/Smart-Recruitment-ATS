import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@ats/shared';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Badge, Button, ErrorState, Input } from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface ForgotResponse {
  message: string;
  simulated: boolean;
  statusLabel: string;
}

export function ForgotPasswordPage() {
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<ForgotResponse | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setFormError(null);
    try {
      const res = await apiRequest<ForgotResponse>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setResult(res);
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Could not process reset request.',
      );
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />
      <div className="flex items-center justify-center px-4 py-12">
        <div className="saas-card w-full max-w-[440px] space-y-5 p-6">
          <div>
            <Link
              to="/login"
              className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
            >
              Back to sign in
            </Link>
            <h1 className="mt-3 text-[26px] font-semibold leading-tight text-[var(--color-text)]">
              Forgot password
            </h1>
            <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
              Enter your account email to create a short-lived password reset link.
            </p>
          </div>

          {result ? (
            <div className="space-y-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-sunken)]/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={result.simulated ? 'warning' : 'success'}>
                  {result.simulated ? 'Simulated, not sent' : 'Sent'}
                </Badge>
                <span className="text-[12px] text-[var(--color-text-muted)]">
                  {result.statusLabel}
                </span>
              </div>
              <p className="text-[14px] text-[var(--color-text)]">{result.message}</p>
              <p className="text-[12px] text-[var(--color-text-muted)]">
                {result.simulated
                  ? 'In simulated mode (MAIL_MODE=simulated), external email is not sent. '
                  : 'Check your email inbox for the reset link. '}
                Already have a reset token?{' '}
                <Link
                  to="/reset-password"
                  className="font-medium text-[var(--color-primary)] hover:underline"
                >
                  Open reset form
                </Link>
                .
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {formError && <ErrorState message={formError} />}
              <Input
                label="Email address"
                type="email"
                autoComplete="email"
                error={errors.email?.message}
                {...register('email')}
              />
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={isSubmitting}
                loadingText="Submitting..."
              >
                Request password reset
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

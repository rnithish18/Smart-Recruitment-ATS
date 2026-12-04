import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Badge, Button, ErrorState, Input } from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

const resetFormSchema = z
  .object({
    token: z.string().trim().min(16, 'Enter the reset token from the link'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().min(8, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetFormValues = z.infer<typeof resetFormSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetFormSchema),
    defaultValues: { token: initialToken, newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ResetFormValues) => {
    setFormError(null);
    try {
      await apiRequest<{ reset: boolean }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: values.token.trim(),
          newPassword: values.newPassword,
        }),
      });
      setCompleted(true);
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reset password. The token may be invalid or expired.',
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
              Reset password
            </h1>
            <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
              Choose a new password for your Smart Recruitment ATS account.
            </p>
          </div>

          {completed ? (
            <div className="space-y-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-success-soft)]/50 p-4">
              <Badge tone="success">Password updated</Badge>
              <p className="text-[14px] text-[var(--color-text)]">
                Your password has been updated and active sessions were refreshed. Sign in with your new password.
              </p>
              <Link
                to="/login"
                className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                style={{ backgroundImage: 'var(--gradient-brand)' }}
              >
                Go to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {formError && <ErrorState message={formError} />}
              <Input
                label="Reset token"
                placeholder="Paste reset token"
                error={errors.token?.message}
                {...register('token')}
              />
              <Input
                label="New password"
                type="password"
                autoComplete="new-password"
                error={errors.newPassword?.message}
                {...register('newPassword')}
              />
              <Input
                label="Confirm new password"
                type="password"
                autoComplete="new-password"
                error={errors.confirmPassword?.message}
                {...register('confirmPassword')}
              />
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={isSubmitting}
                loadingText="Updating password..."
              >
                Reset password
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { changePasswordSchema, type ChangePasswordInput } from '@ats/shared';
import { Button, ErrorState, Input, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../lib/api';

export function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
  });

  const onSubmit = async (values: ChangePasswordInput) => {
    setFormError(null);
    try {
      const updated = await changePassword(values);
      showToast('Password updated');
      if (updated.role === 'ADMIN') navigate('/admin');
      else if (updated.role === 'HR') navigate('/hr');
      else navigate('/candidate');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields?.currentPassword) {
          setError('currentPassword', { message: err.fields.currentPassword });
        }
        setFormError(err.message);
      } else {
        setFormError('Could not update password. Try again.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-4 py-8">
      <div className="w-full max-w-[420px] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <h1 className="text-[24px] font-semibold text-[var(--color-text)]">Change password</h1>
        <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
          {user?.mustChangePassword
            ? 'You signed in with a temporary password. Set a new password before continuing.'
            : 'Update the password for your account.'}
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {formError && <ErrorState message={formError} />}

          <Input
            label="Current password"
            type="password"
            autoComplete="current-password"
            error={errors.currentPassword?.message}
            {...register('currentPassword')}
          />

          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters"
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />

          <div className="flex items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="quiet"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
            >
              Sign out
            </Button>
            <Button type="submit" variant="primary" loading={isSubmitting} loadingText="Saving...">
              Update password
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

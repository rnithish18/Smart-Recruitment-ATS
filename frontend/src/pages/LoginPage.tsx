import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { loginSchema, type LoginInput } from '@ats/shared';
import { Button, ErrorState, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../lib/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);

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
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-4 py-8">
      <div className="w-full max-w-[420px] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <div className="mb-6">
          <Link to="/" className="text-[13px] font-medium text-[var(--color-accent)] hover:underline">
            Back to job board
          </Link>
          <h1 className="mt-3 text-[24px] font-semibold text-[var(--color-text)]">Sign in</h1>
          <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
            Access your candidate, HR, or admin workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError && <ErrorState message={formError} />}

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

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            loading={isSubmitting}
            loadingText="Signing in..."
          >
            Sign in
          </Button>
        </form>

        <p className="mt-6 border-t border-[var(--color-border)] pt-4 text-[13px] text-[var(--color-text-muted)]">
          Looking for a role?{' '}
          <Link to="/register" className="font-medium text-[var(--color-accent)] hover:underline">
            Create a candidate account
          </Link>
        </p>
      </div>
    </div>
  );
}

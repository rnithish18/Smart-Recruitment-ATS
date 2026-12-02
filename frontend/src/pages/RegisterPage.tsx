import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { registerSchema, type RegisterInput } from '@ats/shared';
import { Button, ErrorState, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../lib/api';

export function RegisterPage() {
  const { register: registerCandidate } = useAuth();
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
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-4 py-8">
      <div className="w-full max-w-[420px] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <div className="mb-6">
          <Link to="/" className="text-[13px] font-medium text-[var(--color-accent)] hover:underline">
            Back to job board
          </Link>
          <h1 className="mt-3 text-[24px] font-semibold text-[var(--color-text)]">
            Create candidate account
          </h1>
          <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
            Apply to open positions and track your application status.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
          <Link to="/login" className="font-medium text-[var(--color-accent)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

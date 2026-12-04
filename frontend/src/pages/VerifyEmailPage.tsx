import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PublicHeader } from '../components/layout/PublicHeader';
import { Badge, Button, ErrorState, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const { user, refreshUser } = useAuth();
  const [token, setToken] = useState(initialToken);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  const verifyWithToken = async (rawToken: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: rawToken.trim() }),
      });
      await refreshUser();
      setVerified(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not verify email. The token may be invalid or expired.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      void verifyWithToken(initialToken);
    }
    // run only on initial mount when URL includes ?token=...
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const workspaceHref =
    user?.role === 'ADMIN' ? '/admin' : user?.role === 'HR' ? '/hr' : user ? '/candidate' : '/login';

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <PublicHeader />
      <div className="flex items-center justify-center px-4 py-12">
        <div className="saas-card w-full max-w-[440px] space-y-5 p-6">
          <div>
            <Link
              to={workspaceHref}
              className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
            >
              {user ? 'Return to workspace' : 'Back to sign in'}
            </Link>
            <h1 className="mt-3 text-[26px] font-semibold leading-tight text-[var(--color-text)]">
              Verify email
            </h1>
            <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
              Confirm your email verification token to mark your account address as verified.
            </p>
          </div>

          {verified ? (
            <div className="space-y-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-success-soft)]/50 p-4">
              <Badge tone="success">Email verified</Badge>
              <p className="text-[14px] text-[var(--color-text)]">
                Your email address is now verified.
              </p>
              <Link
                to={workspaceHref}
                className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                style={{ backgroundImage: 'var(--gradient-brand)' }}
              >
                Continue
              </Link>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verifyWithToken(token);
              }}
              className="space-y-4"
            >
              {error && <ErrorState message={error} />}
              <Input
                label="Verification token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste verification token"
              />
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={submitting}
                disabled={token.trim().length < 16}
                loadingText="Verifying..."
              >
                Verify email address
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

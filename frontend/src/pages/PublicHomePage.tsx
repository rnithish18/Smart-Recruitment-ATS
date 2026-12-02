import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function PublicHomePage() {
  const { user } = useAuth();

  const workspaceLink =
    user?.role === 'ADMIN'
      ? '/admin'
      : user?.role === 'HR'
        ? '/hr'
        : user?.role === 'CANDIDATE'
          ? '/candidate'
          : null;

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="text-[15px] font-semibold text-[var(--color-text)]">
            Smart Recruitment ATS
          </Link>
          <div className="flex items-center gap-3">
            {workspaceLink ? (
              <Link
                to={workspaceLink}
                className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
              >
                Open workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[13px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
        <div className="max-w-[640px] space-y-3">
          <h1 className="text-[28px] font-semibold leading-tight text-[var(--color-text)]">
            Open positions at hiring companies
          </h1>
          <p className="text-[14px] text-[var(--color-text-muted)]">
            Search published roles, submit your application, and follow every stage from screening
            to onboarding.
          </p>
          <div className="pt-2">
            <Link
              to="/jobs"
              className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
            >
              Browse open jobs
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

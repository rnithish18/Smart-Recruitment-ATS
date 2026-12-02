import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function PublicHeader() {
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
    <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="text-[15px] font-semibold text-[var(--color-text)]">
            Smart Recruitment ATS
          </Link>
          <Link
            to="/jobs"
            className="text-[13px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            Jobs
          </Link>
        </div>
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
  );
}

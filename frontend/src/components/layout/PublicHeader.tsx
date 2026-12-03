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
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-3 whitespace-nowrap py-1 pr-1 text-[15px] font-semibold text-[var(--color-text)]"
          >
            <img
              src="/brand/logo-mark.png"
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-[8px]"
            />
            <span>Smart Recruitment ATS</span>
          </Link>
          <Link
            to="/jobs"
            className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap text-[13px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] sm:min-h-[38px]"
          >
            Jobs
          </Link>
        </div>
        <div className="flex items-center gap-2.5">
          {workspaceLink ? (
            <Link
              to={workspaceLink}
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[10px] px-4 text-[13px] font-medium text-white sm:min-h-[38px]"
              style={{ background: 'var(--gradient-brand)' }}
            >
              Open workspace
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)] sm:min-h-[38px]"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[10px] px-4 text-[13px] font-medium text-white sm:min-h-[38px]"
                style={{ background: 'var(--gradient-brand)' }}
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

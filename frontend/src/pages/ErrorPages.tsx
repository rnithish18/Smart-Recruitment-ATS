import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ForbiddenPage() {
  const { user } = useAuth();
  const homePath =
    user?.role === 'ADMIN'
      ? '/admin'
      : user?.role === 'HR'
        ? '/hr'
        : user?.role === 'CANDIDATE'
          ? '/candidate'
          : '/';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-4">
      <div className="w-full max-w-[440px] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <p className="font-mono-id text-[var(--color-danger)]">403</p>
        <h1 className="mt-1 text-[20px] font-semibold text-[var(--color-text)]">
          Access not permitted
        </h1>
        <p className="mt-2 text-[14px] text-[var(--color-text-muted)]">
          Your account role does not have permission to view this page.
        </p>
        <Link
          to={homePath}
          className="mt-4 inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
        >
          Return to workspace
        </Link>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-4">
      <div className="w-full max-w-[440px] rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <p className="font-mono-id text-[var(--color-text-muted)]">404</p>
        <h1 className="mt-1 text-[20px] font-semibold text-[var(--color-text)]">Page not found</h1>
        <p className="mt-2 text-[14px] text-[var(--color-text-muted)]">
          The page you requested does not exist or has moved.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex min-h-[36px] items-center rounded-[6px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white hover:bg-[var(--color-accent-hover)]"
        >
          Go to job board
        </Link>
      </div>
    </div>
  );
}

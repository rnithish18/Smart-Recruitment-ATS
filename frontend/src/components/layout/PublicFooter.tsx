import { Link } from 'react-router-dom';
import { useRuntimeConfig } from '../../context/RuntimeContext';

export function PublicFooter() {
  const { demoMode, privacyContactEmail } = useRuntimeConfig();

  return (
    <footer className="mt-10 border-t border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-[12px] text-[var(--color-text-muted)] sm:px-6">
        <p>
          {demoMode
            ? 'Public demo environment · Synthetic sample data only'
            : `Privacy enquiries: ${privacyContactEmail}`}
        </p>
        <nav aria-label="Footer links" className="flex flex-wrap items-center gap-4">
          <Link to="/jobs" className="font-medium text-[var(--color-primary)] hover:underline">
            Open positions
          </Link>
          <Link to="/privacy" className="font-medium text-[var(--color-primary)] hover:underline">
            Privacy notice
          </Link>
          <Link to="/login" className="font-medium text-[var(--color-primary)] hover:underline">
            Sign in
          </Link>
        </nav>
      </div>
    </footer>
  );
}

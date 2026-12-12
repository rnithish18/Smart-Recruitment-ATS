import { Moon, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { BrandLogo, LanguageSwitcher } from '../ui';

export function PublicHeader() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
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
            <BrandLogo alt="" />
            <span>{t('app.name')}</span>
          </Link>
          <Link
            to="/jobs"
            className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap text-[13px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] sm:min-h-[38px]"
          >
            {t('nav.jobs')}
          </Link>
          <Link
            to="/privacy"
            className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap text-[13px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] sm:min-h-[38px]"
          >
            {t('nav.privacy')}
          </Link>
        </div>
        <div className="flex items-center gap-2.5">
          <LanguageSwitcher />
          <button
            type="button"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleTheme}
            className="inline-flex h-[44px] w-[44px] sm:h-[38px] sm:w-[38px] items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          {workspaceLink ? (
            <Link
              to={workspaceLink}
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[10px] px-4 text-[13px] font-medium text-white sm:min-h-[38px]"
              style={{ background: 'var(--gradient-brand)' }}
            >
              {t('nav.openWorkspace')}
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)] sm:min-h-[38px]"
              >
                {t('nav.signIn')}
              </Link>
              <Link
                to="/register"
                className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[10px] px-4 text-[13px] font-medium text-white sm:min-h-[38px]"
                style={{ background: 'var(--gradient-brand)' }}
              >
                {t('nav.register')}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

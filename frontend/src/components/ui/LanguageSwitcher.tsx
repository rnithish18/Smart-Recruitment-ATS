import { Languages } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export function LanguageSwitcher() {
  const { lang, setLanguage, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t('lang.label')}
      className="inline-flex h-[44px] sm:h-[38px] items-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5 text-[12px] font-medium"
    >
      <span className="hidden pl-2 pr-1 text-[var(--color-text-muted)] sm:inline-flex" aria-hidden="true">
        <Languages className="h-3.5 w-3.5" />
      </span>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        aria-pressed={lang === 'en'}
        className={`h-full rounded-[8px] px-2.5 cursor-pointer transition-colors ${
          lang === 'en'
            ? 'bg-[var(--color-primary-solid)] text-white'
            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('hi')}
        aria-pressed={lang === 'hi'}
        className={`h-full rounded-[8px] px-2.5 cursor-pointer transition-colors ${
          lang === 'hi'
            ? 'bg-[var(--color-primary-solid)] text-white'
            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}

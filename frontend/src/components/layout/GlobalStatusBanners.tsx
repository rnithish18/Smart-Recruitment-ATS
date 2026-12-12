import { Clock, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useRuntimeConfig } from '../../context/RuntimeContext';
import { Button } from '../ui';

export function GlobalStatusBanners() {
  const { demoMode, isWakingUp, retryHealthCheck } = useRuntimeConfig();
  const { t } = useLanguage();

  if (!demoMode && !isWakingUp) {
    return null;
  }

  return (
    <div className="w-full">
      {demoMode && (
        <div
          role="note"
          className="border-b border-[var(--color-warning)]/25 bg-[var(--color-warning-soft)] px-4 py-2 text-[13px] text-[var(--color-warning)]"
        >
          <div className="mx-auto flex max-w-[1200px] items-center justify-center gap-2 text-center font-medium">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('banner.demoNotice')}</span>
          </div>
        </div>
      )}

      {isWakingUp && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-[var(--color-info)]/25 bg-[var(--color-info-soft)] px-4 py-2.5 text-[13px] text-[var(--color-info)]"
        >
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-3 text-center">
            <span className="inline-flex items-center gap-2 font-medium">
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('banner.wakingUp')}</span>
            </span>
            <Button type="button" variant="secondary" size="sm" onClick={retryHealthCheck}>
              {t('banner.retry')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

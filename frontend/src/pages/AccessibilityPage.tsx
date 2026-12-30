import { useState } from 'react';
import { Eye, PauseCircle, RotateCcw, Type } from 'lucide-react';
import type { TextScale } from '@ats/shared';
import { CandidateShell, StaffShell } from '../components/layout/AppShell';
import { Badge, Button, ErrorState, useToast } from '../components/ui';
import { useAccessibility } from '../context/AccessibilityContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError } from '../lib/api';

const TEXT_SCALE_OPTIONS: Array<{
  value: TextScale;
  labelKey: 'a11y.scaleStandard' | 'a11y.scaleLarge' | 'a11y.scaleLarger';
  descKey: 'a11y.scaleStandardDesc' | 'a11y.scaleLargeDesc' | 'a11y.scaleLargerDesc';
}> = [
  { value: 'standard', labelKey: 'a11y.scaleStandard', descKey: 'a11y.scaleStandardDesc' },
  { value: 'large', labelKey: 'a11y.scaleLarge', descKey: 'a11y.scaleLargeDesc' },
  { value: 'larger', labelKey: 'a11y.scaleLarger', descKey: 'a11y.scaleLargerDesc' },
];

export function AccessibilityPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const { preferences, isSaving, updatePreferences, resetPreferences } = useAccessibility();
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleUpdate = async (patch: Parameters<typeof updatePreferences>[0]) => {
    setSaveError(null);
    try {
      await updatePreferences(patch);
      showToast(t('a11y.savedToast'));
    } catch (err) {
      setSaveError(err instanceof ApiClientError ? err.message : t('a11y.saveError'));
    }
  };

  const handleReset = async () => {
    setSaveError(null);
    try {
      await resetPreferences();
      showToast(t('a11y.resetToast'));
    } catch (err) {
      setSaveError(err instanceof ApiClientError ? err.message : t('a11y.saveError'));
    }
  };

  const content = (
    <div className="space-y-6">
      <div className="saas-card p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-semibold text-[var(--color-text)]">
              {t('a11y.heading')}
            </h2>
            <p className="text-[13px] text-[var(--color-text-muted)]">{t('a11y.subtitle')}</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isSaving}
            onClick={() => void handleReset()}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('a11y.resetBtn')}
          </Button>
        </div>
        <p className="text-[12px] text-[var(--color-text-muted)]">{t('a11y.loaderNote')}</p>
      </div>

      {saveError && <ErrorState message={saveError} />}

      <section className="saas-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Type className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
          <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
            {t('a11y.textSizeTitle')}
          </h3>
        </div>
        <p className="text-[13px] text-[var(--color-text-muted)]">{t('a11y.textSizeDesc')}</p>

        <fieldset className="space-y-2">
          <legend className="sr-only">{t('a11y.textSizeTitle')}</legend>
          <div className="grid gap-3 md:grid-cols-3">
            {TEXT_SCALE_OPTIONS.map((opt) => {
              const selected = preferences.textScale === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[12px] border p-3.5 transition-colors ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)]/50'
                      : 'border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-[var(--color-primary)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="textScale"
                    value={opt.value}
                    checked={selected}
                    onChange={() => void handleUpdate({ textScale: opt.value })}
                    className="mt-0.5 h-4 w-4 accent-[#2457D6]"
                  />
                  <div className="space-y-0.5">
                    <span className="block text-[14px] font-medium text-[var(--color-text)]">
                      {t(opt.labelKey)}
                    </span>
                    <span className="block text-[12px] text-[var(--color-text-muted)]">
                      {t(opt.descKey)}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>
      </section>

      <section className="saas-card divide-y divide-[var(--color-border)]">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <PauseCircle className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
                {t('a11y.reducedMotionTitle')}
              </h3>
            </div>
            <p className="text-[13px] text-[var(--color-text-muted)]">
              {t('a11y.reducedMotionDesc')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.reducedMotion}
            aria-label={t('a11y.reducedMotionTitle')}
            onClick={() => void handleUpdate({ reducedMotion: !preferences.reducedMotion })}
            className={`relative inline-flex h-[44px] w-[72px] shrink-0 items-center justify-center rounded-full p-2 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]`}
          >
            <span
              className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${
                preferences.reducedMotion
                  ? 'border-[var(--color-primary-solid)] bg-[var(--color-primary-solid)]'
                  : 'border-[var(--color-input-border)] bg-[var(--color-sunken)]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  preferences.reducedMotion ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <h3 className="text-[16px] font-semibold text-[var(--color-text)]">
                {t('a11y.highContrastTitle')}
              </h3>
            </div>
            <p className="text-[13px] text-[var(--color-text-muted)]">
              {t('a11y.highContrastDesc')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.highContrast}
            aria-label={t('a11y.highContrastTitle')}
            onClick={() => void handleUpdate({ highContrast: !preferences.highContrast })}
            className={`relative inline-flex h-[44px] w-[72px] shrink-0 items-center justify-center rounded-full p-2 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]`}
          >
            <span
              className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${
                preferences.highContrast
                  ? 'border-[var(--color-primary-solid)] bg-[var(--color-primary-solid)]'
                  : 'border-[var(--color-input-border)] bg-[var(--color-sunken)]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  preferences.highContrast ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>
      </section>

      <section
        aria-label={t('a11y.previewTitle')}
        className="saas-card p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-[var(--color-text)]">
            {t('a11y.previewTitle')}
          </h3>
          <div className="flex flex-wrap gap-2">
            <Badge tone={preferences.highContrast ? 'info' : 'neutral'}>
              {preferences.highContrast ? t('a11y.highContrastOn') : t('a11y.highContrastOff')}
            </Badge>
            <Badge tone={preferences.reducedMotion ? 'success' : 'neutral'}>
              {preferences.reducedMotion ? t('a11y.motionReduced') : t('a11y.motionDefault')}
            </Badge>
          </div>
        </div>
        <p className="text-[14px] text-[var(--color-text)]">{t('a11y.previewSampleText')}</p>
        <p className="text-[12px] text-[var(--color-text-muted)]">{t('a11y.previewSubtext')}</p>
      </section>
    </div>
  );

  if (user?.role === 'CANDIDATE') {
    return <CandidateShell title={t('a11y.pageTitle')}>{content}</CandidateShell>;
  }
  return <StaffShell title={t('a11y.pageTitle')}>{content}</StaffShell>;
}

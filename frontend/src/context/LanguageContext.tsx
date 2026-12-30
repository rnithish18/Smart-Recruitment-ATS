import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthUser, LanguageCode } from '@ats/shared';
import { useAuth } from './AuthContext';
import { translate, type TranslationKey } from '../i18n/translations';
import { apiRequest, getCsrfToken } from '../lib/api';

const LANG_STORAGE_KEY = 'ats:lang';

function readStoredLanguage(): LanguageCode {
  try {
    const val = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (val === 'hi') return 'hi';
  } catch {
    // Storage unavailable in restricted browser context
  }
  return 'en';
}

interface LanguageContextValue {
  lang: LanguageCode;
  setLanguage: (next: LanguageCode) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [lang, setLang] = useState<LanguageCode>(() => readStoredLanguage());

  useEffect(() => {
    if (user?.id) {
      // Pre-warm CSRF token so a fast language toggle before navigation sends PATCH immediately.
      void getCsrfToken().catch(() => undefined);
    }
  }, [user?.id]);

  useEffect(() => {
    if (user?.preferredLanguage === 'hi' || user?.preferredLanguage === 'en') {
      setLang(user.preferredLanguage);
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, user.preferredLanguage);
      } catch {
        // ignore storage errors
      }
    }
  }, [user?.preferredLanguage]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLanguage = useCallback(
    (next: LanguageCode) => {
      setLang(next);
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      if (user) {
        queryClient.setQueryData<AuthUser | null>(['auth', 'me'], (prev) =>
          prev ? { ...prev, preferredLanguage: next } : prev,
        );
        apiRequest('/api/me/language', {
          method: 'PATCH',
          keepalive: true,
          body: JSON.stringify({ language: next }),
        }).catch(() => undefined);
      }
    },
    [queryClient, user],
  );

  const t = useCallback((key: TranslationKey) => translate(lang, key), [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'en',
      setLanguage: () => undefined,
      t: (key) => translate('en', key),
    };
  }
  return ctx;
}

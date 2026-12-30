import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AccessibilityPreferences, AuthUser, TextScale } from '@ats/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from './AuthContext';

export const A11Y_STORAGE_KEY = 'ats_a11y_prefs';

const DEFAULT_PREFS: AccessibilityPreferences = {
  textScale: 'standard',
  reducedMotion: false,
  highContrast: false,
};

function normalizeScale(value?: string | null): TextScale {
  if (value === 'large' || value === 'larger') return value;
  return 'standard';
}

interface AccessibilityContextValue {
  preferences: AccessibilityPreferences;
  isSaving: boolean;
  updatePreferences: (patch: Partial<AccessibilityPreferences>) => Promise<void>;
  resetPreferences: () => Promise<void>;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

function readStoredPreferences(): AccessibilityPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(A11Y_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<AccessibilityPreferences> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_PREFS };
    }
    return {
      textScale: normalizeScale(parsed.textScale),
      reducedMotion: Boolean(parsed.reducedMotion),
      highContrast: Boolean(parsed.highContrast),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function applyDocumentAccessibility(prefs: AccessibilityPreferences) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.textScale = prefs.textScale;
  root.dataset.reducedMotion = prefs.reducedMotion ? 'true' : 'false';
  root.dataset.highContrast = prefs.highContrast ? 'true' : 'false';
}

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [preferences, setPreferences] = useState<AccessibilityPreferences>(readStoredPreferences);
  const [isSaving, setIsSaving] = useState(false);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    applyDocumentAccessibility(preferences);
    try {
      window.localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [preferences]);

  useEffect(() => {
    if (!user) {
      lastUserIdRef.current = null;
      return;
    }
    if (lastUserIdRef.current !== user.id && user.accessibility) {
      lastUserIdRef.current = user.id;
      const synced: AccessibilityPreferences = {
        textScale: normalizeScale(user.accessibility.textScale),
        reducedMotion: Boolean(user.accessibility.reducedMotion),
        highContrast: Boolean(user.accessibility.highContrast),
      };
      setPreferences(synced);
      applyDocumentAccessibility(synced);
      try {
        window.localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(synced));
      } catch {
        // Ignore storage failures
      }
    }
  }, [user]);

  const updatePreferences = useCallback(
    async (patch: Partial<AccessibilityPreferences>) => {
      const next: AccessibilityPreferences = {
        textScale: patch.textScale !== undefined ? patch.textScale : preferences.textScale,
        reducedMotion:
          patch.reducedMotion !== undefined ? patch.reducedMotion : preferences.reducedMotion,
        highContrast:
          patch.highContrast !== undefined ? patch.highContrast : preferences.highContrast,
      };
      setPreferences(next);
      applyDocumentAccessibility(next);
      try {
        window.localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures
      }

      if (!user) return;

      setIsSaving(true);
      try {
        const res = await apiRequest<{ accessibility: AccessibilityPreferences }>(
          '/api/me/accessibility',
          {
            method: 'PATCH',
            body: JSON.stringify(patch),
          },
        );
        setPreferences(res.accessibility);
        applyDocumentAccessibility(res.accessibility);
        queryClient.setQueryData<AuthUser | null>(['auth', 'me'], (prev) =>
          prev ? { ...prev, accessibility: res.accessibility } : prev,
        );
      } finally {
        setIsSaving(false);
      }
    },
    [preferences, queryClient, user],
  );

  const resetPreferences = useCallback(async () => {
    await updatePreferences({ ...DEFAULT_PREFS });
  }, [updatePreferences]);

  return (
    <AccessibilityContext.Provider
      value={{
        preferences,
        isSaving,
        updatePreferences,
        resetPreferences,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return ctx;
}

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthUser, ThemePreference } from '@ats/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from './AuthContext';

const STORAGE_KEY = 'ats_theme_preference';

interface ThemeContextValue {
  theme: ThemePreference;
  setTheme: (next: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme);
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage failure in restricted contexts
    }
  }, [theme]);

  useEffect(() => {
    if (!user) {
      lastUserIdRef.current = null;
      return;
    }
    if (lastUserIdRef.current !== user.id && user.themePreference) {
      lastUserIdRef.current = user.id;
      setThemeState(user.themePreference);
    }
  }, [user]);

  const setTheme = (next: ThemePreference) => {
    setThemeState(next);
    if (user) {
      queryClient.setQueryData<AuthUser | null>(['auth', 'me'], (prev) =>
        prev ? { ...prev, themePreference: next } : prev,
      );
      void apiRequest('/api/me/theme', {
        method: 'PATCH',
        keepalive: true,
        body: JSON.stringify({ themePreference: next }),
      }).catch(() => {
        // local preference stays applied if network call fails
      });
    }
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export interface RuntimeConfig {
  maxUploadMb: number;
  demoMode: boolean;
  aiProvider: 'none' | 'openai' | 'gemini';
  aiEnabled: boolean;
  mailMode: 'simulated' | 'smtp';
  dataRetentionDays: number;
  privacyContactEmail: string;
  googleAuthEnabled: boolean;
  socketUrl: string;
}

interface RuntimeContextValue extends RuntimeConfig {
  isWakingUp: boolean;
  serverReady: boolean;
  retryHealthCheck: () => void;
}

const DEFAULT_MAX_UPLOAD_MB = import.meta.env.PROD ? 4 : 5;
const DEFAULT_RETENTION_DAYS = 365;
const DEFAULT_PRIVACY_EMAIL = 'privacy@tidewell-ats.local';

const RuntimeContext = createContext<RuntimeContextValue | null>(null);

export function RuntimeProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [serverReady, setServerReady] = useState(false);
  const [config, setConfig] = useState<RuntimeConfig>({
    maxUploadMb: DEFAULT_MAX_UPLOAD_MB,
    demoMode: false,
    aiProvider: 'none',
    aiEnabled: false,
    mailMode: 'simulated',
    dataRetentionDays: DEFAULT_RETENTION_DAYS,
    privacyContactEmail: DEFAULT_PRIVACY_EMAIL,
    googleAuthEnabled: false,
    socketUrl: '',
  });

  const attemptRef = useRef(0);
  const settledRef = useRef(false);
  const wasWakingRef = useRef(false);
  const retryTimerRef = useRef<number | null>(null);
  const slowTimerRef = useRef<number | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const unmountedRef = useRef(false);

  const loadConfig = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/public/config', {
        cache: 'no-store',
        credentials: 'include',
        signal,
      });
      if (!res.ok) return;
      const body = (await res.json()) as {
        maxUploadMb?: number;
        demoMode?: boolean;
        aiProvider?: string;
        aiEnabled?: boolean;
        mailMode?: string;
        dataRetentionDays?: number;
        privacyContactEmail?: string;
        googleAuthEnabled?: boolean;
        socketUrl?: string;
      };
      if (unmountedRef.current) return;
      const aiProvider =
        body.aiProvider === 'openai' || body.aiProvider === 'gemini' ? body.aiProvider : 'none';
      const aiEnabled =
        typeof body.aiEnabled === 'boolean'
          ? body.aiEnabled && aiProvider !== 'none'
          : aiProvider !== 'none';
      setConfig({
        maxUploadMb:
          typeof body.maxUploadMb === 'number' && body.maxUploadMb > 0
            ? body.maxUploadMb
            : DEFAULT_MAX_UPLOAD_MB,
        demoMode: Boolean(body.demoMode),
        aiProvider,
        aiEnabled,
        mailMode: body.mailMode === 'smtp' ? 'smtp' : 'simulated',
        dataRetentionDays:
          typeof body.dataRetentionDays === 'number' && body.dataRetentionDays >= 30
            ? body.dataRetentionDays
            : DEFAULT_RETENTION_DAYS,
        privacyContactEmail:
          typeof body.privacyContactEmail === 'string' && body.privacyContactEmail.includes('@')
            ? body.privacyContactEmail
            : DEFAULT_PRIVACY_EMAIL,
        googleAuthEnabled: Boolean(body.googleAuthEnabled),
        socketUrl: typeof body.socketUrl === 'string' ? body.socketUrl : '',
      });
    } catch {
      // Non-fatal: defaults remain active if config fetch fails during startup
    }
  }, []);

  const runHealthPing = useCallback(async () => {
    if (unmountedRef.current || settledRef.current) return;

    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    try {
      const res = await fetch('/healthz', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (unmountedRef.current || controller.signal.aborted) return;

      if (res.ok) {
        settledRef.current = true;
        if (slowTimerRef.current !== null) {
          window.clearTimeout(slowTimerRef.current);
          slowTimerRef.current = null;
        }
        setIsWakingUp(false);
        setServerReady(true);
        void loadConfig();
        if (wasWakingRef.current) {
          wasWakingRef.current = false;
          void queryClient.invalidateQueries();
        }
        return;
      }
    } catch {
      if (unmountedRef.current || controller.signal.aborted) return;
    }

    attemptRef.current += 1;
    const delayMs = Math.min(10_000, 2_000 * attemptRef.current);
    retryTimerRef.current = window.setTimeout(() => {
      void runHealthPing();
    }, delayMs);
  }, [loadConfig, queryClient]);

  useEffect(() => {
    unmountedRef.current = false;
    settledRef.current = false;
    attemptRef.current = 0;
    wasWakingRef.current = false;

    slowTimerRef.current = window.setTimeout(() => {
      if (!unmountedRef.current && !settledRef.current) {
        wasWakingRef.current = true;
        setIsWakingUp(true);
      }
    }, 3_000);

    void runHealthPing();

    return () => {
      unmountedRef.current = true;
      activeAbortRef.current?.abort();
      if (slowTimerRef.current !== null) {
        window.clearTimeout(slowTimerRef.current);
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, [runHealthPing]);

  const retryHealthCheck = useCallback(() => {
    if (settledRef.current) return;
    wasWakingRef.current = true;
    void runHealthPing();
  }, [runHealthPing]);

  return (
    <RuntimeContext.Provider
      value={{
        maxUploadMb: config.maxUploadMb,
        demoMode: config.demoMode,
        aiProvider: config.aiProvider,
        aiEnabled: config.aiEnabled,
        mailMode: config.mailMode,
        dataRetentionDays: config.dataRetentionDays,
        privacyContactEmail: config.privacyContactEmail,
        googleAuthEnabled: config.googleAuthEnabled,
        socketUrl: config.socketUrl,
        isWakingUp,
        serverReady,
        retryHealthCheck,
      }}
    >
      {children}
    </RuntimeContext.Provider>
  );
}

export function useRuntimeConfig(): RuntimeContextValue {
  const ctx = useContext(RuntimeContext);
  if (!ctx) {
    return {
      maxUploadMb: DEFAULT_MAX_UPLOAD_MB,
      demoMode: false,
      aiProvider: 'none',
      aiEnabled: false,
      mailMode: 'simulated',
      dataRetentionDays: DEFAULT_RETENTION_DAYS,
      privacyContactEmail: DEFAULT_PRIVACY_EMAIL,
      googleAuthEnabled: false,
      socketUrl: '',
      isWakingUp: false,
      serverReady: true,
      retryHealthCheck: () => undefined,
    };
  }
  return ctx;
}

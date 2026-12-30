import type { RoleCode, TextScale, ThemePreference } from './enums.js';

export interface AccessibilityPreferences {
  textScale: TextScale;
  reducedMotion: boolean;
  highContrast: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: RoleCode;
  companyId: string | null;
  companyName: string | null;
  mustChangePassword: boolean;
  emailVerified: boolean;
  themePreference: ThemePreference;
  sidebarCollapsed: boolean;
  privacyAcceptedAt?: string | null;
  privacyNoticeVersion?: string | null;
  preferredLanguage?: 'en' | 'hi';
  accessibility?: AccessibilityPreferences;
}

export interface PublicRuntimeConfig {
  maxUploadMb: number;
  demoMode: boolean;
  aiProvider: 'none';
  mailMode: 'simulated' | 'smtp';
  dataRetentionDays: number;
  privacyContactEmail: string;
  googleAuthEnabled: boolean;
  socketUrl: string;
}

export interface StatTrendData {
  series: number[];
  currentCount: number;
  previousCount: number;
  delta: number | null;
  percent: number | null;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
}

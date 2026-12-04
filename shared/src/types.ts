import type { RoleCode, ThemePreference } from './enums.js';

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

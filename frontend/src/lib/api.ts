import type { ApiErrorBody } from '@ats/shared';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fields?: Record<string, string>;

  constructor(status: number, body?: ApiErrorBody) {
    super(body?.error?.message ?? `Request failed (${status})`);
    this.status = status;
    this.code = body?.error?.code ?? 'REQUEST_ERROR';
    this.fields = body?.error?.fields;
  }
}

let cachedCsrfToken: string | null = null;

export async function getCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) {
    return cachedCsrfToken;
  }
  const res = await fetch('/api/auth/csrf', {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new ApiClientError(res.status);
  }
  const data = (await res.json()) as { csrfToken: string };
  cachedCsrfToken = data.csrfToken;
  return cachedCsrfToken;
}

export function clearCsrfToken() {
  cachedCsrfToken = null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const token = await getCsrfToken();
    headers.set('x-csrf-token', token);
  }

  let res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  // If CSRF token expired or rotated after login/logout, refresh once and retry
  if (res.status === 403 && method !== 'GET') {
    const cloned = res.clone();
    const errBody = (await cloned.json().catch(() => null)) as ApiErrorBody | null;
    if (errBody?.error?.code === 'INVALID_CSRF') {
      const freshToken = await getCsrfToken(true);
      headers.set('x-csrf-token', freshToken);
      res = await fetch(path, {
        ...options,
        headers,
        credentials: 'include',
      });
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiClientError(res.status, data as ApiErrorBody | undefined);
  }

  return data as T;
}

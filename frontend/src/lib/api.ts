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

export function isWakeupStatus(status: number): boolean {
  return status === 0 || status === 502 || status === 503 || status === 504;
}

let cachedCsrfToken: string | null = null;

async function safeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new ApiClientError(0, {
      error: {
        code: 'SERVER_WAKING',
        message: 'Could not reach the server. It may still be waking up. Please retry.',
      },
    });
  }
}

export async function getCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) {
    return cachedCsrfToken;
  }
  const res = await safeFetch('/api/auth/csrf', {
    credentials: 'include',
  });
  if (!res.ok) {
    if (isWakeupStatus(res.status)) {
      throw new ApiClientError(res.status, {
        error: {
          code: 'SERVER_WAKING',
          message: 'Server is waking up. Please retry in a moment.',
        },
      });
    }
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

  let res = await safeFetch(path, {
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
      res = await safeFetch(path, {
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
    if (!data && isWakeupStatus(res.status)) {
      throw new ApiClientError(res.status, {
        error: {
          code: 'SERVER_WAKING',
          message: 'Server is waking up or temporarily unavailable. Please retry.',
        },
      });
    }
    throw new ApiClientError(res.status, data as ApiErrorBody | undefined);
  }

  return data as T;
}

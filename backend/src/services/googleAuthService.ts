import crypto from 'node:crypto';
import { CURRENT_PRIVACY_NOTICE_VERSION, type AuthUser, type RoleCode } from '@ats/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError } from '../utils/errors.js';
import { toAuthUser } from './authService.js';

export type GoogleOAuthErrorCode =
  | 'google_access_denied'
  | 'google_state_invalid'
  | 'google_state_expired'
  | 'google_email_unverified'
  | 'google_unverified_local'
  | 'google_account_conflict'
  | 'google_provider_error'
  | 'google_session_failed'
  | 'google_signin_failed';

export class GoogleOAuthError extends AppError {
  public readonly oauthCode: GoogleOAuthErrorCode;

  constructor(oauthCode: GoogleOAuthErrorCode, message: string, status = 400) {
    super(status, oauthCode.toUpperCase(), message);
    this.oauthCode = oauthCode;
  }
}

export interface GoogleUserProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export interface GoogleOidcEndpoints {
  authorizeEndpoint: string;
  tokenEndpoint: string;
  jwksEndpoint: string;
}

const PROD_GOOGLE_ENDPOINTS: GoogleOidcEndpoints = {
  authorizeEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  jwksEndpoint: 'https://www.googleapis.com/oauth2/v3/certs',
};

let testEndpointOverrides: Partial<GoogleOidcEndpoints> | null = null;

export function setGoogleOidcEndpointsForTest(overrides: Partial<GoogleOidcEndpoints> | null): void {
  if (env.NODE_ENV !== 'test') {
    throw new Error('Google OIDC endpoint overrides are only allowed in test mode');
  }
  testEndpointOverrides = overrides;
  resetGoogleJwksCacheForTest();
}

export function getGoogleOidcEndpoints(): GoogleOidcEndpoints {
  if (env.NODE_ENV === 'test') {
    if (testEndpointOverrides) {
      return { ...PROD_GOOGLE_ENDPOINTS, ...testEndpointOverrides };
    }
    const testBase = process.env.GOOGLE_TEST_OIDC_BASE_URL?.trim().replace(/\/+$/, '');
    if (testBase) {
      return {
        authorizeEndpoint: `${testBase}/o/oauth2/v2/auth`,
        tokenEndpoint: `${testBase}/token`,
        jwksEndpoint: `${testBase}/certs`,
      };
    }
  }
  return PROD_GOOGLE_ENDPOINTS;
}

type JwkEntry = crypto.JsonWebKey & {
  kid?: string;
  use?: string;
  alg?: string;
  kty?: string;
};

let jwksCache: { endpoint: string; keys: JwkEntry[]; expiresAt: number } | null = null;

export function resetGoogleJwksCacheForTest(): void {
  jwksCache = null;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

const ALLOWED_RETURN_PATH_REGEX =
  /^\/(?:jobs(?:\/[a-zA-Z0-9._-]+)?|candidate(?:\/[a-zA-Z0-9\-_/]*)?|hr(?:\/[a-zA-Z0-9\-_/]*)?|admin(?:\/[a-zA-Z0-9\-_/]*)?|notifications|privacy|api-docs)?$/;

export function defaultLandingForUser(role: RoleCode, mustChangePassword: boolean): string {
  if (mustChangePassword) return '/change-password';
  if (role === 'ADMIN') return '/admin';
  if (role === 'HR') return '/hr';
  return '/candidate';
}

export function sanitizeReturnToPath(
  rawReturnTo: unknown,
  role?: RoleCode,
  mustChangePassword = false,
): string | undefined {
  if (mustChangePassword && role) {
    return '/change-password';
  }
  if (typeof rawReturnTo !== 'string') {
    return role ? defaultLandingForUser(role, mustChangePassword) : undefined;
  }
  const trimmed = rawReturnTo.trim();
  if (
    !trimmed ||
    trimmed.length > 120 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.includes('@') ||
    trimmed.includes(':') ||
    /[\r\n\t\0]/.test(trimmed) ||
    !ALLOWED_RETURN_PATH_REGEX.test(trimmed)
  ) {
    return role ? defaultLandingForUser(role, mustChangePassword) : undefined;
  }

  if (role) {
    if (trimmed === '/admin' || trimmed.startsWith('/admin/')) {
      return role === 'ADMIN' ? trimmed : defaultLandingForUser(role, mustChangePassword);
    }
    if (trimmed === '/hr' || trimmed.startsWith('/hr/')) {
      return role === 'HR' || role === 'ADMIN'
        ? trimmed
        : defaultLandingForUser(role, mustChangePassword);
    }
    if (trimmed === '/candidate' || trimmed.startsWith('/candidate/')) {
      return role === 'CANDIDATE' ? trimmed : defaultLandingForUser(role, mustChangePassword);
    }
  }

  return trimmed;
}

export function isGoogleAuthConfigured(): boolean {
  return env.GOOGLE_AUTH_ENABLED;
}

export function buildGoogleAuthRequest(returnTo?: string): {
  authorizeUrl: string;
  state: string;
  codeVerifier: string;
  nonce: string;
  returnTo?: string;
} {
  if (!env.GOOGLE_AUTH_ENABLED) {
    throw new GoogleOAuthError('google_provider_error', 'Google sign-in is not configured', 403);
  }
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const safeReturnTo = sanitizeReturnToPath(returnTo);

  const { authorizeEndpoint } = getGoogleOidcEndpoints();
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_CALLBACK_URL,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });

  return {
    authorizeUrl: `${authorizeEndpoint}?${params.toString()}`,
    state,
    codeVerifier,
    nonce,
    ...(safeReturnTo ? { returnTo: safeReturnTo } : {}),
  };
}

const ALLOWED_JWT_ALGS: Record<
  string,
  { nodeAlg: string; kty: 'RSA' | 'EC'; dsaEncoding?: 'ieee-p1363' }
> = {
  RS256: { nodeAlg: 'RSA-SHA256', kty: 'RSA' },
  RS384: { nodeAlg: 'RSA-SHA384', kty: 'RSA' },
  RS512: { nodeAlg: 'RSA-SHA512', kty: 'RSA' },
  ES256: { nodeAlg: 'sha256', kty: 'EC', dsaEncoding: 'ieee-p1363' },
};

const VALID_GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const ID_TOKEN_CLOCK_SKEW_SEC = 5;

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const parsed = Number.parseInt(match[1] ?? '300', 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 60;
  return Math.min(parsed, 3600);
}

async function fetchJwksKeys(
  jwksEndpoint: string,
  fetchFn: typeof fetch,
  forceRefresh = false,
): Promise<JwkEntry[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && jwksCache.endpoint === jwksEndpoint && jwksCache.expiresAt > now) {
    return jwksCache.keys;
  }

  const res = await fetchFn(jwksEndpoint, {
    headers: { accept: 'application/json' },
  });
  if (!res.ok) {
    throw new GoogleOAuthError('google_provider_error', 'Failed to fetch Google signing keys', 502);
  }
  const body = (await res.json()) as { keys?: unknown };
  if (!Array.isArray(body.keys)) {
    throw new GoogleOAuthError('google_provider_error', 'Invalid Google signing key response', 502);
  }
  const keys = body.keys.filter(
    (entry): entry is JwkEntry => typeof entry === 'object' && entry !== null,
  );
  const ttlMs = parseMaxAgeSeconds(res.headers.get('cache-control')) * 1000;
  jwksCache = { endpoint: jwksEndpoint, keys, expiresAt: now + ttlMs };
  return keys;
}

function decodeBase64UrlJson<T>(segment: string, label: string): T {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Not a JSON object');
    }
    return parsed as T;
  } catch {
    throw new GoogleOAuthError('google_provider_error', `Invalid Google ID token ${label}`, 400);
  }
}

export async function verifyGoogleIdToken(
  idToken: string,
  expectedNonce: string,
  opts?: {
    clientId?: string;
    jwksEndpoint?: string;
    fetchFn?: typeof fetch;
    nowSec?: number;
  },
): Promise<GoogleUserProfile> {
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new GoogleOAuthError('google_provider_error', 'Malformed Google ID token', 400);
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown; typ?: unknown }>(
    headerB64,
    'header',
  );

  if (typeof header.alg !== 'string' || !(header.alg in ALLOWED_JWT_ALGS)) {
    throw new GoogleOAuthError('google_provider_error', 'Unsupported Google ID token algorithm', 400);
  }
  if (typeof header.kid !== 'string' || !header.kid || header.kid.length > 128) {
    throw new GoogleOAuthError('google_provider_error', 'Missing Google ID token key identifier', 400);
  }
  if (header.typ !== undefined && header.typ !== 'JWT') {
    throw new GoogleOAuthError('google_provider_error', 'Invalid Google ID token type', 400);
  }

  const algSpec = ALLOWED_JWT_ALGS[header.alg]!;
  const jwksEndpoint = opts?.jwksEndpoint ?? getGoogleOidcEndpoints().jwksEndpoint;
  const fetchFn = opts?.fetchFn ?? fetch;

  let keys = await fetchJwksKeys(jwksEndpoint, fetchFn, false);
  let matchingKey = keys.find(
    (k) =>
      k.kid === header.kid &&
      k.kty === algSpec.kty &&
      (!k.use || k.use === 'sig') &&
      (!k.alg || k.alg === header.alg),
  );
  if (!matchingKey) {
    keys = await fetchJwksKeys(jwksEndpoint, fetchFn, true);
    matchingKey = keys.find(
      (k) =>
        k.kid === header.kid &&
        k.kty === algSpec.kty &&
        (!k.use || k.use === 'sig') &&
        (!k.alg || k.alg === header.alg),
    );
  }
  if (!matchingKey) {
    throw new GoogleOAuthError('google_provider_error', 'Google ID token signing key not found', 400);
  }

  let signatureValid = false;
  try {
    const publicKey = crypto.createPublicKey({ key: matchingKey, format: 'jwk' });
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'ascii');
    const sigBuf = Buffer.from(sigB64, 'base64url');
    signatureValid = algSpec.dsaEncoding
      ? crypto.verify(
          algSpec.nodeAlg,
          signingInput,
          { key: publicKey, dsaEncoding: algSpec.dsaEncoding },
          sigBuf,
        )
      : crypto.verify(algSpec.nodeAlg, signingInput, publicKey, sigBuf);
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    throw new GoogleOAuthError('google_provider_error', 'Invalid Google ID token signature', 400);
  }

  const payload = decodeBase64UrlJson<{
    iss?: unknown;
    aud?: unknown;
    azp?: unknown;
    exp?: unknown;
    nbf?: unknown;
    nonce?: unknown;
    sub?: unknown;
    email?: unknown;
    email_verified?: unknown;
    name?: unknown;
  }>(payloadB64, 'payload');

  if (typeof payload.iss !== 'string' || !VALID_GOOGLE_ISSUERS.has(payload.iss)) {
    throw new GoogleOAuthError('google_provider_error', 'Untrusted Google ID token issuer', 400);
  }

  const expectedClientId = opts?.clientId ?? env.GOOGLE_CLIENT_ID;
  const audValid =
    typeof payload.aud === 'string'
      ? constantTimeEqual(payload.aud, expectedClientId)
      : Array.isArray(payload.aud) &&
        payload.aud.some((entry) => typeof entry === 'string' && constantTimeEqual(entry, expectedClientId)) &&
        typeof payload.azp === 'string' &&
        constantTimeEqual(payload.azp, expectedClientId);
  if (!audValid) {
    throw new GoogleOAuthError('google_provider_error', 'Google ID token audience mismatch', 400);
  }

  const nowSec = opts?.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec - ID_TOKEN_CLOCK_SKEW_SEC) {
    throw new GoogleOAuthError('google_provider_error', 'Google ID token has expired', 400);
  }
  if (
    payload.nbf !== undefined &&
    (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf) || payload.nbf > nowSec + 60)
  ) {
    throw new GoogleOAuthError('google_provider_error', 'Google ID token is not active yet', 400);
  }

  if (
    typeof payload.nonce !== 'string' ||
    !expectedNonce ||
    !constantTimeEqual(payload.nonce, expectedNonce)
  ) {
    throw new GoogleOAuthError('google_provider_error', 'Google ID token nonce mismatch', 400);
  }

  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new GoogleOAuthError('google_provider_error', 'Google ID token missing subject', 400);
  }

  if (typeof payload.email !== 'string' || !payload.email.trim() || !payload.email.includes('@')) {
    throw new GoogleOAuthError('google_provider_error', 'Google ID token missing email address', 400);
  }

  if (payload.email_verified !== true) {
    throw new GoogleOAuthError(
      'google_email_unverified',
      'Google account email address must be verified',
      403,
    );
  }

  const rawName = typeof payload.name === 'string' && payload.name.trim()
    ? payload.name.trim()
    : payload.email.split('@')[0] || 'Candidate';

  return {
    sub: payload.sub.trim(),
    email: payload.email.trim().toLowerCase(),
    emailVerified: true,
    name: rawName.slice(0, 120),
  };
}

export async function exchangeGoogleCodeForProfile(
  code: string,
  codeVerifier: string,
  expectedNonce: string,
  fetchFn: typeof fetch = fetch,
): Promise<GoogleUserProfile> {
  const { tokenEndpoint, jwksEndpoint } = getGoogleOidcEndpoints();
  const tokenRes = await fetchFn(tokenEndpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_CALLBACK_URL,
      code,
      code_verifier: codeVerifier,
    }).toString(),
  });

  if (!tokenRes.ok) {
    throw new GoogleOAuthError('google_provider_error', 'Google sign-in authorization failed', 400);
  }

  const tokenData = (await tokenRes.json()) as { id_token?: unknown };
  if (typeof tokenData.id_token !== 'string' || !tokenData.id_token.trim()) {
    throw new GoogleOAuthError('google_provider_error', 'Google sign-in did not return an ID token', 400);
  }

  return verifyGoogleIdToken(tokenData.id_token, expectedNonce, {
    clientId: env.GOOGLE_CLIENT_ID,
    jwksEndpoint,
    fetchFn,
  });
}

export async function linkOrCreateGoogleUser(profile: GoogleUserProfile): Promise<AuthUser> {
  if (!profile.emailVerified) {
    throw new GoogleOAuthError(
      'google_email_unverified',
      'Google account email address must be verified',
      403,
    );
  }

  const normalizedEmail = profile.email.trim().toLowerCase();
  const bySub = await prisma.user.findUnique({
    where: { googleSub: profile.sub },
    include: { company: { select: { name: true } } },
  });

  if (bySub) {
    if (!bySub.isActive) {
      throw new GoogleOAuthError('google_provider_error', 'Account is inactive', 401);
    }
    const updated = await prisma.user.update({
      where: { id: bySub.id },
      data: {
        lastLoginAt: new Date(),
        emailVerifiedAt: bySub.emailVerifiedAt ?? new Date(),
      },
      include: { company: { select: { name: true } } },
    });
    return toAuthUser(updated);
  }

  // Only link to an existing local account whose email ownership was already verified,
  // preventing local pre-hijacking takeovers when someone pre-registers an unverified account.
  const byEmail = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { company: { select: { name: true } } },
  });

  if (byEmail) {
    if (!byEmail.isActive) {
      throw new GoogleOAuthError('google_provider_error', 'Account is inactive', 401);
    }
    if (!byEmail.emailVerifiedAt) {
      throw new GoogleOAuthError(
        'google_unverified_local',
        'An unverified local account uses this email. Verify your email or sign in with password first.',
        409,
      );
    }
    if (byEmail.googleSub && byEmail.googleSub !== profile.sub) {
      throw new GoogleOAuthError(
        'google_account_conflict',
        'Email is already linked to a different Google account',
        409,
      );
    }
    const linked = await prisma.user.update({
      where: { id: byEmail.id },
      data: {
        googleSub: profile.sub,
        lastLoginAt: new Date(),
      },
      include: { company: { select: { name: true } } },
    });
    return toAuthUser(linked);
  }

  const created = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash: `GOOGLE_OAUTH_ONLY_${crypto.randomBytes(24).toString('hex')}`,
      fullName: profile.name,
      roleCode: 'CANDIDATE',
      companyId: null,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: new Date(),
      googleSub: profile.sub,
      privacyAcceptedAt: new Date(),
      privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      preferredLanguage: 'en',
      lastLoginAt: new Date(),
      candidateProfile: { create: {} },
    },
    include: { company: { select: { name: true } } },
  });

  return toAuthUser(created);
}

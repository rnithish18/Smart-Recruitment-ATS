process.env.NODE_ENV = 'test';
import crypto from 'node:crypto';
import http from 'node:http';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env, parseEnv } from '../src/config/env.js';
import { prisma } from '../src/db/prisma.js';
import {
  resetGoogleJwksCacheForTest,
  sanitizeReturnToPath,
  setGoogleOidcEndpointsForTest,
} from '../src/services/googleAuthService.js';

type TokenScenario =
  | 'valid'
  | 'wrong_aud'
  | 'wrong_iss'
  | 'expired'
  | 'wrong_nonce'
  | 'unverified_email'
  | 'alg_none'
  | 'tampered_sig'
  | 'unknown_kid';

interface IssuedAuthCode {
  codeChallenge: string;
  nonce: string;
  sub: string;
  email: string;
  name: string;
  scenario: TokenScenario;
  used: boolean;
}

function signRs256Jwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
): string {
  const headerB64 = Buffer.from(JSON.stringify(header), 'utf8').toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'ascii'), privateKey);
  return `${signingInput}.${sig.toString('base64url')}`;
}

describe('Google OAuth 2.0 / OIDC Security Audit', () => {
  const app = createApp();
  const suffix = `gaudit-${Date.now()}`;
  const password = 'AuditPassword!2026';

  const unverifiedLocalEmail = `gaudit-unverified-local-${suffix}@example.com`;
  const verifiedLocalHrEmail = `gaudit-hr-${suffix}@example.com`;
  const deletableGoogleEmail = `gaudit-delete-${suffix}@example.com`;
  const deletablePassword = 'DeletePass!2026';

  let companyId = '';
  let hrId = '';
  let unverifiedLocalId = '';

  const origGoogleEnabled = env.GOOGLE_AUTH_ENABLED;
  const origClientId = env.GOOGLE_CLIENT_ID;
  const origClientSecret = env.GOOGLE_CLIENT_SECRET;
  const origCallbackUrl = env.GOOGLE_CALLBACK_URL;
  const origPublicUrl = env.PUBLIC_URL;

  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicJwk = publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey;
  const keyId = 'mock-google-key-1';

  let idpServer: http.Server;
  let idpBaseUrl = '';
  const issuedCodes = new Map<string, IssuedAuthCode>();

  beforeAll(async () => {
    const company = await prisma.company.create({
      data: {
        name: `Google Audit Co ${suffix}`,
        slug: `gaudit-co-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    companyId = company.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [hr, unverified] = await Promise.all([
      prisma.user.create({
        data: {
          email: verifiedLocalHrEmail,
          passwordHash: hash,
          fullName: 'Audit Verified HR',
          roleCode: 'HR',
          companyId,
          isActive: true,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: unverifiedLocalEmail,
          passwordHash: hash,
          fullName: 'Attacker Pre-Registered',
          roleCode: 'CANDIDATE',
          companyId: null,
          isActive: true,
          emailVerifiedAt: null,
          candidateProfile: { create: {} },
        },
      }),
    ]);
    hrId = hr.id;
    unverifiedLocalId = unverified.id;

    idpServer = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (req.method === 'GET' && reqUrl.pathname === '/certs') {
        res.writeHead(200, {
          'content-type': 'application/json',
          'cache-control': 'public, max-age=120',
        });
        res.end(
          JSON.stringify({
            keys: [{ ...publicJwk, kid: keyId, use: 'sig', alg: 'RS256' }],
          }),
        );
        return;
      }

      if (req.method === 'POST' && reqUrl.pathname === '/token') {
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
          const code = form.get('code') ?? '';
          const verifier = form.get('code_verifier') ?? '';
          const clientId = form.get('client_id') ?? '';
          const clientSecret = form.get('client_secret') ?? '';
          const redirectUri = form.get('redirect_uri') ?? '';

          const entry = issuedCodes.get(code);
          if (
            !entry ||
            entry.used ||
            clientId !== env.GOOGLE_CLIENT_ID ||
            clientSecret !== env.GOOGLE_CLIENT_SECRET ||
            redirectUri !== env.GOOGLE_CALLBACK_URL
          ) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: 'invalid_grant' }));
            return;
          }

          const derivedChallenge = crypto
            .createHash('sha256')
            .update(verifier)
            .digest('base64url');
          if (derivedChallenge !== entry.codeChallenge) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: 'invalid_grant' }));
            return;
          }

          entry.used = true;
          const nowSec = Math.floor(Date.now() / 1000);
          const payload: Record<string, unknown> = {
            iss:
              entry.scenario === 'wrong_iss'
                ? 'https://evil-idp.invalid'
                : 'https://accounts.google.com',
            aud: entry.scenario === 'wrong_aud' ? 'other-client-id' : env.GOOGLE_CLIENT_ID,
            azp: env.GOOGLE_CLIENT_ID,
            iat: nowSec - 30,
            exp: entry.scenario === 'expired' ? nowSec - 120 : nowSec + 3600,
            nonce: entry.scenario === 'wrong_nonce' ? 'tampered-nonce' : entry.nonce,
            sub: entry.sub,
            email: entry.email,
            email_verified: entry.scenario !== 'unverified_email',
            name: entry.name,
          };

          let idToken = '';
          if (entry.scenario === 'alg_none') {
            const h = Buffer.from(JSON.stringify({ alg: 'none', kid: keyId })).toString('base64url');
            const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
            idToken = `${h}.${p}.`;
          } else {
            const kidToUse = entry.scenario === 'unknown_kid' ? 'missing-kid' : keyId;
            idToken = signRs256Jwt({ alg: 'RS256', typ: 'JWT', kid: kidToUse }, payload, privateKey);
            if (entry.scenario === 'tampered_sig') {
              const parts = idToken.split('.');
              parts[2] = 'tampered' + parts[2]!.slice(8);
              idToken = parts.join('.');
            }
          }

          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(
            JSON.stringify({
              access_token: 'mock-access-token',
              token_type: 'Bearer',
              id_token: idToken,
            }),
          );
        });
        return;
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => {
      idpServer.listen(0, '127.0.0.1', () => {
        const addr = idpServer.address() as { port: number };
        idpBaseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    env.PUBLIC_URL = 'https://smart-recruitment-ats-backend-five.vercel.app';
    env.GOOGLE_CLIENT_ID = 'mock-google-client-id.apps.googleusercontent.com';
    env.GOOGLE_CLIENT_SECRET = 'mock-google-client-secret-value';
    env.GOOGLE_CALLBACK_URL =
      'https://smart-recruitment-ats-backend-five.vercel.app/api/auth/google/callback';
    env.GOOGLE_AUTH_ENABLED = true;

    setGoogleOidcEndpointsForTest({
      authorizeEndpoint: `${idpBaseUrl}/o/oauth2/v2/auth`,
      tokenEndpoint: `${idpBaseUrl}/token`,
      jwksEndpoint: `${idpBaseUrl}/certs`,
    });
  });

  beforeEach(() => {
    issuedCodes.clear();
    resetGoogleJwksCacheForTest();
  });

  afterAll(async () => {
    setGoogleOidcEndpointsForTest(null);
    env.GOOGLE_AUTH_ENABLED = origGoogleEnabled;
    env.GOOGLE_CLIENT_ID = origClientId;
    env.GOOGLE_CLIENT_SECRET = origClientSecret;
    env.GOOGLE_CALLBACK_URL = origCallbackUrl;
    env.PUBLIC_URL = origPublicUrl;

    await new Promise<void>((resolve) => idpServer.close(() => resolve()));

    await prisma.candidateProfile.deleteMany({
      where: {
        user: {
          email: {
            in: [unverifiedLocalEmail, verifiedLocalHrEmail, deletableGoogleEmail],
          },
        },
      },
    });
    await prisma.user.deleteMany({
      where: {
        OR: [
          { id: { in: [hrId, unverifiedLocalId].filter(Boolean) } },
          { email: { contains: suffix } },
        ],
      },
    });
    if (companyId) {
      await prisma.company.deleteMany({ where: { id: companyId } });
    }
  });

  async function startFlow(
    agent: request.Agent,
    opts: {
      sub: string;
      email: string;
      name: string;
      scenario?: TokenScenario;
      returnTo?: string;
    },
  ) {
    const startUrl = opts.returnTo
      ? `/api/auth/google?returnTo=${encodeURIComponent(opts.returnTo)}`
      : '/api/auth/google';
    const startRes = await agent.get(startUrl);
    expect(startRes.status).toBe(302);
    expect(startRes.headers['ratelimit-limit']).toBeDefined();

    const authUrl = new URL(startRes.headers.location!);
    expect(authUrl.searchParams.get('scope')).toBe('openid email profile');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(
      'https://smart-recruitment-ats-backend-five.vercel.app/api/auth/google/callback',
    );

    const state = authUrl.searchParams.get('state')!;
    const nonce = authUrl.searchParams.get('nonce')!;
    const codeChallenge = authUrl.searchParams.get('code_challenge')!;
    expect(state).toBeTruthy();
    expect(nonce).toBeTruthy();
    expect(codeChallenge).toBeTruthy();

    const code = `code-${crypto.randomBytes(12).toString('base64url')}`;
    issuedCodes.set(code, {
      codeChallenge,
      nonce,
      sub: opts.sub,
      email: opts.email,
      name: opts.name,
      scenario: opts.scenario ?? 'valid',
      used: false,
    });
    return { state, code, startRes };
  }

  it('derives exact callback URL from PUBLIC_URL and blocks open redirects in returnTo', () => {
    const parsed = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/ats',
      SESSION_SECRET: '9c4f8a2e7b1d6035f4a9c2e8d1b70463a5f8e2c9d1b40736',
      PUBLIC_URL: 'https://smart-recruitment-ats-backend-five.vercel.app/',
      GOOGLE_CLIENT_ID: 'cid',
      GOOGLE_CLIENT_SECRET: 'csecret',
    });
    expect(parsed.GOOGLE_CALLBACK_URL).toBe(
      'https://smart-recruitment-ats-backend-five.vercel.app/api/auth/google/callback',
    );

    expect(sanitizeReturnToPath('https://evil.invalid', 'CANDIDATE')).toBe('/candidate');
    expect(sanitizeReturnToPath('//evil.invalid', 'CANDIDATE')).toBe('/candidate');
    expect(sanitizeReturnToPath('/\\evil.invalid', 'CANDIDATE')).toBe('/candidate');
    expect(sanitizeReturnToPath('/candidate@evil.invalid', 'CANDIDATE')).toBe('/candidate');
    expect(sanitizeReturnToPath('/admin/users', 'CANDIDATE')).toBe('/candidate');
    expect(sanitizeReturnToPath('/jobs/backend-engineer', 'CANDIDATE')).toBe('/jobs/backend-engineer');
    expect(sanitizeReturnToPath('/hr/pipeline', 'HR')).toBe('/hr/pipeline');
    expect(sanitizeReturnToPath('/candidate/offers', 'HR')).toBe('/hr');
    expect(sanitizeReturnToPath('/jobs', 'ADMIN', true)).toBe('/change-password');
  });

  it('completes real OIDC JWKS RS256 + PKCE S256 + nonce flow and rejects invalid tokens, state tampering, replays, and unverified local takeovers', async () => {
    const candEmail = `gaudit-new-${suffix}@example.com`;
    const candSub = `sub-new-${suffix}`;

    // 1. Happy path candidate signup/login + safe returnTo + cookie flags + replay prevention
    const agent = request.agent(app);
    const s1 = await startFlow(agent, {
      sub: candSub,
      email: candEmail,
      name: 'Google Audit Candidate',
      returnTo: '/jobs',
    });
    const cb1 = await agent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(s1.code)}&state=${encodeURIComponent(s1.state)}`,
    );
    expect(cb1.status).toBe(302);
    expect(cb1.headers.location).toBe('/jobs');
    expect(cb1.headers['ratelimit-limit']).toBeDefined();
    const setCookies = ([] as string[]).concat(cb1.headers['set-cookie'] ?? []).join(';');
    expect(setCookies).toContain('HttpOnly');
    expect(setCookies).toContain('SameSite=Lax');

    const me1 = await agent.get('/api/auth/me');
    expect(me1.status).toBe(200);
    expect(me1.body.user.role).toBe('CANDIDATE');
    expect(me1.body.user.email).toBe(candEmail);

    // Replaying exact same callback (even with same code/state) must fail cleanly
    const replaySameSession = await agent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(s1.code)}&state=${encodeURIComponent(s1.state)}`,
    );
    expect(replaySameSession.status).toBe(302);
    expect(replaySameSession.headers.location).toBe('/login?oauth_error=google_state_invalid');

    // Replaying already-used authorization code against a brand new state session must also fail at token exchange
    const replayAgent = request.agent(app);
    const sReplay = await startFlow(replayAgent, {
      sub: candSub,
      email: candEmail,
      name: 'Google Audit Candidate',
    });
    const replayCodeRes = await replayAgent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(s1.code)}&state=${encodeURIComponent(sReplay.state)}`,
    );
    expect(replayCodeRes.status).toBe(302);
    expect(replayCodeRes.headers.location).toBe('/login?oauth_error=google_provider_error');

    // 2. Denied consent, tampered state, and ID token failure cases
    const errAgent = request.agent(app);
    const sDenied = await startFlow(errAgent, { sub: 'sub-x', email: candEmail, name: 'X' });
    const deniedRes = await errAgent.get(
      `/api/auth/google/callback?error=access_denied&state=${encodeURIComponent(sDenied.state)}`,
    );
    expect(deniedRes.status).toBe(302);
    expect(deniedRes.headers.location).toBe('/login?oauth_error=google_access_denied');

    const sTamper = await startFlow(errAgent, { sub: 'sub-x', email: candEmail, name: 'X' });
    const tamperRes = await errAgent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(sTamper.code)}&state=tampered-state`,
    );
    expect(tamperRes.status).toBe(302);
    expect(tamperRes.headers.location).toBe('/login?oauth_error=google_state_invalid');

    const failScenarios: Array<[TokenScenario, string]> = [
      ['wrong_aud', 'google_provider_error'],
      ['wrong_iss', 'google_provider_error'],
      ['expired', 'google_provider_error'],
      ['wrong_nonce', 'google_provider_error'],
      ['alg_none', 'google_provider_error'],
      ['tampered_sig', 'google_provider_error'],
      ['unknown_kid', 'google_provider_error'],
      ['unverified_email', 'google_email_unverified'],
    ];

    for (const [scenario, expectedCode] of failScenarios) {
      const a = request.agent(app);
      const started = await startFlow(a, {
        sub: `sub-${scenario}-${suffix}`,
        email: `email-${scenario}-${suffix}@example.com`,
        name: 'Negative Scenario',
        scenario,
      });
      const res = await a.get(
        `/api/auth/google/callback?code=${encodeURIComponent(started.code)}&state=${encodeURIComponent(started.state)}`,
      );
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(`/login?oauth_error=${expectedCode}`);
      expect((await a.get('/api/auth/me')).status).toBe(401);
    }

    // 3. Account takeover prevention: refuse linking onto pre-registered unverified local account
    const takeoverAgent = request.agent(app);
    const sTakeover = await startFlow(takeoverAgent, {
      sub: `sub-takeover-${suffix}`,
      email: unverifiedLocalEmail,
      name: 'Legit Victim',
    });
    const takeoverRes = await takeoverAgent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(sTakeover.code)}&state=${encodeURIComponent(sTakeover.state)}`,
    );
    expect(takeoverRes.status).toBe(302);
    expect(takeoverRes.headers.location).toBe('/login?oauth_error=google_unverified_local');
    expect((await takeoverAgent.get('/api/auth/me')).status).toBe(401);
    const dbUnverified = await prisma.user.findUniqueOrThrow({ where: { id: unverifiedLocalId } });
    expect(dbUnverified.googleSub).toBeNull();

    // 4. Verified HR account links cleanly preserving HR role (never overwritten to CANDIDATE) and ignoring cross-role returnTo
    const hrAgent = request.agent(app);
    const sHr = await startFlow(hrAgent, {
      sub: `sub-hr-${suffix}`,
      email: verifiedLocalHrEmail,
      name: 'Audit Verified HR',
      returnTo: '/admin/users',
    });
    const hrCb = await hrAgent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(sHr.code)}&state=${encodeURIComponent(sHr.state)}`,
    );
    expect(hrCb.status).toBe(302);
    expect(hrCb.headers.location).toBe('/hr');
    const hrMe = await hrAgent.get('/api/auth/me');
    expect(hrMe.body.user.role).toBe('HR');
  });

  it('clears googleSub on candidate account deletion so the user can re-register later with Google cleanly', async () => {
    const hash = await argon2.hash(deletablePassword, { type: argon2.argon2id });
    const cand = await prisma.user.create({
      data: {
        email: deletableGoogleEmail,
        passwordHash: hash,
        fullName: 'Deletable Google User',
        roleCode: 'CANDIDATE',
        isActive: true,
        emailVerifiedAt: new Date(),
        privacyAcceptedAt: new Date(),
        privacyNoticeVersion: '2026-12',
        candidateProfile: { create: {} },
      },
    });

    const sub = `sub-del-${suffix}`;
    const agent = request.agent(app);
    const s1 = await startFlow(agent, {
      sub,
      email: deletableGoogleEmail,
      name: 'Deletable Google User',
    });
    const cb1 = await agent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(s1.code)}&state=${encodeURIComponent(s1.state)}`,
    );
    expect(cb1.status).toBe(302);
    expect(cb1.headers.location).toBe('/candidate');

    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const delRes = await agent
      .post('/api/me/delete-account')
      .set('x-csrf-token', csrf)
      .send({ password: deletablePassword, confirmation: 'DELETE MY ACCOUNT' });
    expect(delRes.status).toBe(200);

    const anonymized = await prisma.user.findUniqueOrThrow({ where: { id: cand.id } });
    expect(anonymized.googleSub).toBeNull();
    expect(anonymized.isActive).toBe(false);

    // Same Google sub can now re-sign in cleanly as a new candidate
    const freshAgent = request.agent(app);
    const s2 = await startFlow(freshAgent, {
      sub,
      email: `gaudit-reborn-${suffix}@example.com`,
      name: 'Reborn Candidate',
    });
    const cb2 = await freshAgent.get(
      `/api/auth/google/callback?code=${encodeURIComponent(s2.code)}&state=${encodeURIComponent(s2.state)}`,
    );
    expect(cb2.status).toBe(302);
    expect(cb2.headers.location).toBe('/candidate');
  });
});

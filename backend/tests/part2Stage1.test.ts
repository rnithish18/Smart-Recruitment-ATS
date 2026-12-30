process.env.NODE_ENV = 'test';
import crypto from 'node:crypto';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import express from 'express';
import session from 'express-session';
import request from 'supertest';
import { io as ioClient, type Socket } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { env, parseEnv } from '../src/config/env.js';
import { createGoogleCallbackHandler, googleRedirect } from '../src/controllers/authController.js';
import { pgPool, prisma } from '../src/db/prisma.js';
import { buildGoogleAuthRequest, linkOrCreateGoogleUser } from '../src/services/googleAuthService.js';
import {
  attachSocketServer,
  closeSocketServer,
  issueSocketToken,
  resetSocketRateLimits,
  verifySocketToken,
} from '../src/services/socketService.js';

function makeMinimalPdf(tag = 'part2-test'): Buffer {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n% Experience Skills Education ${tag} candidate@example.com +91-9800000001\n%%EOF`,
    'utf8',
  );
}

describe('Part 2 Level 4 Stage 1 (Google OAuth, Socket Chat, i18n, Referrals, Public API & CSV)', () => {
  const suffix = `p2-${Date.now()}`;
  const password = 'Part2Password!2026';
  const cand1Email = `p2-cand1-${suffix}@example.com`;
  const cand2Email = `p2-cand2-${suffix}@example.com`;
  const hrEmail = `p2-hr-${suffix}@example.com`;
  const adminEmail = `p2-admin-${suffix}@example.com`;
  const otherHrEmail = `p2-hr-b-${suffix}@example.com`;
  const linkedLocalEmail = `p2-glink-${suffix}@example.com`;
  const newGoogleEmail = `p2-gnew-${suffix}@example.com`;

  let companyId = '';
  let otherCompanyId = '';
  let jobId = '';
  let jobSlug = '';
  let cand1Id = '';
  let cand2Id = '';
  let hrId = '';
  let adminId = '';
  let applicationId = '';
  let resumeId = '';

  const origGoogleEnabled = env.GOOGLE_AUTH_ENABLED;
  const origGoogleClientId = env.GOOGLE_CLIENT_ID;
  const origGoogleSecret = env.GOOGLE_CLIENT_SECRET;
  const origGoogleCallback = env.GOOGLE_CALLBACK_URL;

  beforeAll(async () => {
    await prisma.role.upsert({
      where: { code: 'ADMIN' },
      update: {},
      create: { code: 'ADMIN', label: 'Administrator' },
    });
    await prisma.role.upsert({
      where: { code: 'HR' },
      update: {},
      create: { code: 'HR', label: 'HR Recruiter' },
    });
    await prisma.role.upsert({
      where: { code: 'CANDIDATE' },
      update: {},
      create: { code: 'CANDIDATE', label: 'Candidate' },
    });

    const companyA = await prisma.company.create({
      data: {
        name: `Part2 Co A ${suffix}`,
        slug: `p2-co-a-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    companyId = companyA.id;

    const companyB = await prisma.company.create({
      data: {
        name: `Part2 Co B ${suffix}`,
        slug: `p2-co-b-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    otherCompanyId = companyB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });

    const [cand1, cand2, hr, admin, otherHr, localGoogle] = await Promise.all([
      prisma.user.create({
        data: {
          email: cand1Email,
          passwordHash: hash,
          fullName: 'Part2 Candidate One',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12-v1',
          candidateProfile: { create: {} },
        },
      }),
      prisma.user.create({
        data: {
          email: cand2Email,
          passwordHash: hash,
          fullName: 'Part2 Candidate Two',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12-v1',
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Backend Systems Engineer',
              yearsExperience: 3,
              skills: ['TypeScript', 'PostgreSQL'],
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: hrEmail,
          passwordHash: hash,
          fullName: 'Part2 HR User',
          roleCode: 'HR',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: adminEmail,
          passwordHash: hash,
          fullName: 'Part2 Admin User',
          roleCode: 'ADMIN',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: otherHrEmail,
          passwordHash: hash,
          fullName: 'Part2 Other HR',
          roleCode: 'HR',
          companyId: otherCompanyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: linkedLocalEmail,
          passwordHash: hash,
          fullName: 'Existing Local Candidate',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
          candidateProfile: { create: {} },
        },
      }),
    ]);

    void otherHr;
    void localGoogle;
    cand1Id = cand1.id;
    cand2Id = cand2.id;
    hrId = hr.id;
    adminId = admin.id;

    const job = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `part2-engineer-${suffix}`,
        title: `Part2 Platform Engineer ${suffix}`,
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Build reliable backend APIs and collaborative workflows for our recruitment platform.',
        requirements: '3+ years with Node.js, TypeScript, and PostgreSQL.',
        skills: ['TypeScript', 'PostgreSQL'],
        status: 'PUBLISHED',
        approvalStatus: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    jobId = job.id;
    jobSlug = job.slug;

    const resume = await prisma.resume.create({
      data: {
        candidateId: cand1Id,
        originalName: 'cand1-resume.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 240,
        sha256: crypto.createHash('sha256').update(`cand1-${suffix}`).digest('hex'),
        storageKey: `local/p2-resume-${suffix}.pdf`,
      },
    });
    resumeId = resume.id;

    const appRow = await prisma.application.create({
      data: {
        jobId,
        candidateId: cand1Id,
        resumeId,
        status: 'APPLIED',
        coverNote: 'Looking forward to speaking with the team.',
      },
    });
    applicationId = appRow.id;
  });

  afterAll(async () => {
    env.GOOGLE_AUTH_ENABLED = origGoogleEnabled;
    env.GOOGLE_CLIENT_ID = origGoogleClientId;
    env.GOOGLE_CLIENT_SECRET = origGoogleSecret;
    env.GOOGLE_CALLBACK_URL = origGoogleCallback;
    resetSocketRateLimits();
    await closeSocketServer();

    const companyIds = [companyId, otherCompanyId].filter(Boolean);
    const userIds = [cand1Id, cand2Id, hrId, adminId].filter(Boolean);
    if (companyIds.length > 0) {
      await prisma.apiKey.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.notification.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.activityLog.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.applicationStatusHistory.deleteMany({
        where: { application: { job: { companyId: { in: companyIds } } } },
      });
      await prisma.applicationMessage.deleteMany({
        where: { application: { job: { companyId: { in: companyIds } } } },
      });
      await prisma.onboardingTask.deleteMany({
        where: { application: { job: { companyId: { in: companyIds } } } },
      });
      await prisma.offer.deleteMany({
        where: { application: { job: { companyId: { in: companyIds } } } },
      });
      await prisma.offerTemplate.deleteMany({
        where: { companyId: { in: companyIds } },
      });
      await prisma.interviewFeedback.deleteMany({
        where: { interview: { application: { job: { companyId: { in: companyIds } } } } },
      });
      await prisma.interview.deleteMany({
        where: { application: { job: { companyId: { in: companyIds } } } },
      });
      await prisma.candidateReferral.deleteMany({
        where: { job: { companyId: { in: companyIds } } },
      });
      await prisma.application.deleteMany({
        where: { job: { companyId: { in: companyIds } } },
      });
      await prisma.applicationStart.deleteMany({
        where: { job: { companyId: { in: companyIds } } },
      });
      await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
    }
    if (userIds.length > 0) {
      await prisma.inAppNotification.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.resume.deleteMany({
        where: { candidateId: { in: [cand1Id, cand2Id].filter(Boolean) } },
      });
    }
    await prisma.notification.deleteMany({
      where: { toEmail: { in: [cand1Email, cand2Email, hrEmail, adminEmail] } },
    });
    await prisma.candidateProfile.deleteMany({
      where: {
        user: {
          email: {
            in: [cand1Email, cand2Email, linkedLocalEmail, newGoogleEmail],
          },
        },
      },
    });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            cand1Email,
            cand2Email,
            hrEmail,
            adminEmail,
            otherHrEmail,
            linkedLocalEmail,
            newGoogleEmail,
          ],
        },
      },
    });
    if (companyIds.length > 0) {
      await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    }
    await pgPool.end();
  });

  it('keeps Google sign-in hidden when unconfigured and handles PKCE/verified email linking when configured', async () => {
    const app = createApp();

    const cfgRes = await request(app).get('/api/public/config');
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.googleAuthEnabled).toBe(false);

    const startDisabled = await request(app).get('/api/auth/google');
    expect(startDisabled.status).toBe(404);

    const cbDisabled = await request(app).get('/api/auth/google/callback?code=abc&state=xyz');
    expect(cbDisabled.status).toBe(404);

    const configuredEnv = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/ats_test',
      SESSION_SECRET: '9c4f8a2e7b1d6035f4a9c2e8d1b70463a5f8e2c9d1b40736',
      PUBLIC_URL: 'https://smart-recruitment-ats-backend-five.vercel.app',
      GOOGLE_CLIENT_ID: 'demo-google-client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'demo-google-client-secret',
    });
    expect(configuredEnv.GOOGLE_AUTH_ENABLED).toBe(true);
    expect(configuredEnv.GOOGLE_CALLBACK_URL).toBe(
      'https://smart-recruitment-ats-backend-five.vercel.app/api/auth/google/callback',
    );

    try {
      env.GOOGLE_AUTH_ENABLED = true;
      env.GOOGLE_CLIENT_ID = 'demo-google-client-id.apps.googleusercontent.com';
      env.GOOGLE_CLIENT_SECRET = 'demo-google-client-secret';
      env.GOOGLE_CALLBACK_URL = 'https://smart-recruitment-ats-backend-five.vercel.app/api/auth/google/callback';

      const reqObj = buildGoogleAuthRequest();
      expect(reqObj.authorizeUrl).toContain('accounts.google.com/o/oauth2/v2/auth');
      expect(reqObj.authorizeUrl).toContain('code_challenge_method=S256');
      expect(reqObj.authorizeUrl).toContain(
        encodeURIComponent('https://smart-recruitment-ats-backend-five.vercel.app/api/auth/google/callback'),
      );

      // Unverified Google email must never link or create an account
      await expect(
        linkOrCreateGoogleUser({
          sub: `google-sub-unverified-${suffix}`,
          email: linkedLocalEmail,
          emailVerified: false,
          name: 'Unverified Attacker',
        }),
      ).rejects.toThrow(/verified/i);

      // Verified Google email links cleanly to existing local candidate
      const linked = await linkOrCreateGoogleUser({
        sub: `google-sub-linked-${suffix}`,
        email: linkedLocalEmail,
        emailVerified: true,
        name: 'Existing Local Candidate',
      });
      expect(linked.email).toBe(linkedLocalEmail);

      // First-time Google sign-in creates verified candidate without usable local password
      const created = await linkOrCreateGoogleUser({
        sub: `google-sub-new-${suffix}`,
        email: newGoogleEmail,
        emailVerified: true,
        name: 'New Google Candidate',
      });
      expect(created.role).toBe('CANDIDATE');
      expect(created.emailVerified).toBe(true);

      const gAgent = request.agent(app);
      const gCsrf = (await gAgent.get('/api/auth/csrf')).body.csrfToken as string;
      const badLocalLogin = await gAgent
        .post('/api/auth/login')
        .set('x-csrf-token', gCsrf)
        .send({ email: newGoogleEmail, password: 'GOOGLE_OAUTH_ONLY_anything' });
      expect(badLocalLogin.status).toBe(401);

      // Full state/PKCE callback test using express-session
      let mockExchangeResult = {
        sub: `google-sub-linked-${suffix}`,
        email: linkedLocalEmail,
        emailVerified: true,
        name: 'Existing Local Candidate',
      };
      const oauthApp = express();
      oauthApp.use(
        session({
          secret: env.SESSION_SECRET,
          resave: false,
          saveUninitialized: false,
        }),
      );
      oauthApp.get('/api/auth/google', googleRedirect);
      oauthApp.get(
        '/api/auth/google/callback',
        createGoogleCallbackHandler(async () => mockExchangeResult),
      );

      const oauthAgent = request.agent(oauthApp);
      const redirRes = await oauthAgent.get('/api/auth/google');
      expect(redirRes.status).toBe(302);
      const authUrl = new URL(redirRes.headers.location!);
      const issuedState = authUrl.searchParams.get('state')!;
      expect(issuedState).toBeTruthy();

      const invalidState = await oauthAgent.get('/api/auth/google/callback?code=c1&state=wrong');
      expect(invalidState.status).toBe(302);
      expect(invalidState.headers.location).toBe('/login?oauth_error=google_state_invalid');

      // Re-start and attempt unverified email login -> rejected
      const redirRes2 = await oauthAgent.get('/api/auth/google');
      const state2 = new URL(redirRes2.headers.location!).searchParams.get('state')!;
      mockExchangeResult = {
        sub: `google-sub-unverified-cb-${suffix}`,
        email: linkedLocalEmail,
        emailVerified: false,
        name: 'Unverified Email',
      };
      const unverifiedCb = await oauthAgent.get(
        `/api/auth/google/callback?code=c2&state=${encodeURIComponent(state2)}`,
      );
      expect(unverifiedCb.status).toBe(302);
      expect(unverifiedCb.headers.location).toBe('/login?oauth_error=google_email_unverified');

      // Re-start and complete verified email login -> redirects to /candidate
      const redirRes3 = await oauthAgent.get('/api/auth/google');
      const state3 = new URL(redirRes3.headers.location!).searchParams.get('state')!;
      mockExchangeResult = {
        sub: `google-sub-linked-${suffix}`,
        email: linkedLocalEmail,
        emailVerified: true,
        name: 'Existing Local Candidate',
      };
      const verifiedCb = await oauthAgent.get(
        `/api/auth/google/callback?code=c3&state=${encodeURIComponent(state3)}`,
      );
      expect(verifiedCb.status).toBe(302);
      expect(verifiedCb.headers.location).toBe('/candidate');
    } finally {
      env.GOOGLE_AUTH_ENABLED = origGoogleEnabled;
      env.GOOGLE_CLIENT_ID = origGoogleClientId;
      env.GOOGLE_CLIENT_SECRET = origGoogleSecret;
      env.GOOGLE_CALLBACK_URL = origGoogleCallback;
    }
  });

  it('persists language preference (EN/HI) and delivers real-time Socket.IO chat with limits and polling fallback', async () => {
    const app = createApp();
    const httpServer = http.createServer(app);
    attachSocketServer(httpServer, ['http://127.0.0.1:5173', env.ALLOWED_ORIGINS[0]!]);

    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const address = httpServer.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${address.port}`;

    let candSocket: Socket | null = null;
    let hrSocket: Socket | null = null;
    let cand2Socket: Socket | null = null;

    try {
      const candAgent = request.agent(app);
      const cCsrf0 = (await candAgent.get('/api/auth/csrf')).body.csrfToken as string;
      const candLogin = await candAgent
        .post('/api/auth/login')
        .set('x-csrf-token', cCsrf0)
        .send({ email: cand1Email, password });
      expect(candLogin.status).toBe(200);
      const candCsrf = candLogin.body.csrfToken as string;

      // Update language preference to Hindi and verify persistence
      const langRes = await candAgent
        .patch('/api/me/language')
        .set('x-csrf-token', candCsrf)
        .send({ language: 'hi' });
      expect(langRes.status).toBe(200);
      expect(langRes.body.preferredLanguage).toBe('hi');

      const meRes = await candAgent.get('/api/auth/me');
      expect(meRes.body.user.preferredLanguage).toBe('hi');

      const badLang = await candAgent
        .patch('/api/me/language')
        .set('x-csrf-token', candCsrf)
        .send({ language: 'fr' });
      expect(badLang.status).toBe(400);

      // Short-lived realtime token
      const unauthAgent = request.agent(app);
      const unauthCsrf = (await unauthAgent.get('/api/auth/csrf')).body.csrfToken as string;
      const unauthTok = await unauthAgent
        .post('/api/realtime/token')
        .set('x-csrf-token', unauthCsrf)
        .send({});
      expect(unauthTok.status).toBe(401);

      const candTokRes = await candAgent
        .post('/api/realtime/token')
        .set('x-csrf-token', candCsrf)
        .send({});
      expect(candTokRes.status).toBe(200);
      expect(candTokRes.body.expiresInSeconds).toBe(120);
      const claims = verifySocketToken(candTokRes.body.token);
      expect(claims?.sub).toBe(cand1Id);
      expect(verifySocketToken(`${candTokRes.body.token}tamper`)).toBeNull();
      expect(verifySocketToken(candTokRes.body.token, (claims?.exp ?? 0) + 1)).toBeNull();

      // Login HR and candidate 2
      const hrAgent = request.agent(app);
      const hrCsrf0 = (await hrAgent.get('/api/auth/csrf')).body.csrfToken as string;
      const hrLogin = await hrAgent
        .post('/api/auth/login')
        .set('x-csrf-token', hrCsrf0)
        .send({ email: hrEmail, password });
      const hrCsrf = hrLogin.body.csrfToken as string;
      const hrTokRes = await hrAgent
        .post('/api/realtime/token')
        .set('x-csrf-token', hrCsrf)
        .send({});

      const cand2Tok = issueSocketToken({
        id: cand2Id,
        email: cand2Email,
        fullName: 'Part2 Candidate Two',
        role: 'CANDIDATE',
        companyId: null,
        companyName: null,
        mustChangePassword: false,
        emailVerifiedAt: new Date().toISOString(),
        preferredLanguage: 'en',
      });

      const connectClient = (token: string) =>
        new Promise<Socket>((resolve, reject) => {
          const client = ioClient(baseUrl, {
            auth: { token },
            extraHeaders: { origin: 'http://127.0.0.1:5173' },
            transports: ['websocket'],
          });
          client.on('connect', () => resolve(client));
          client.on('connect_error', reject);
        });

      candSocket = await connectClient(candTokRes.body.token);
      hrSocket = await connectClient(hrTokRes.body.token);
      cand2Socket = await connectClient(cand2Tok.token);

      // Non-participant candidate2 cannot join candidate1's application chat
      const deniedJoin = await new Promise<{ ok: boolean }>((resolve) => {
        cand2Socket!.emit('application:join', { applicationId }, resolve);
      });
      expect(deniedJoin.ok).toBe(false);

      const candJoin = await new Promise<{ ok: boolean }>((resolve) => {
        candSocket!.emit('application:join', { applicationId }, resolve);
      });
      const hrJoin = await new Promise<{ ok: boolean }>((resolve) => {
        hrSocket!.emit('application:join', { applicationId }, resolve);
      });
      expect(candJoin.ok).toBe(true);
      expect(hrJoin.ok).toBe(true);

      // Over-length message rejected
      const tooLongAck = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        candSocket!.emit(
          'application:send',
          { applicationId, body: 'a'.repeat(2005) },
          resolve,
        );
      });
      expect(tooLongAck.ok).toBe(false);
      expect(tooLongAck.code).toBe('VALIDATION_ERROR');

      // Real-time delivery from HR -> Candidate
      const receivedByCand = new Promise<{ message: { body: string; senderId: string } }>((resolve) => {
        candSocket!.once('application:message', resolve);
      });

      const sendAck = await new Promise<{ ok: boolean }>((resolve) => {
        hrSocket!.emit(
          'application:send',
          { applicationId, body: 'Socket live message from HR team' },
          resolve,
        );
      });
      expect(sendAck.ok).toBe(true);
      const delivered = await receivedByCand;
      expect(delivered.message.body).toBe('Socket live message from HR team');

      // HTTP polling endpoint sees the exact message and also emits on POST (polling fallback parity)
      const hrPush = new Promise<{ message: { body: string } }>((resolve) => {
        hrSocket!.once('application:message', resolve);
      });
      const httpSend = await candAgent
        .post(`/api/me/applications/${applicationId}/messages`)
        .set('x-csrf-token', candCsrf)
        .send({ body: 'Fallback HTTP message from candidate' });
      expect(httpSend.status).toBe(201);
      const pushed = await hrPush;
      expect(pushed.message.body).toBe('Fallback HTTP message from candidate');

      // Socket rate limit after 15 messages
      resetSocketRateLimits();
      for (let i = 0; i < 15; i += 1) {
        const res = await new Promise<{ ok: boolean }>((resolve) => {
          candSocket!.emit(
            'application:send',
            { applicationId, body: `Burst check ${i}` },
            resolve,
          );
        });
        expect(res.ok).toBe(true);
      }
      const rateLimited = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        candSocket!.emit(
          'application:send',
          { applicationId, body: 'Over quota message' },
          resolve,
        );
      });
      expect(rateLimited.ok).toBe(false);
      expect(rateLimited.code).toBe('RATE_LIMITED');
    } finally {
      candSocket?.disconnect();
      hrSocket?.disconnect();
      cand2Socket?.disconnect();
      await closeSocketServer();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it('tracks candidate referrals with explicit consent, zero scores, application linking, HIRED update, and isolation', async () => {
    const app = createApp();
    const cand1Agent = request.agent(app);
    const csrf1 = (await cand1Agent.get('/api/auth/csrf')).body.csrfToken as string;
    const login1 = await cand1Agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf1)
      .send({ email: cand1Email, password });
    const tok1 = login1.body.csrfToken as string;

    // Requires explicit consent
    const noConsent = await cand1Agent
      .post('/api/me/referrals')
      .set('x-csrf-token', tok1)
      .send({
        jobId,
        referredName: 'Part2 Candidate Two',
        referredEmail: cand2Email,
        relationship: 'Former colleague',
        consentConfirmed: false,
      });
    expect(noConsent.status).toBe(400);

    // Self referral blocked
    const selfRef = await cand1Agent
      .post('/api/me/referrals')
      .set('x-csrf-token', tok1)
      .send({
        jobId,
        referredName: 'Self Refer',
        referredEmail: cand1Email,
        relationship: 'Former colleague',
        consentConfirmed: true,
      });
    expect(selfRef.status).toBe(400);

    // Valid referral for candidate2 (not yet applied)
    const createdRef = await cand1Agent
      .post('/api/me/referrals')
      .set('x-csrf-token', tok1)
      .send({
        jobId,
        referredName: 'Part2 Candidate Two',
        referredEmail: cand2Email,
        relationship: 'Project teammate',
        note: 'Collaborated on distributed queues.',
        consentConfirmed: true,
      });
    expect(createdRef.status).toBe(201);
    expect(createdRef.body.referral.status).toBe('SUBMITTED');
    const refId = createdRef.body.referral.id as string;

    // Candidate2 uploads resume & applies -> referral auto-links as APPLIED
    const cand2Agent = request.agent(app);
    const csrf2 = (await cand2Agent.get('/api/auth/csrf')).body.csrfToken as string;
    const login2 = await cand2Agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf2)
      .send({ email: cand2Email, password });
    const tok2 = login2.body.csrfToken as string;

    const up2 = await cand2Agent
      .post('/api/me/resumes')
      .set('x-csrf-token', tok2)
      .attach('file', makeMinimalPdf(`cand2-${suffix}`), {
        filename: 'cand2.pdf',
        contentType: 'application/pdf',
      });
    expect(up2.status).toBe(201);

    const apply2 = await cand2Agent
      .post(`/api/me/jobs/${jobId}/applications`)
      .set('x-csrf-token', tok2)
      .send({
        resumeId: up2.body.resume.id,
        coverNote: 'Referred by a former teammate.',
      });
    expect(apply2.status).toBe(201);
    const app2Id = apply2.body.application.id as string;

    // HR views company referrals and application detail (referralSource without any ranking/score)
    const hrAgent = request.agent(app);
    const csrfHr = (await hrAgent.get('/api/auth/csrf')).body.csrfToken as string;
    const loginHr = await hrAgent
      .post('/api/auth/login')
      .set('x-csrf-token', csrfHr)
      .send({ email: hrEmail, password });
    const tokHr = loginHr.body.csrfToken as string;

    const hrRefs = await hrAgent.get('/api/referrals');
    expect(hrRefs.status).toBe(200);
    const foundRef = hrRefs.body.data.find((r: { id: string }) => r.id === refId);
    expect(foundRef).toBeTruthy();
    expect(foundRef.status).toBe('APPLIED');
    expect(foundRef.linkedApplicationId).toBe(app2Id);
    expect(JSON.stringify(foundRef)).not.toMatch(/score|rank/i);

    const detailRes = await hrAgent.get(`/api/applications/${app2Id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.application.referralSource).toMatchObject({
      id: refId,
      referrerName: 'Part2 Candidate One',
      relationship: 'Project teammate',
    });

    // Other company HR sees zero of Company A's referrals and gets 404 on app2
    const otherAgent = request.agent(app);
    const csrfOther = (await otherAgent.get('/api/auth/csrf')).body.csrfToken as string;
    await otherAgent
      .post('/api/auth/login')
      .set('x-csrf-token', csrfOther)
      .send({ email: otherHrEmail, password });
    const otherRefs = await otherAgent.get('/api/referrals');
    expect(otherRefs.body.data).toEqual([]);
    const crossApp = await otherAgent.get(`/api/applications/${app2Id}`);
    expect(crossApp.status).toBe(404);

    // Cannot withdraw once APPLIED
    const withdrawApplied = await cand1Agent
      .delete(`/api/me/referrals/${refId}`)
      .set('x-csrf-token', tok1);
    expect(withdrawApplied.status).toBe(409);

    // Move application to SELECTED via real stages + interview feedback, then accept issued offer -> HIRED
    for (const nextStatus of ['SCREENING', 'INTERVIEW'] as const) {
      const curr = await hrAgent.get(`/api/applications/${app2Id}`);
      const tr = await hrAgent
        .post(`/api/applications/${app2Id}/transitions`)
        .set('x-csrf-token', tokHr)
        .send({ toStatus: nextStatus, version: curr.body.application.version });
      expect(tr.status).toBe(200);
    }

    const completedInterview = await prisma.interview.create({
      data: {
        applicationId: app2Id,
        createdBy: hrId,
        title: 'Video Round',
        type: 'VIDEO',
        status: 'COMPLETED',
        locationOrLink: 'https://meet.example.com/round1',
        startsAt: new Date(Date.now() - 3600_000),
        endsAt: new Date(Date.now() - 1800_000),
        timeZone: 'Asia/Kolkata',
      },
    });
    await prisma.interviewFeedback.create({
      data: {
        interviewId: completedInterview.id,
        authorId: hrId,
        rating: 4,
        recommendation: 'YES',
        notes: 'Strong system design fundamentals.',
      },
    });

    const currSelected = await hrAgent.get(`/api/applications/${app2Id}`);
    const selRes = await hrAgent
      .post(`/api/applications/${app2Id}/transitions`)
      .set('x-csrf-token', tokHr)
      .send({ toStatus: 'SELECTED', version: currSelected.body.application.version });
    expect(selRes.status).toBe(200);

    const template = await prisma.offerTemplate.create({
      data: {
        companyId,
        createdBy: hrId,
        name: `Standard Offer ${suffix}`,
        status: 'APPROVED',
        body: 'Offer for {{candidateName}} as {{jobTitle}}.',
      },
    });
    await prisma.application.update({
      where: { id: app2Id },
      data: { status: 'OFFERED' },
    });
    const issuedOffer = await prisma.offer.create({
      data: {
        applicationId: app2Id,
        templateId: template.id,
        issuedBy: hrId,
        salary: 1800000,
        currency: 'INR',
        startDate: new Date(Date.now() + 14 * 86400_000),
        status: 'ISSUED',
        issuedAt: new Date(),
      },
    });
    const acceptRes = await cand2Agent
      .post(`/api/me/offers/${issuedOffer.id}/accept`)
      .set('x-csrf-token', tok2)
      .send({ typedName: 'Part2 Candidate Two', acknowledged: true });
    expect(acceptRes.status).toBe(200);

    const updatedRef = await prisma.candidateReferral.findUnique({ where: { id: refId } });
    expect(updatedRef?.status).toBe('HIRED');

    // Candidate can submit and withdraw an unapplied referral
    const unappliedRef = await cand1Agent
      .post('/api/me/referrals')
      .set('x-csrf-token', tok1)
      .send({
        jobId,
        referredName: 'Withdrawable Peer',
        referredEmail: `withdraw-${suffix}@example.org`,
        relationship: 'Professional contact',
        consentConfirmed: true,
      });
    expect(unappliedRef.status).toBe(201);

    const withdrawnRes = await cand1Agent
      .delete(`/api/me/referrals/${unappliedRef.body.referral.id}`)
      .set('x-csrf-token', tok1);
    expect(withdrawnRes.status).toBe(200);
    expect(withdrawnRes.body.referral.status).toBe('WITHDRAWN');
  });

  it('enforces scoped read-only API keys, feeds, and HR CSV import with validation preview', async () => {
    const app = createApp();
    const adminAgent = request.agent(app);
    const aCsrf0 = (await adminAgent.get('/api/auth/csrf')).body.csrfToken as string;
    const aLogin = await adminAgent
      .post('/api/auth/login')
      .set('x-csrf-token', aCsrf0)
      .send({ email: adminEmail, password });
    const adminCsrf = aLogin.body.csrfToken as string;

    // Public unauthenticated feeds
    const jsonFeed = await request(app).get('/api/public/feed.json');
    expect(jsonFeed.status).toBe(200);
    expect(jsonFeed.body.items.some((i: { id: string }) => i.id === jobId)).toBe(true);

    const rssFeed = await request(app).get('/api/public/feed.xml');
    expect(rssFeed.status).toBe(200);
    expect(rssFeed.text).toContain('<rss version="2.0">');
    expect(rssFeed.text).toContain(jobSlug);

    // Admin creates a scoped read-only API key (jobs:read only, minimum rate limit 10)
    const createKeyRes = await adminAgent
      .post('/api/admin/api-keys')
      .set('x-csrf-token', adminCsrf)
      .send({
        name: 'External Jobs Widget',
        scopes: ['jobs:read'],
        rateLimitPerMin: 10,
      });
    expect(createKeyRes.status).toBe(201);
    const rawKey = createKeyRes.body.rawKey as string;
    const keyId = createKeyRes.body.apiKey.id as string;
    expect(rawKey.startsWith('ats_pk_')).toBe(true);

    // Stored hashed, raw key never returned in listing
    const listKeysRes = await adminAgent.get('/api/admin/api-keys');
    expect(listKeysRes.status).toBe(200);
    expect(JSON.stringify(listKeysRes.body)).not.toContain(rawKey);
    const dbKey = await prisma.apiKey.findUnique({ where: { id: keyId } });
    expect(dbKey?.keyHash).not.toBe(rawKey);

    // Unauthenticated /api/v1 rejected, read-only rejects POST with 405
    expect((await request(app).get('/api/v1/jobs')).status).toBe(401);
    expect((await request(app).post('/api/v1/jobs').send({})).status).toBe(405);

    // Valid scope succeeds; missing feed:read scope returns 403
    const jobsRes = await request(app)
      .get('/api/v1/jobs')
      .set('Authorization', `Bearer ${rawKey}`);
    expect(jobsRes.status).toBe(200);
    expect(jobsRes.body.data.some((j: { slug: string }) => j.slug === jobSlug)).toBe(true);

    const singleJob = await request(app)
      .get(`/api/v1/jobs/${jobSlug}`)
      .set('x-api-key', rawKey);
    expect(singleJob.status).toBe(200);
    expect(singleJob.body.job.slug).toBe(jobSlug);

    const forbiddenFeed = await request(app)
      .get('/api/v1/feed.json')
      .set('x-api-key', rawKey);
    expect(forbiddenFeed.status).toBe(403);

    // Per-key rate limit returns 429 (2 allowed calls above + 8 more = 10 limit; 11th returns 429)
    for (let i = 0; i < 8; i += 1) {
      const r = await request(app).get('/api/v1/jobs').set('x-api-key', rawKey);
      expect(r.status).toBe(200);
    }
    const overLimit = await request(app).get('/api/v1/jobs').set('x-api-key', rawKey);
    expect(overLimit.status).toBe(429);
    expect(overLimit.headers['retry-after']).toBeDefined();

    // Revoking key blocks subsequent access
    const revokeRes = await adminAgent
      .post(`/api/admin/api-keys/${keyId}/revoke`)
      .set('x-csrf-token', adminCsrf)
      .send({});
    expect(revokeRes.status).toBe(200);
    const afterRevoke = await request(app).get('/api/v1/jobs').set('x-api-key', rawKey);
    expect(afterRevoke.status).toBe(401);

    // HR CSV import preview + validation + commit
    const hrAgent = request.agent(app);
    const hCsrf0 = (await hrAgent.get('/api/auth/csrf')).body.csrfToken as string;
    const hLogin = await hrAgent
      .post('/api/auth/login')
      .set('x-csrf-token', hCsrf0)
      .send({ email: hrEmail, password });
    const hrCsrf = hLogin.body.csrfToken as string;

    const mixedCsv = [
      'title,department,location,workMode,employmentType,description,requirements,skills,minExperienceYears,salaryMin,salaryMax,salaryCurrency,openingsCount',
      `"QA Automation Lead ${suffix}","Engineering","Pune","REMOTE","FULL_TIME","Own automated testing suites and release readiness workflows across web and API layers.","3+ years writing Playwright and API integration tests.","Playwright;TypeScript",3,1100000,1500000,"INR",1`,
      `"X","Engineering","Pune","REMOTE","FULL_TIME","Too short","Bad","TS",1,500,100,"INR",1`,
    ].join('\n');

    const previewRes = await hrAgent
      .post('/api/jobs/import/preview')
      .set('x-csrf-token', hrCsrf)
      .send({ csvText: mixedCsv });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.totalRows).toBe(2);
    expect(previewRes.body.validCount).toBe(1);
    expect(previewRes.body.invalidCount).toBe(1);

    // Reject commit if invalid rows exist and skipInvalid is false
    const rejectedCommit = await hrAgent
      .post('/api/jobs/import/commit')
      .set('x-csrf-token', hrCsrf)
      .send({ csvText: mixedCsv, skipInvalid: false });
    expect(rejectedCommit.status).toBe(400);

    // Commit valid rows when skipInvalid is true -> creates DRAFT job
    const okCommit = await hrAgent
      .post('/api/jobs/import/commit')
      .set('x-csrf-token', hrCsrf)
      .send({ csvText: mixedCsv, skipInvalid: true });
    expect(okCommit.status).toBe(201);
    expect(okCommit.body.importedCount).toBe(1);
    expect(okCommit.body.skippedCount).toBe(1);
    expect(okCommit.body.jobs[0].status).toBe('DRAFT');
  });
});

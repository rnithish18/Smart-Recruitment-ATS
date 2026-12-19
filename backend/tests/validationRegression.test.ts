process.env.NODE_ENV = 'test';
import { PassThrough } from 'node:stream';
import argon2 from 'argon2';
import pino from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

const SECRET_SENTINEL = 'SENTINEL_SECRET_VALUE_DO_NOT_ECHO_99182';

function assertCleanErrorResponse(
  res: request.Response,
  expectedStatus: number,
  expectedRequestId: string,
) {
  expect(res.status).toBe(expectedStatus);
  expect(res.headers['x-request-id']).toBe(expectedRequestId);
  expect(res.body?.error).toBeDefined();
  expect(typeof res.body.error.message).toBe('string');
  expect(res.body.error.message.length).toBeGreaterThan(0);
  expect(res.body.error.requestId).toBe(expectedRequestId);

  const rawText = JSON.stringify(res.body);
  expect(rawText).not.toContain(SECRET_SENTINEL);
  expect(rawText).not.toMatch(/\bat\s+\S+\s*\(/);
  expect(rawText).not.toContain('SyntaxError');
  expect(rawText).not.toContain('ZodError');
  expect(rawText).not.toContain('PrismaClient');
}

describe('API Validation Regression & Secret-Safe Error Handling', () => {
  const suffix = `valreg-${Date.now()}`;
  const password = 'ValidationPass!2026';
  const candEmail = `val-cand-${suffix}@example.com`;
  const hrEmail = `val-hr-${suffix}@example.com`;
  const adminEmail = `val-admin-${suffix}@example.com`;

  let companyId = '';
  let candId = '';
  let hrId = '';
  let adminId = '';
  let jobId = '';
  let resumeId = '';
  let applicationId = '';
  let assessmentId = '';
  let offerId = '';
  let refToken = '';

  const app = createApp();

  beforeAll(async () => {
    for (const [code, label] of [
      ['ADMIN', 'Administrator'],
      ['HR', 'HR Recruiter'],
      ['CANDIDATE', 'Candidate'],
    ] as const) {
      await prisma.role.upsert({
        where: { code },
        update: {},
        create: { code, label },
      });
    }

    const company = await prisma.company.create({
      data: {
        name: `Validation Co ${suffix}`,
        slug: `val-co-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    companyId = company.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [cand, hr, admin] = await Promise.all([
      prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hash,
          fullName: 'Val Candidate',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12-v1',
          candidateProfile: { create: {} },
        },
      }),
      prisma.user.create({
        data: {
          email: hrEmail,
          passwordHash: hash,
          fullName: 'Val HR',
          roleCode: 'HR',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: adminEmail,
          passwordHash: hash,
          fullName: 'Val Admin',
          roleCode: 'ADMIN',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);
    candId = cand.id;
    hrId = hr.id;
    adminId = admin.id;

    const job = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `val-job-${suffix}`,
        title: 'Validation Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        description: 'Ensure backend validation and schemas remain regression free.',
        requirements: 'TypeScript and API testing skills required.',
        skills: ['TypeScript'],
        status: 'PUBLISHED',
        approvalStatus: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    jobId = job.id;

    const assessment = await prisma.assessment.create({
      data: {
        companyId,
        jobId,
        createdBy: hrId,
        title: 'Validation Quiz',
        isPublished: true,
        questions: {
          create: [
            {
              orderIndex: 0,
              prompt: 'Pick A',
              optionsJson: ['A', 'B'],
              correctOptionIndex: 0,
              points: 1,
            },
          ],
        },
      },
    });
    assessmentId = assessment.id;

    const fakeResume = await prisma.resume.create({
      data: {
        candidateId: candId,
        storageKey: `valreg-resume-${suffix}.pdf`,
        originalName: 'resume.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 128,
        sha256: '0'.repeat(64),
      },
    });
    resumeId = fakeResume.id;

    const fakeApp = await prisma.application.create({
      data: {
        jobId,
        candidateId: candId,
        resumeId,
        status: 'APPLIED',
      },
    });
    applicationId = fakeApp.id;
    offerId = '550e8400-e29b-41d4-a716-446655440099';
    refToken = `ref-tok-${suffix}-0123456789abcdef`;
  });

  afterAll(async () => {
    try {
      if (applicationId) {
        await prisma.application.deleteMany({ where: { id: applicationId } });
      }
      if (resumeId) {
        await prisma.resume.deleteMany({ where: { id: resumeId } });
      }
      if (assessmentId) {
        await prisma.assessment.deleteMany({ where: { id: assessmentId } });
      }
      if (companyId) {
        await prisma.job.deleteMany({ where: { companyId } });
        await prisma.user.deleteMany({ where: { id: { in: [candId, hrId, adminId].filter(Boolean) } } });
        await prisma.company.deleteMany({ where: { id: companyId } });
      } else if ([candId, hrId, adminId].some(Boolean)) {
        await prisma.user.deleteMany({ where: { id: { in: [candId, hrId, adminId].filter(Boolean) } } });
      }
    } finally {
      await pgPool.end();
    }
  });

  async function signInAgent(email: string) {
    const agent = request.agent(app);
    const csrfInit = await agent.get('/api/auth/csrf');
    const loginRes = await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrfInit.body.csrfToken as string)
      .send({ email, password });
    expect(loginRes.status).toBe(200);
    return { agent, csrfToken: loginRes.body.csrfToken as string };
  }

  it('rejects malformed JSON, missing fields, wrong types, and oversized strings safely across all main routes', async () => {
    const anonAgent = request.agent(app);
    const anonCsrfRes = await anonAgent.get('/api/auth/csrf');
    const anonCsrf = anonCsrfRes.body.csrfToken as string;

    const cand = await signInAgent(candEmail);
    const hr = await signInAgent(hrEmail);
    const admin = await signInAgent(adminEmail);

    const routes: Array<{
      name: string;
      method: 'post' | 'put' | 'patch';
      url: string;
      agent: ReturnType<typeof request.agent>;
      csrfToken: string;
      wrongTypeBody: Record<string, unknown>;
      oversizedBody: Record<string, unknown>;
    }> = [
      {
        name: 'register',
        method: 'post',
        url: '/api/auth/register',
        agent: anonAgent,
        csrfToken: anonCsrf,
        wrongTypeBody: {
          email: 12345,
          password: SECRET_SENTINEL,
          fullName: true,
          privacyAccepted: 'true',
        },
        oversizedBody: {
          email: `${SECRET_SENTINEL}@example.com`,
          password: `${SECRET_SENTINEL}_${'p'.repeat(200)}`,
          fullName: `${SECRET_SENTINEL}_${'n'.repeat(200)}`,
          privacyAccepted: true,
        },
      },
      {
        name: 'login',
        method: 'post',
        url: '/api/auth/login',
        agent: anonAgent,
        csrfToken: anonCsrf,
        wrongTypeBody: {
          email: 123,
          password: `${SECRET_SENTINEL}`,
        },
        oversizedBody: {
          email: `${SECRET_SENTINEL}@example.com`,
          password: `${SECRET_SENTINEL}_${'p'.repeat(200)}`,
        },
      },
      {
        name: 'profile save',
        method: 'put',
        url: '/api/me/profile',
        agent: cand.agent,
        csrfToken: cand.csrfToken,
        wrongTypeBody: {
          fullName: 123,
          city: false,
          headline: `${SECRET_SENTINEL}`,
          yearsExperience: 'not-a-number',
          skills: 'not-an-array',
        },
        oversizedBody: {
          fullName: `${SECRET_SENTINEL}_${'f'.repeat(200)}`,
          city: 'Bengaluru',
          headline: `${SECRET_SENTINEL}_${'h'.repeat(300)}`,
          yearsExperience: 3,
          skills: ['TypeScript'],
        },
      },
      {
        name: 'job save',
        method: 'post',
        url: '/api/jobs',
        agent: hr.agent,
        csrfToken: hr.csrfToken,
        wrongTypeBody: {
          title: 123,
          department: true,
          location: 'BLR',
          workMode: `${SECRET_SENTINEL}${'w'.repeat(100)}`,
          employmentType: 'FULL_TIME',
          description: 999,
          requirements: 'Valid reqs here.',
        },
        oversizedBody: {
          title: `${SECRET_SENTINEL}_${'t'.repeat(200)}`,
          department: 'Eng',
          location: 'BLR',
          workMode: 'REMOTE',
          employmentType: 'FULL_TIME',
          description: `${SECRET_SENTINEL}_${'d'.repeat(10100)}`,
          requirements: 'TypeScript 3y',
        },
      },
      {
        name: 'apply',
        method: 'post',
        url: `/api/me/jobs/${jobId}/applications`,
        agent: cand.agent,
        csrfToken: cand.csrfToken,
        wrongTypeBody: {
          resumeId: 12345,
          coverNote: `${SECRET_SENTINEL}`,
        },
        oversizedBody: {
          resumeId: '550e8400-e29b-41d4-a716-446655440000',
          coverNote: `${SECRET_SENTINEL}_${'c'.repeat(2100)}`,
        },
      },
      {
        name: 'message send',
        method: 'post',
        url: `/api/me/applications/${applicationId}/messages`,
        agent: cand.agent,
        csrfToken: cand.csrfToken,
        wrongTypeBody: { body: 98765, extraSecret: SECRET_SENTINEL },
        oversizedBody: { body: `${SECRET_SENTINEL}_${'m'.repeat(2100)}` },
      },
      {
        name: 'offer sign',
        method: 'post',
        url: `/api/me/offers/${offerId}/accept`,
        agent: cand.agent,
        csrfToken: cand.csrfToken,
        wrongTypeBody: { typedName: 123, acknowledged: 'yes' },
        oversizedBody: {
          typedName: `${SECRET_SENTINEL}_${'n'.repeat(200)}`,
          acknowledged: true,
        },
      },
      {
        name: 'assessment submit',
        method: 'post',
        url: `/api/me/assessments/${assessmentId}/submit`,
        agent: cand.agent,
        csrfToken: cand.csrfToken,
        wrongTypeBody: { answers: [SECRET_SENTINEL] },
        oversizedBody: {
          answers: Array.from({ length: 30 }, () => 0),
        },
      },
      {
        name: 'reference submit',
        method: 'post',
        url: `/api/public/references/${refToken}`,
        agent: anonAgent,
        csrfToken: anonCsrf,
        wrongTypeBody: { feedbackText: 42, consentConfirmed: 'true' },
        oversizedBody: {
          feedbackText: `${SECRET_SENTINEL}_${'r'.repeat(2100)}`,
          consentConfirmed: true,
        },
      },
      {
        name: 'CSV preview',
        method: 'post',
        url: '/api/jobs/import/preview',
        agent: hr.agent,
        csrfToken: hr.csrfToken,
        wrongTypeBody: { csvText: ['bad', SECRET_SENTINEL] },
        oversizedBody: { csvText: `${SECRET_SENTINEL}_${'x'.repeat(200_100)}` },
      },
      {
        name: 'API key create',
        method: 'post',
        url: '/api/admin/api-keys',
        agent: admin.agent,
        csrfToken: admin.csrfToken,
        wrongTypeBody: { name: 99, scopes: 'jobs:read', rateLimitPerMin: 'fast' },
        oversizedBody: {
          name: `${SECRET_SENTINEL}_${'k'.repeat(200)}`,
          scopes: ['jobs:read'],
        },
      },
    ];

    for (let i = 0; i < routes.length; i += 1) {
      const r = routes[i]!;

      const reqIdJson = `req-malformed-${i}-1234`;
      const malformedRes = await r.agent[r.method](r.url)
        .set('x-request-id', reqIdJson)
        .set('x-csrf-token', r.csrfToken)
        .set('Content-Type', 'application/json')
        .send(`{"password": "${SECRET_SENTINEL}", invalidJson`);
      assertCleanErrorResponse(malformedRes, 400, reqIdJson);
      expect(malformedRes.body.error.code).toBe('INVALID_JSON');

      const reqIdEmpty = `req-missing-${i}-1234`;
      const missingRes = await r.agent[r.method](r.url)
        .set('x-request-id', reqIdEmpty)
        .set('x-csrf-token', r.csrfToken)
        .send({});
      assertCleanErrorResponse(missingRes, 400, reqIdEmpty);

      const reqIdWrong = `req-wrongtype-${i}-1234`;
      const wrongRes = await r.agent[r.method](r.url)
        .set('x-request-id', reqIdWrong)
        .set('x-csrf-token', r.csrfToken)
        .send(r.wrongTypeBody);
      assertCleanErrorResponse(wrongRes, 400, reqIdWrong);

      const reqIdBig = `req-oversized-${i}-1234`;
      const oversizedRes = await r.agent[r.method](r.url)
        .set('x-request-id', reqIdBig)
        .set('x-csrf-token', r.csrfToken)
        .send(r.oversizedBody);
      assertCleanErrorResponse(oversizedRes, 400, reqIdBig);
    }

    // Also confirm direct Zod .parse() controller throws are converted into secret-safe 400 responses
    const toggleReqId = 'req-toggle-parse-1234';
    const toggleRes = await hr.agent
      .patch(`/api/assessments/${assessmentId}/publish`)
      .set('x-request-id', toggleReqId)
      .set('x-csrf-token', hr.csrfToken)
      .send({ isPublished: 'invalid' });
    assertCleanErrorResponse(toggleRes, 400, toggleReqId);
    expect(toggleRes.body.error.fields?.isPublished).toBe('Expected boolean, received string');
  });

  it('keeps logger output free of err.body when logging errors', () => {
    const stream = new PassThrough();
    let captured = '';
    stream.on('data', (chunk) => {
      captured += chunk.toString('utf8');
    });

    const testLogger = pino(
      {
        level: 'error',
        redact: { paths: ['err.body', 'password', 'secret'], censor: '[REDACTED]' },
      },
      stream,
    );

    const errWithBody = Object.assign(new SyntaxError('Parse error'), {
      body: `{"password":"${SECRET_SENTINEL}"}`,
    });
    testLogger.error({ err: errWithBody, requestId: 'req-log-check-1' }, 'Error log test');
    expect(captured).not.toContain(SECRET_SENTINEL);
  });
});

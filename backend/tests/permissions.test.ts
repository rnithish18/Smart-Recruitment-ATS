process.env.NODE_ENV = 'test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

const app = createApp();

async function loginAs(email: string, password: string) {
  const agent = request.agent(app);
  const csrf1 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const loginRes = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrf1)
    .send({ email, password });
  expect(loginRes.status).toBe(200);
  const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  return { agent, csrf };
}

describe('Table-driven Permission Matrix (7 Actors across 2 Companies)', () => {
  const password = 'MatrixPassword!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  let jobAId = '';
  let cand1Id = '';
  let cand1ResumeId = '';
  let cand1AppId = '';
  let tplAId = '';

  const emails = {
    adminA: `pm-admin-a-${suffix}@example.com`,
    hrA: `pm-hr-a-${suffix}@example.com`,
    adminB: `pm-admin-b-${suffix}@example.com`,
    hrB: `pm-hr-b-${suffix}@example.com`,
    cand1: `pm-cand-1-${suffix}@example.com`,
    cand2: `pm-cand-2-${suffix}@example.com`,
  };

  let clients: Record<keyof typeof emails, { agent: ReturnType<typeof request.agent>; csrf: string }>;

  beforeAll(async () => {
    for (const r of [
      { code: 'ADMIN', label: 'Administrator' },
      { code: 'HR', label: 'HR Recruiter' },
      { code: 'CANDIDATE', label: 'Candidate' },
    ]) {
      await prisma.role.upsert({ where: { code: r.code }, update: {}, create: r });
    }

    const [cA, cB] = await Promise.all([
      prisma.company.create({
        data: { name: `PM Co A ${suffix}`, slug: `pm-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `PM Co B ${suffix}`, slug: `pm-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [adminA, hrA, , , cand1] = await Promise.all([
      prisma.user.create({
        data: { email: emails.adminA, passwordHash: hash, fullName: 'Admin A', roleCode: 'ADMIN', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.hrA, passwordHash: hash, fullName: 'HR A', roleCode: 'HR', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.adminB, passwordHash: hash, fullName: 'Admin B', roleCode: 'ADMIN', companyId: companyBId },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'HR B', roleCode: 'HR', companyId: companyBId },
      }),
      prisma.user.create({
        data: {
          email: emails.cand1,
          passwordHash: hash,
          fullName: 'Cand 1',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: { city: 'Bengaluru', headline: 'Dev', yearsExperience: 3, skills: ['TS'] },
          },
        },
      }),
      prisma.user.create({
        data: { email: emails.cand2, passwordHash: hash, fullName: 'Cand 2', roleCode: 'CANDIDATE', companyId: null },
      }),
    ]);

    const job = await prisma.job.create({
      data: {
        companyId: companyAId,
        createdBy: hrA.id,
        slug: `pm-job-${suffix}`,
        title: 'PM Test Job',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Job description with sufficient length.',
        requirements: 'Requirements text.',
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    jobAId = job.id;

    const tpl = await prisma.offerTemplate.create({
      data: {
        companyId: companyAId,
        name: 'PM Template',
        body: 'Offer for {{candidate_name}} at {{company_name}} for {{salary}} starting {{start_date}} ({{offer_date}}).',
        status: 'DRAFT',
        createdBy: hrA.id,
      },
    });
    tplAId = tpl.id;

    clients = {
      adminA: await loginAs(emails.adminA, password),
      hrA: await loginAs(emails.hrA, password),
      adminB: await loginAs(emails.adminB, password),
      hrB: await loginAs(emails.hrB, password),
      cand1: await loginAs(emails.cand1, password),
      cand2: await loginAs(emails.cand2, password),
    };

    const up = await clients.cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', clients.cand1.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF'), {
        filename: 'pm.pdf',
        contentType: 'application/pdf',
      });
    cand1ResumeId = up.body.resume.id as string;

    const appCreate = await clients.cand1.agent
      .post(`/api/me/jobs/${jobAId}/applications`)
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ resumeId: cand1ResumeId });
    cand1AppId = appCreate.body.application.id as string;
    cand1Id = cand1.id;
    void adminA;
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.offerTemplate.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.applicationStart.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.resume.deleteMany({ where: { candidate: { email: { in: [emails.cand1, emails.cand2] } } } });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('enforces the full permission matrix with 401/403/404 isolation', async () => {
    const matrix = [
      {
        label: 'Public jobs board',
        method: 'get' as const,
        path: '/api/public/jobs',
        expected: { visitor: 200, cand1: 200, cand2: 200, hrA: 200, adminA: 200, hrB: 200, adminB: 200 },
      },
      {
        label: 'Company A job detail',
        method: 'get' as const,
        path: `/api/jobs/${jobAId}`,
        expected: { visitor: 401, cand1: 403, cand2: 403, hrA: 200, adminA: 200, hrB: 404, adminB: 404 },
      },
      {
        label: 'Candidate 1 resume file',
        method: 'get' as const,
        path: `/api/me/resumes/${cand1ResumeId}/file`,
        expected: { visitor: 401, cand1: 200, cand2: 404, hrA: 403, adminA: 403, hrB: 403, adminB: 403 },
      },
      {
        label: 'Candidate 1 own application detail',
        method: 'get' as const,
        path: `/api/me/applications/${cand1AppId}`,
        expected: { visitor: 401, cand1: 200, cand2: 404, hrA: 403, adminA: 403, hrB: 403, adminB: 403 },
      },
      {
        label: 'Staff application detail (Company A)',
        method: 'get' as const,
        path: `/api/applications/${cand1AppId}`,
        expected: { visitor: 401, cand1: 403, cand2: 403, hrA: 200, adminA: 200, hrB: 404, adminB: 404 },
      },
      {
        label: 'Staff application resume download (Company A)',
        method: 'get' as const,
        path: `/api/applications/${cand1AppId}/resume`,
        expected: { visitor: 401, cand1: 403, cand2: 403, hrA: 200, adminA: 200, hrB: 404, adminB: 404 },
      },
      {
        label: 'Analytics summary',
        method: 'get' as const,
        path: '/api/analytics/summary',
        expected: { visitor: 401, cand1: 403, cand2: 403, hrA: 200, adminA: 200, hrB: 200, adminB: 200 },
      },
      {
        label: 'Admin users list',
        method: 'get' as const,
        path: '/api/admin/users',
        expected: { visitor: 401, cand1: 403, cand2: 403, hrA: 403, adminA: 200, hrB: 403, adminB: 200 },
      },
      {
        label: 'Admin notifications log',
        method: 'get' as const,
        path: '/api/admin/notifications',
        expected: { visitor: 401, cand1: 403, cand2: 403, hrA: 403, adminA: 200, hrB: 403, adminB: 200 },
      },
      {
        label: 'Approve Company A offer template',
        method: 'post' as const,
        path: `/api/offer-templates/${tplAId}/approve`,
        expected: { visitor: 403, cand1: 403, cand2: 403, hrA: 403, adminB: 404, hrB: 403, adminA: 200 },
      },
      {
        label: 'Saved jobs endpoint',
        method: 'get' as const,
        path: '/api/me/saved-jobs',
        expected: { visitor: 401, cand1: 200, cand2: 200, hrA: 403, adminA: 403, hrB: 403, adminB: 403 },
      },
      {
        label: 'Candidate own photo endpoint',
        method: 'get' as const,
        path: '/api/me/photo',
        expected: { visitor: 401, cand1: 404, cand2: 404, hrA: 403, adminA: 403, hrB: 403, adminB: 403 },
      },
      {
        label: 'Staff candidate photo endpoint (hidden by default)',
        method: 'get' as const,
        path: `/api/candidates/${cand1Id}/photo`,
        expected: { visitor: 401, cand1: 403, cand2: 403, hrA: 404, adminA: 404, hrB: 404, adminB: 404 },
      },
    ];

    for (const row of matrix) {
      // Visitor
      const visRes =
        row.method === 'get'
          ? await request(app).get(row.path)
          : await request(app).post(row.path);
      expect(visRes.status, `${row.label} [visitor]`).toBe(row.expected.visitor);

      for (const actor of ['cand1', 'cand2', 'hrA', 'hrB', 'adminB', 'adminA'] as const) {
        const c = clients[actor];
        const res =
          row.method === 'get'
            ? await c.agent.get(row.path)
            : await c.agent.post(row.path).set('x-csrf-token', c.csrf);
        expect(res.status, `${row.label} [${actor}]`).toBe(row.expected[actor]);
      }
    }
  });
});

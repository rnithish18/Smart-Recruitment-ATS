import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';

const app = createApp();
const suffix = `audit-${Date.now()}`;
const password = 'TestPassword!123';

async function loginAs(email: string) {
  const agent = request.agent(app);
  const csrf0 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrf0)
    .send({ email, password });
  expect(res.status).toBe(200);
  return { agent, csrf: res.body.csrfToken as string };
}

describe('Admin Audit Log, Privacy Scrubbing & CSV Export Security', () => {
  let companyAId = '';
  let companyBId = '';
  let adminAId = '';
  let formulaActorId = '';
  let hrBId = '';
  let candAId = '';
  let candOtherId = '';
  let jobAId = '';
  let jobBId = '';
  let appAId = '';
  let appBId = '';

  const emails = {
    adminA: `audit-admin-a-${suffix}@example.com`,
    hrA: `audit-hr-a-${suffix}@example.com`,
    formulaAdmin: `audit-formula-${suffix}@example.com`,
    hrB: `audit-hr-b-${suffix}@example.com`,
    candA: `audit-cand-a-${suffix}@example.com`,
    candOther: `audit-cand-b-${suffix}@example.com`,
  };

  beforeAll(async () => {
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [coA, coB] = await Promise.all([
      prisma.company.create({
        data: {
          name: `Audit Co A ${suffix}`,
          slug: `audit-co-a-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
      prisma.company.create({
        data: {
          name: `Audit Co B ${suffix}`,
          slug: `audit-co-b-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
    ]);
    companyAId = coA.id;
    companyBId = coB.id;

    const [adminA, hrA, formulaActor, hrB, candA, candOther] = await Promise.all([
      prisma.user.create({
        data: { email: emails.adminA, passwordHash: hash, fullName: 'Audit Admin A', roleCode: 'ADMIN', companyId: companyAId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.hrA, passwordHash: hash, fullName: 'Audit HR A', roleCode: 'HR', companyId: companyAId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.formulaAdmin, passwordHash: hash, fullName: '+SUM(A1:A2)', roleCode: 'ADMIN', companyId: companyAId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'Company B Secret HR', roleCode: 'HR', companyId: companyBId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: {
          email: emails.candA,
          passwordHash: hash,
          fullName: '@evilCandidate',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          candidateProfile: { create: { showPhotoToRecruiters: true, photoKey: 'secret/photo-key.webp' } },
        },
      }),
      prisma.user.create({
        data: {
          email: emails.candOther,
          passwordHash: hash,
          fullName: '\tTabFormula',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    adminAId = adminA.id;
    void hrA;
    formulaActorId = formulaActor.id;
    hrBId = hrB.id;
    candAId = candA.id;
    candOtherId = candOther.id;

    const [jobA, jobB] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: adminAId,
          slug: `audit-job-a-${suffix}`,
          title: '-DashTitleRole',
          department: 'Platform',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Audit test role A',
          requirements: 'TypeScript',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyBId,
          createdBy: hrBId,
          slug: `audit-job-b-${suffix}`,
          title: 'Secret Company B Job',
          department: 'Finance',
          location: 'Pune',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          description: 'Audit test role B',
          requirements: 'SQL',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
    ]);
    jobAId = jobA.id;
    jobBId = jobB.id;

    const [resA, resB] = await Promise.all([
      prisma.resume.create({
        data: {
          candidateId: candAId,
          storageKey: `audit-res-a-${suffix}.pdf`,
          originalName: 'audit-a.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          sha256: '0'.repeat(64),
        },
      }),
      prisma.resume.create({
        data: {
          candidateId: candOtherId,
          storageKey: `audit-res-b-${suffix}.pdf`,
          originalName: 'audit-b.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          sha256: '1'.repeat(64),
        },
      }),
    ]);

    const [appA, appB] = await Promise.all([
      prisma.application.create({
        data: { jobId: jobAId, candidateId: candAId, resumeId: resA.id, status: 'APPLIED' },
      }),
      prisma.application.create({
        data: { jobId: jobBId, candidateId: candOtherId, resumeId: resB.id, status: 'SCREENING' },
      }),
    ]);
    appAId = appA.id;
    appBId = appB.id;

    await prisma.activityLog.createMany({
      data: [
        {
          companyId: companyAId,
          actorId: adminAId,
          action: 'TEST_AUDIT_ALPHA',
          entityType: 'job',
          entityId: jobAId,
          details: {
            title: 'Allowed metadata',
            secretToken: 'TOP_SECRET_MUST_NOT_APPEAR',
            messageBody: 'PRIVATE_CHAT_BODY_DO_NOT_LEAK',
            resumeContent: 'CONFIDENTIAL_CV_TEXT',
          },
          createdAt: new Date('2026-06-15T10:00:00.000Z'),
        },
        {
          companyId: companyAId,
          actorId: formulaActorId,
          action: 'TEST_AUDIT_BETA',
          entityType: 'company',
          entityId: companyAId,
          details: { status: 'VERIFIED' },
          createdAt: new Date('2026-08-20T10:00:00.000Z'),
        },
        {
          companyId: companyBId,
          actorId: hrBId,
          action: 'COMPANY_B_ONLY',
          entityType: 'job',
          entityId: jobBId,
        },
      ],
    });
  });

  afterAll(async () => {
    const companyIds = [companyAId, companyBId].filter(Boolean);
    const appIds = [appAId, appBId].filter(Boolean);
    const jobIds = [jobAId, jobBId].filter(Boolean);
    const candIds = [candAId, candOtherId].filter(Boolean);
    if (companyIds.length > 0) {
      await prisma.activityLog.deleteMany({ where: { companyId: { in: companyIds } } });
    }
    if (appIds.length > 0) {
      await prisma.application.deleteMany({ where: { id: { in: appIds } } });
    }
    if (jobIds.length > 0) {
      await prisma.job.deleteMany({ where: { id: { in: jobIds } } });
    }
    if (candIds.length > 0) {
      await prisma.resume.deleteMany({ where: { candidateId: { in: candIds } } });
      await prisma.candidateProfile.deleteMany({ where: { userId: { in: candIds } } });
    }
    if (companyIds.length > 0) {
      await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
    }
    if (candIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: candIds } } });
    }
    if (companyIds.length > 0) {
      await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    }
  });

  it('filters/paginates audit logs, scrubs sensitive detail keys, and exports formula-safe filtered CSV for Admin only', async () => {
    const adminClient = await loginAs(emails.adminA);
    const hrClient = await loginAs(emails.hrA);
    const candClient = await loginAs(emails.candA);

    expect((await request(app).get('/api/admin/activity/export.csv')).status).toBe(401);
    expect((await hrClient.agent.get('/api/admin/activity/export.csv')).status).toBe(403);
    expect((await candClient.agent.get('/api/admin/activity/export.csv')).status).toBe(403);

    const paged = await adminClient.agent.get(
      '/api/admin/activity?page=1&pageSize=1&dateFrom=2026-06-01&dateTo=2026-09-01',
    );
    expect(paged.status).toBe(200);
    expect(paged.body.total).toBe(2);
    expect(paged.body.data).toHaveLength(1);
    expect(paged.body.data[0].action).toBe('TEST_AUDIT_BETA');

    const jsonAll = await adminClient.agent.get('/api/admin/activity?dateFrom=2026-06-01&dateTo=2026-07-01');
    expect(jsonAll.status).toBe(200);
    expect(jsonAll.body.total).toBe(1);
    expect(jsonAll.body.data[0].details).toEqual({ title: 'Allowed metadata' });
    const jsonSerialized = JSON.stringify(jsonAll.body);
    expect(jsonSerialized).not.toContain('TOP_SECRET_MUST_NOT_APPEAR');
    expect(jsonSerialized).not.toContain('PRIVATE_CHAT_BODY_DO_NOT_LEAK');
    expect(jsonSerialized).not.toContain('CONFIDENTIAL_CV_TEXT');
    expect(jsonSerialized).not.toContain('COMPANY_B_ONLY');

    const csvFiltered = await adminClient.agent.get(
      `/api/admin/activity/export.csv?actorId=${formulaActorId}&dateFrom=2026-08-01&dateTo=2026-08-31`,
    );
    expect(csvFiltered.status).toBe(200);
    expect(csvFiltered.headers['content-type']).toContain('text/csv');
    expect(csvFiltered.headers['x-content-type-options']).toBe('nosniff');
    expect(csvFiltered.text).toContain('Log ID,Actor,Action,Entity Type,Record ID,Timestamp');
    expect(csvFiltered.text).toContain("'+SUM(A1:A2)");
    expect(csvFiltered.text).toContain('TEST_AUDIT_BETA');
    expect(csvFiltered.text).not.toContain('TEST_AUDIT_ALPHA');
    expect(csvFiltered.text).not.toContain('COMPANY_B_ONLY');
    expect(csvFiltered.text).not.toContain('TOP_SECRET_MUST_NOT_APPEAR');
    expect(csvFiltered.text).not.toContain('CONFIDENTIAL_CV_TEXT');
  });

  it('exports HR applications CSV without match scores or photos and escapes formula cells cleanly', async () => {
    const hrClient = await loginAs(emails.hrA);
    const candClient = await loginAs(emails.candA);

    expect((await candClient.agent.get('/api/applications/export.csv')).status).toBe(403);

    const res = await hrClient.agent.get('/api/applications/export.csv?includeClosed=true');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.text).toContain(
      'Application ID,Candidate Name,Candidate Email,Job Title,Department,Stage,Submitted At,Last Updated',
    );
    expect(res.text).toContain("'@evilCandidate");
    expect(res.text).toContain("'-DashTitleRole");
    expect(res.text).not.toContain('Secret Company B Job');
    expect(res.text).not.toContain('secret/photo-key.webp');
    expect(res.text.toLowerCase()).not.toContain('match');
    expect(res.text.toLowerCase()).not.toContain('photo');
  });
});

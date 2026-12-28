import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';

const app = createApp();
const suffix = `cmd-${Date.now()}`;
const password = 'TestPassword!123';

async function loginAs(email: string) {
  const agent = request.agent(app);
  const csrf0 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrf0)
    .send({ email, password });
  expect(res.status).toBe(200);
  return agent;
}

describe('Command Palette API Role & Company Search Isolation', () => {
  let companyAId = '';
  let companyBId = '';
  let hrAId = '';
  let hrBId = '';
  let candAId = '';
  let candBId = '';
  let jobAId = '';
  let jobBId = '';
  let appAId = '';
  let appBId = '';

  const emails = {
    hrA: `cmd-hr-a-${suffix}@example.com`,
    hrB: `cmd-hr-b-${suffix}@example.com`,
    candA: `cmd-cand-a-${suffix}@example.com`,
    candB: `cmd-cand-b-${suffix}@example.com`,
  };

  beforeAll(async () => {
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [coA, coB] = await Promise.all([
      prisma.company.create({
        data: {
          name: `Palette Co A ${suffix}`,
          slug: `palette-co-a-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
      prisma.company.create({
        data: {
          name: `Palette Co B ${suffix}`,
          slug: `palette-co-b-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
    ]);
    companyAId = coA.id;
    companyBId = coB.id;

    const [hrA, hrB, candA, candB] = await Promise.all([
      prisma.user.create({
        data: {
          email: emails.hrA,
          passwordHash: hash,
          fullName: 'Palette HR A',
          roleCode: 'HR',
          companyId: companyAId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.hrB,
          passwordHash: hash,
          fullName: 'Palette HR B',
          roleCode: 'HR',
          companyId: companyBId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.candA,
          passwordHash: hash,
          fullName: `AlphaUniqueCandidate ${suffix}`,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.candB,
          passwordHash: hash,
          fullName: `BetaSecretCandidate ${suffix}`,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);
    hrAId = hrA.id;
    hrBId = hrB.id;
    candAId = candA.id;
    candBId = candB.id;

    const [jobA, jobB] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrAId,
          slug: `palette-job-a-${suffix}`,
          title: `AlphaRole ${suffix}`,
          department: 'Platform',
          location: 'Bengaluru',
          workMode: 'REMOTE',
          employmentType: 'FULL_TIME',
          description: 'Alpha company role',
          requirements: 'TypeScript',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyBId,
          createdBy: hrBId,
          slug: `palette-job-b-${suffix}`,
          title: `BetaSecretRole ${suffix}`,
          department: 'Security',
          location: 'Pune',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          description: 'Beta company secret role',
          requirements: 'Go',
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
          storageKey: `cmd-res-a-${suffix}.pdf`,
          originalName: 'cmd-a.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: 'a'.repeat(64),
        },
      }),
      prisma.resume.create({
        data: {
          candidateId: candBId,
          storageKey: `cmd-res-b-${suffix}.pdf`,
          originalName: 'cmd-b.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: 'b'.repeat(64),
        },
      }),
    ]);

    const [appA, appB] = await Promise.all([
      prisma.application.create({
        data: { jobId: jobAId, candidateId: candAId, resumeId: resA.id, status: 'INTERVIEW' },
      }),
      prisma.application.create({
        data: { jobId: jobBId, candidateId: candBId, resumeId: resB.id, status: 'SCREENING' },
      }),
    ]);
    appAId = appA.id;
    appBId = appB.id;
  });

  afterAll(async () => {
    const companyIds = [companyAId, companyBId].filter(Boolean);
    const appIds = [appAId, appBId].filter(Boolean);
    const jobIds = [jobAId, jobBId].filter(Boolean);
    const candIds = [candAId, candBId].filter(Boolean);
    if (appIds.length > 0) await prisma.application.deleteMany({ where: { id: { in: appIds } } });
    if (jobIds.length > 0) await prisma.job.deleteMany({ where: { id: { in: jobIds } } });
    if (candIds.length > 0) await prisma.resume.deleteMany({ where: { candidateId: { in: candIds } } });
    if (companyIds.length > 0) await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
    if (candIds.length > 0) await prisma.user.deleteMany({ where: { id: { in: candIds } } });
    if (companyIds.length > 0) await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  });

  it('scopes /api/applications, /api/candidates, and /api/jobs queries strictly by company and blocks candidates', async () => {
    const hrA = await loginAs(emails.hrA);
    const candA = await loginAs(emails.candA);

    expect((await candA.get(`/api/applications?q=${suffix}`)).status).toBe(403);
    expect((await candA.get(`/api/candidates?q=${suffix}`)).status).toBe(403);
    expect((await candA.get(`/api/jobs?q=${suffix}`)).status).toBe(403);

    const [appsRes, candsRes, jobsRes] = await Promise.all([
      hrA.get(`/api/applications?q=${suffix}&includeClosed=true&pageSize=10`),
      hrA.get(`/api/candidates?q=${suffix}&pageSize=10`),
      hrA.get(`/api/jobs?q=${suffix}&pageSize=10`),
    ]);

    expect(appsRes.status).toBe(200);
    expect(appsRes.body.data.map((r: { id: string }) => r.id)).toEqual([appAId]);
    expect(JSON.stringify(appsRes.body)).not.toContain('BetaSecret');

    expect(candsRes.status).toBe(200);
    expect(candsRes.body.data.map((r: { id: string }) => r.id)).toEqual([candAId]);
    expect(JSON.stringify(candsRes.body)).not.toContain('BetaSecret');

    expect(jobsRes.status).toBe(200);
    expect(jobsRes.body.data.map((r: { id: string }) => r.id)).toEqual([jobAId]);
    expect(JSON.stringify(jobsRes.body)).not.toContain('BetaSecret');
  });
});

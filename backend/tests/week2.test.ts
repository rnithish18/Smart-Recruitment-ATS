process.env.NODE_ENV = 'test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

const app = createApp();

async function loginAs(email: string, password: string) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const loginRes = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrfRes.body.csrfToken)
    .send({ email, password });
  expect(loginRes.status).toBe(200);
  const csrf2 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  return { agent, csrfToken: csrf2 };
}

describe('Jobs, Uploads, Applications, and Pipeline (Week 2)', () => {
  const password = 'Week2Password!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  const hrAEmail = `w2-hra-${suffix}@example.com`;
  const hrBEmail = `w2-hrb-${suffix}@example.com`;
  const candEmail = `w2-cand-${suffix}@example.com`;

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
        data: { name: `W2 Co A ${suffix}`, slug: `w2-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `W2 Co B ${suffix}`, slug: `w2-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    await prisma.user.createMany({
      data: [
        { email: hrAEmail, passwordHash: hash, fullName: 'HR A', roleCode: 'HR', companyId: companyAId },
        { email: hrBEmail, passwordHash: hash, fullName: 'HR B', roleCode: 'HR', companyId: companyBId },
        { email: candEmail, passwordHash: hash, fullName: 'W2 Candidate', roleCode: 'CANDIDATE', companyId: null },
      ],
    });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.applicationStart.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.resume.deleteMany({ where: { candidate: { email: candEmail } } });
    await prisma.user.deleteMany({ where: { email: { in: [hrAEmail, hrBEmail, candEmail] } } });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('creates/publishes job, isolates across companies, rejects bad uploads, prevents duplicate/closed apply, and handles optimistic locking', async () => {
    const hrA = await loginAs(hrAEmail, password);
    const hrB = await loginAs(hrBEmail, password);
    const cand = await loginAs(candEmail, password);

    // 1. HR A creates and publishes a job
    const createJobRes = await hrA.agent
      .post('/api/jobs')
      .set('x-csrf-token', hrA.csrfToken)
      .send({
        title: 'Platform Backend Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Build and maintain backend APIs and PostgreSQL schemas.',
        requirements: 'TypeScript, Node.js, PostgreSQL experience.',
        openingsCount: 2,
      });
    expect(createJobRes.status).toBe(201);
    const jobId = createJobRes.body.job.id as string;

    // Cross-company HR B gets 404
    const crossCompanyJob = await hrB.agent.get(`/api/jobs/${jobId}`);
    expect(crossCompanyJob.status).toBe(404);

    // Publish job
    const pubRes = await hrA.agent
      .post(`/api/jobs/${jobId}/publish`)
      .set('x-csrf-token', hrA.csrfToken);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.job.status).toBe('PUBLISHED');

    // 2. Candidate updates profile
    const profRes = await cand.agent
      .put('/api/me/profile')
      .set('x-csrf-token', cand.csrfToken)
      .send({
        fullName: 'W2 Candidate',
        city: 'Bengaluru',
        headline: 'Backend Developer',
        yearsExperience: 3,
        skills: ['TypeScript', 'PostgreSQL'],
      });
    expect(profRes.status).toBe(200);

    // 3. Reject renamed executable upload with 415
    const badUpload = await cand.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand.csrfToken)
      .attach('file', Buffer.from('MZ\x90\x00not-a-pdf'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(badUpload.status).toBe(415);

    // 4. Accept valid PDF upload
    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF', 'utf8');
    const goodUpload = await cand.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand.csrfToken)
      .attach('file', pdfBuf, {
        filename: 'resume.pdf',
        contentType: 'application/pdf',
      });
    expect(goodUpload.status).toBe(201);
    const resumeId = goodUpload.body.resume.id as string;

    // 5. Submit application
    const applyRes = await cand.agent
      .post(`/api/me/jobs/${jobId}/applications`)
      .set('x-csrf-token', cand.csrfToken)
      .send({ resumeId, coverNote: 'Excited to contribute.' });
    expect(applyRes.status).toBe(201);
    const appId = applyRes.body.application.id as string;
    const version = applyRes.body.application.version as number;

    // Duplicate application rejected with 409
    const dupRes = await cand.agent
      .post(`/api/me/jobs/${jobId}/applications`)
      .set('x-csrf-token', cand.csrfToken)
      .send({ resumeId });
    expect(dupRes.status).toBe(409);

    // Resume in use cannot be deleted (409)
    const delRes = await cand.agent
      .delete(`/api/me/resumes/${resumeId}`)
      .set('x-csrf-token', cand.csrfToken);
    expect(delRes.status).toBe(409);

    // 6. Illegal skip APPLIED -> INTERVIEW rejected (409)
    const skipRes = await hrA.agent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ toStatus: 'INTERVIEW', version });
    expect(skipRes.status).toBe(409);

    // 7. Concurrent transitions: first succeeds, stale version fails with 409
    const t1 = await hrA.agent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ toStatus: 'SCREENING', version });
    expect(t1.status).toBe(200);
    expect(t1.body.application.status).toBe('SCREENING');

    const tStale = await hrA.agent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ toStatus: 'REJECTED', version, reason: 'Stale test' });
    expect(tStale.status).toBe(409);

    // Cross-company HR B cannot view application (404)
    const crossApp = await hrB.agent.get(`/api/applications/${appId}`);
    expect(crossApp.status).toBe(404);

    // 8. Candidate search finds applicant by skill
    const searchRes = await hrA.agent.get('/api/candidates?q=PostgreSQL');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.some((c: { email: string }) => c.email === candEmail)).toBe(true);
  });
});

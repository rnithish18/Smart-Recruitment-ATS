process.env.NODE_ENV = 'test';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

const app = createApp();

async function loginAs(email: string, password: string) {
  const agent = request.agent(app);
  const csrf1 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrf1)
    .send({ email, password });
  expect(res.status).toBe(200);
  const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  return { agent, csrf };
}

describe('Level 1 Easy Features API & Security', () => {
  const password = 'Level1Password!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  let jobAOpenId = '';
  let jobBOpenId = '';
  let jobAClosingSoonId = '';
  let jobAExpiredId = '';
  let cand1Id = '';
  let appCand1Id = '';
  let appBId = '';
  let interviewAId = '';
  let interviewBId = '';

  const emails = {
    hrA: `l1-hra-${suffix}@example.com`,
    hrB: `l1-hrb-${suffix}@example.com`,
    cand1: `l1-cand1-${suffix}@example.com`,
    cand2: `l1-cand2-${suffix}@example.com`,
  };

  let hrA: Awaited<ReturnType<typeof loginAs>>;
  let hrB: Awaited<ReturnType<typeof loginAs>>;
  let cand1: Awaited<ReturnType<typeof loginAs>>;
  let cand2: Awaited<ReturnType<typeof loginAs>>;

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
        data: { name: `L1 Co A ${suffix}`, slug: `l1-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `L1 Co B ${suffix}`, slug: `l1-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [uHrA, uHrB, uCand1] = await Promise.all([
      prisma.user.create({
        data: { email: emails.hrA, passwordHash: hash, fullName: 'HR Alpha', roleCode: 'HR', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'HR Beta', roleCode: 'HR', companyId: companyBId },
      }),
      prisma.user.create({
        data: {
          email: emails.cand1,
          passwordHash: hash,
          fullName: '=CMD("calc")',
          roleCode: 'CANDIDATE',
          candidateProfile: {
            create: { city: 'Bengaluru', headline: 'Backend Engineer', yearsExperience: 4, skills: ['Node.js', 'SQL'] },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: emails.cand2,
          passwordHash: hash,
          fullName: 'Company B Only Candidate',
          roleCode: 'CANDIDATE',
          candidateProfile: {
            create: { city: 'Pune', headline: 'QA Engineer', yearsExperience: 2, skills: ['Playwright'] },
          },
        },
      }),
    ]);
    cand1Id = uCand1.id;

    const soonDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const [jAOpen, jASoon, jAExp, jB] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: uHrA.id,
          slug: `l1-open-a-${suffix}`,
          title: 'L1 Backend Engineer',
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Build reliable backend APIs and services.',
          requirements: 'Node.js, TypeScript, SQL.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: uHrA.id,
          slug: `l1-soon-a-${suffix}`,
          title: 'L1 Closing Soon Role',
          department: 'Engineering',
          location: 'Hyderabad',
          workMode: 'REMOTE',
          employmentType: 'FULL_TIME',
          description: 'Build distributed services with closing deadline.',
          requirements: 'TypeScript, PostgreSQL.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
          closingAt: soonDate,
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: uHrA.id,
          slug: `l1-exp-a-${suffix}`,
          title: 'L1 Expired Deadline Role',
          department: 'Engineering',
          location: 'Mumbai',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          description: 'Role whose closing deadline has already passed.',
          requirements: 'Node.js experience required.',
          status: 'PUBLISHED',
          publishedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
          closingAt: pastDate,
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyBId,
          createdBy: uHrB.id,
          slug: `l1-b-${suffix}`,
          title: 'L1 Secret Company B Role',
          department: 'QA',
          location: 'Pune',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Company B QA automation role description.',
          requirements: 'Playwright experience required.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
    ]);

    jobAOpenId = jAOpen.id;
    jobAClosingSoonId = jASoon.id;
    jobAExpiredId = jAExp.id;
    jobBOpenId = jB.id;

    [hrA, hrB, cand1, cand2] = await Promise.all([
      loginAs(emails.hrA, password),
      loginAs(emails.hrB, password),
      loginAs(emails.cand1, password),
      loginAs(emails.cand2, password),
    ]);

    // Seed resumes & applications
    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF', 'utf8');
    const up1 = await cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand1.csrf)
      .attach('file', pdfBuf, { filename: 'primary-cv.pdf', contentType: 'application/pdf' });
    expect(up1.status).toBe(201);
    expect(up1.body.duplicateWarning).toBeNull();

    const up2 = await cand2.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand2.csrf)
      .attach('file', pdfBuf, { filename: 'b-cv.pdf', contentType: 'application/pdf' });
    expect(up2.status).toBe(201);

    const applyA = await cand1.agent
      .post(`/api/me/jobs/${jobAOpenId}/applications`)
      .set('x-csrf-token', cand1.csrf)
      .send({ resumeId: up1.body.resume.id });
    expect(applyA.status).toBe(201);
    appCand1Id = applyA.body.application.id;

    const applyB = await cand2.agent
      .post(`/api/me/jobs/${jobBOpenId}/applications`)
      .set('x-csrf-token', cand2.csrf)
      .send({ resumeId: up2.body.resume.id });
    expect(applyB.status).toBe(201);
    appBId = applyB.body.application.id;

    // Move appCand1 to INTERVIEW & schedule interviews on both companies
    const t1 = await hrA.agent
      .post(`/api/applications/${appCand1Id}/transitions`)
      .set('x-csrf-token', hrA.csrf)
      .send({ toStatus: 'SCREENING', version: 1 });
    expect(t1.status).toBe(200);
    const t2 = await hrA.agent
      .post(`/api/applications/${appCand1Id}/transitions`)
      .set('x-csrf-token', hrA.csrf)
      .send({ toStatus: 'INTERVIEW', version: 2 });
    expect(t2.status).toBe(200);

    const tB1 = await hrB.agent
      .post(`/api/applications/${appBId}/transitions`)
      .set('x-csrf-token', hrB.csrf)
      .send({ toStatus: 'SCREENING', version: 1 });
    expect(tB1.status).toBe(200);
    const tB2 = await hrB.agent
      .post(`/api/applications/${appBId}/transitions`)
      .set('x-csrf-token', hrB.csrf)
      .send({ toStatus: 'INTERVIEW', version: 2 });
    expect(tB2.status).toBe(200);

    const tomorrowStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const tomorrowEnd = new Date(tomorrowStart.getTime() + 45 * 60 * 1000);
    const ivA = await hrA.agent
      .post('/api/interviews')
      .set('x-csrf-token', hrA.csrf)
      .send({
        applicationId: appCand1Id,
        title: 'Technical Round 1',
        type: 'VIDEO',
        startsAt: tomorrowStart.toISOString(),
        endsAt: tomorrowEnd.toISOString(),
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/l1-a',
        participantIds: [uHrA.id],
      });
    expect(ivA.status).toBe(201);
    interviewAId = ivA.body.interview.id;

    const ivB = await hrB.agent
      .post('/api/interviews')
      .set('x-csrf-token', hrB.csrf)
      .send({
        applicationId: appBId,
        title: 'Company B Screen',
        type: 'PHONE',
        startsAt: tomorrowStart.toISOString(),
        endsAt: tomorrowEnd.toISOString(),
        timeZone: 'Asia/Kolkata',
        locationOrLink: '+91-9800000000',
        participantIds: [uHrB.id],
      });
    expect(ivB.status).toBe(201);
    interviewBId = ivB.body.interview.id;
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.interview.deleteMany({ where: { application: { job: { companyId: { in: [companyAId, companyBId] } } } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.applicationStart.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.savedJob.deleteMany({ where: { candidateId: { in: [cand1Id] } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.resume.deleteMany({ where: { candidate: { email: { in: [emails.cand1, emails.cand2] } } } });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('enforces 401/403/404 and generates .ics files for scheduled interviews', async () => {
    expect((await request(app).get(`/api/me/interviews/${interviewAId}/ics`)).status).toBe(401);
    expect((await hrA.agent.get(`/api/me/interviews/${interviewAId}/ics`)).status).toBe(403);
    expect((await cand2.agent.get(`/api/me/interviews/${interviewAId}/ics`)).status).toBe(404);
    expect((await cand1.agent.get('/api/me/interviews/not-a-uuid/ics')).status).toBe(404);

    const candIcs = await cand1.agent.get(`/api/me/interviews/${interviewAId}/ics`);
    expect(candIcs.status).toBe(200);
    expect(candIcs.headers['content-type']).toContain('text/calendar');
    expect(candIcs.headers['x-content-type-options']).toBe('nosniff');
    expect(candIcs.text).toContain('BEGIN:VCALENDAR');
    expect(candIcs.text).toContain('SUMMARY:Technical Round 1');
    expect(candIcs.text).toContain('LOCATION:https://meet.example.com/l1-a');

    expect((await cand1.agent.get(`/api/interviews/${interviewAId}/ics`)).status).toBe(403);
    expect((await hrB.agent.get(`/api/interviews/${interviewAId}/ics`)).status).toBe(404);
    const staffIcs = await hrA.agent.get(`/api/interviews/${interviewAId}/ics`);
    expect(staffIcs.status).toBe(200);
    expect(staffIcs.text).toContain('BEGIN:VEVENT');
  });

  it('exports company-scoped CSV for applications and candidates with formula neutralization and no scores', async () => {
    expect((await request(app).get('/api/applications/export.csv')).status).toBe(401);
    expect((await cand1.agent.get('/api/applications/export.csv')).status).toBe(403);
    expect((await cand1.agent.get('/api/candidates/export.csv')).status).toBe(403);

    const appsCsv = await hrA.agent.get('/api/applications/export.csv?includeClosed=true');
    expect(appsCsv.status).toBe(200);
    expect(appsCsv.headers['content-type']).toContain('text/csv');
    expect(appsCsv.text).toContain('Application ID,Candidate Name,Candidate Email');
    expect(appsCsv.text).toContain(`'=CMD(""calc"")`);
    expect(appsCsv.text).toContain('L1 Backend Engineer');
    expect(appsCsv.text).not.toContain('L1 Secret Company B Role');
    expect(appsCsv.text.toLowerCase()).not.toContain('match score');

    const candsCsv = await hrA.agent.get('/api/candidates/export.csv');
    expect(candsCsv.status).toBe(200);
    expect(candsCsv.text).toContain(`'=CMD(""calc"")`);
    expect(candsCsv.text).not.toContain('Company B Only Candidate');
  });

  it('warns on duplicate resume SHA-256 without blocking upload', async () => {
    const dupPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF', 'utf8');
    const dupUpload = await cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand1.csrf)
      .attach('file', dupPdf, { filename: 'primary-cv-copy.pdf', contentType: 'application/pdf' });
    expect(dupUpload.status).toBe(201);
    expect(dupUpload.body.resume.isDuplicateContent).toBe(true);
    expect(dupUpload.body.duplicateWarning?.existingOriginalName).toBe('primary-cv.pdf');
    expect(dupUpload.body.duplicateWarning?.message).toContain('Both versions are kept');

    const listRes = await cand1.agent.get('/api/me/resumes');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(2);
    expect(listRes.body.data.every((r: { isDuplicateContent: boolean }) => r.isDuplicateContent)).toBe(true);
  });

  it('blocks applying past job closing deadline and emits closing-soon bell notification for saved jobs', async () => {
    const resumes = await cand1.agent.get('/api/me/resumes');
    const resumeId = resumes.body.data[0].id as string;

    // Past closing date blocks submission cleanly
    const expiredApply = await cand1.agent
      .post(`/api/me/jobs/${jobAExpiredId}/applications`)
      .set('x-csrf-token', cand1.csrf)
      .send({ resumeId });
    expect(expiredApply.status).toBe(409);

    // Saved closing-soon job emits a bell notification item
    const saveRes = await cand1.agent
      .post(`/api/me/saved-jobs/${jobAClosingSoonId}`)
      .set('x-csrf-token', cand1.csrf);
    expect(saveRes.status).toBe(201);

    const overviewRes = await cand1.agent.get('/api/me/overview');
    expect(overviewRes.status).toBe(200);
    const notifTitles = (overviewRes.body.notifications as Array<{ title: string }>).map((n) => n.title);
    expect(notifTitles.some((t) => t.startsWith('Closing soon: L1 Closing Soon Role'))).toBe(true);
  });

  it('validates candidate withdrawal with 401/403/404, strict body, and cancels scheduled interviews', async () => {
    expect((await request(app).post(`/api/me/applications/${appCand1Id}/withdraw`).send({ version: 3 })).status).toBe(403); // No CSRF
    expect((await hrA.agent.post(`/api/me/applications/${appCand1Id}/withdraw`).set('x-csrf-token', hrA.csrf).send({ version: 3 })).status).toBe(403);
    expect((await cand2.agent.post(`/api/me/applications/${appCand1Id}/withdraw`).set('x-csrf-token', cand2.csrf).send({ version: 3 })).status).toBe(404);
    expect((await cand1.agent.post('/api/me/applications/not-a-uuid/withdraw').set('x-csrf-token', cand1.csrf).send({ version: 3 })).status).toBe(404);
    expect(
      (
        await cand1.agent
          .post(`/api/me/applications/${appCand1Id}/withdraw`)
          .set('x-csrf-token', cand1.csrf)
          .send({ version: 3, unexpectedKey: true })
      ).status,
    ).toBe(400);

    const withdrawRes = await cand1.agent
      .post(`/api/me/applications/${appCand1Id}/withdraw`)
      .set('x-csrf-token', cand1.csrf)
      .send({ version: 3, reason: 'Accepted another offer' });
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.application.status).toBe('WITHDRAWN');

    // Cancelled interview can no longer be downloaded as .ics
    const cancelledIcs = await cand1.agent.get(`/api/me/interviews/${interviewAId}/ics`);
    expect(cancelledIcs.status).toBe(409);

    // Company B interview remains untouched
    const bIcs = await cand2.agent.get(`/api/me/interviews/${interviewBId}/ics`);
    expect(bIcs.status).toBe(200);
  });
});

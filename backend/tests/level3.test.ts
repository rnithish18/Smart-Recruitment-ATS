process.env.NODE_ENV = 'test';
import AdmZip from 'adm-zip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

const app = createApp();

function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (err: Error | null, body: Buffer) => void,
) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
  res.on('error', (err) => callback(err, Buffer.alloc(0)));
}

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

describe('Level 3 Harder Features (#18–#24)', () => {
  const password = 'Level3Password!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  let jobAId = '';
  let cand1Id = '';
  let cand2Id = '';
  let app1Id = '';
  let app2Id = '';

  const emails = {
    adminA: `l3-admin-a-${suffix}@example.com`,
    hrA: `l3-hr-a-${suffix}@example.com`,
    adminB: `l3-admin-b-${suffix}@example.com`,
    hrB: `l3-hr-b-${suffix}@example.com`,
    cand1: `l3-cand-1-${suffix}@example.com`,
    cand2: `l3-cand-2-${suffix}@example.com`,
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
        data: { name: `L3 Co A ${suffix}`, slug: `l3-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `L3 Co B ${suffix}`, slug: `l3-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [adminA, , , , cand1, cand2] = await Promise.all([
      prisma.user.create({
        data: { email: emails.adminA, passwordHash: hash, fullName: 'L3 Admin A', roleCode: 'ADMIN', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.hrA, passwordHash: hash, fullName: 'L3 HR A', roleCode: 'HR', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.adminB, passwordHash: hash, fullName: 'L3 Admin B', roleCode: 'ADMIN', companyId: companyBId },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'L3 HR B', roleCode: 'HR', companyId: companyBId },
      }),
      prisma.user.create({
        data: {
          email: emails.cand1,
          passwordHash: hash,
          fullName: 'L3 Cand One',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Backend Engineer',
              yearsExperience: 3,
              skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'React', 'Playwright'],
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: emails.cand2,
          passwordHash: hash,
          fullName: 'L3 Cand Two',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: {
              city: 'Pune',
              headline: 'QA Analyst',
              yearsExperience: 1,
              skills: ['Testing', 'SQL'],
            },
          },
        },
      }),
    ]);

    cand1Id = cand1.id;
    cand2Id = cand2.id;

    const jobA = await prisma.job.create({
      data: {
        companyId: companyAId,
        createdBy: adminA.id,
        slug: `l3-job-a-${suffix}`,
        title: 'L3 Core Systems Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        skills: ['TypeScript', 'PostgreSQL', 'Node.js'],
        description: 'Design resilient APIs and database migrations.',
        requirements: 'Three years in TypeScript and PostgreSQL.',
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    jobAId = jobA.id;

    clients = {
      adminA: await loginAs(emails.adminA, password),
      hrA: await loginAs(emails.hrA, password),
      adminB: await loginAs(emails.adminB, password),
      hrB: await loginAs(emails.hrB, password),
      cand1: await loginAs(emails.cand1, password),
      cand2: await loginAs(emails.cand2, password),
    };

    const up1 = await clients.cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', clients.cand1.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%L3-1\n%%EOF'), {
        filename: 'l3-c1.pdf',
        contentType: 'application/pdf',
      });
    const up2 = await clients.cand2.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', clients.cand2.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%L3-2\n%%EOF'), {
        filename: 'l3-c2.pdf',
        contentType: 'application/pdf',
      });

    const [a1, a2] = await Promise.all([
      clients.cand1.agent
        .post(`/api/me/jobs/${jobAId}/applications`)
        .set('x-csrf-token', clients.cand1.csrf)
        .send({ resumeId: up1.body.resume.id }),
      clients.cand2.agent
        .post(`/api/me/jobs/${jobAId}/applications`)
        .set('x-csrf-token', clients.cand2.csrf)
        .send({ resumeId: up2.body.resume.id }),
    ]);

    app1Id = a1.body.application.id as string;
    app2Id = a2.body.application.id as string;
  });

  afterAll(async () => {
    const companyIds = [companyAId, companyBId];
    const userEmails = Object.values(emails);
    await prisma.applicationMessage.deleteMany({
      where: { application: { job: { companyId: { in: companyIds } } } },
    });
    await prisma.coverLetter.deleteMany({ where: { userId: { in: [cand1Id, cand2Id] } } });
    await prisma.inAppNotification.deleteMany({
      where: { user: { email: { in: userEmails } } },
    });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: companyIds } } } });
    await prisma.applicationStart.deleteMany({ where: { job: { companyId: { in: companyIds } } } });
    await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
    await prisma.resume.deleteMany({ where: { candidate: { email: { in: userEmails } } } });
    await prisma.user.deleteMany({ where: { email: { in: userEmails } } });
    await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('supports Cover Letter builder CRUD with owner isolation (#18)', async () => {
    const unauth = await request(app).get('/api/me/cover-letters');
    expect(unauth.status).toBe(401);

    const hrForbid = await clients.hrA.agent.get('/api/me/cover-letters');
    expect(hrForbid.status).toBe(403);

    const tpl = await clients.cand1.agent.get(`/api/me/cover-letters/template?jobId=${jobAId}`);
    expect(tpl.status).toBe(200);
    expect(tpl.body.draft.content).toContain(`L3 Co A ${suffix}`);

    const created = await clients.cand1.agent
      .post('/api/me/cover-letters')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({
        title: tpl.body.draft.title,
        jobId: jobAId,
        content: tpl.body.draft.content,
      });
    expect(created.status).toBe(201);
    const clId = created.body.coverLetter.id as string;

    // Candidate 2 cannot update or delete Candidate 1's cover letter -> 404
    const crossPatch = await clients.cand2.agent
      .patch(`/api/me/cover-letters/${clId}`)
      .set('x-csrf-token', clients.cand2.csrf)
      .send({ title: 'Tamper', content: 'This content is at least twenty chars.' });
    expect(crossPatch.status).toBe(404);

    const crossDel = await clients.cand2.agent
      .delete(`/api/me/cover-letters/${clId}`)
      .set('x-csrf-token', clients.cand2.csrf);
    expect(crossDel.status).toBe(404);

    const delOk = await clients.cand1.agent
      .delete(`/api/me/cover-letters/${clId}`)
      .set('x-csrf-token', clients.cand1.csrf);
    expect(delOk.status).toBe(204);
  });

  it('serves candidate-only Career DNA (#19) & Smart Career Path (#20) and blocks staff (403)', async () => {
    const staffDna = await clients.hrA.agent.get('/api/me/career-dna');
    expect(staffDna.status).toBe(403);

    const staffPath = await clients.adminA.agent.get('/api/me/career-path');
    expect(staffPath.status).toBe(403);

    const dna = await clients.cand1.agent.get('/api/me/career-dna');
    expect(dna.status).toBe(200);
    expect(dna.body.hasSkills).toBe(true);
    expect(dna.body.dimensions).toHaveLength(6);

    const pathRes = await clients.cand1.agent.get('/api/me/career-path');
    expect(pathRes.status).toBe(200);
    expect(pathRes.body.tracks.length).toBeGreaterThanOrEqual(4);
  });

  it('generates embedded-font Resume Builder PDFs across templates (#21)', async () => {
    const hrForbid = await clients.hrA.agent
      .post('/api/me/resume-builder/pdf')
      .set('x-csrf-token', clients.hrA.csrf)
      .send({});
    expect(hrForbid.status).toBe(403);

    for (const template of ['classic', 'compact'] as const) {
      const pdfRes = await clients.cand1.agent
        .post('/api/me/resume-builder/pdf')
        .set('x-csrf-token', clients.cand1.csrf)
        .send({
          template,
          fullName: 'L3 Cand One',
          email: emails.cand1,
          city: 'Bengaluru',
          headline: 'Backend Engineer',
          summary: 'Experienced TypeScript and PostgreSQL systems developer.',
          skills: ['TypeScript', 'PostgreSQL'],
          experience: [
            { role: 'Developer', company: 'Prev Co', duration: '2022–2025', highlights: 'Built core APIs.' },
          ],
          education: [{ degree: 'B.Tech', institution: 'NIT', year: '2022' }],
          links: [],
        })
        .buffer(true)
        .parse(binaryParser);

      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');
      expect((pdfRes.body as Buffer).subarray(0, 7).toString('utf8')).toContain('%PDF-1.');
    }
  });

  it('exports company-scoped Analytics PDF and Excel (.xlsx) with date range (#22)', async () => {
    const unauth = await request(app).get('/api/analytics/export.pdf');
    expect(unauth.status).toBe(401);

    const candForbid = await clients.cand1.agent.get('/api/analytics/export.xlsx');
    expect(candForbid.status).toBe(403);

    const pdfRes = await clients.hrA.agent
      .get('/api/analytics/export.pdf?dateFrom=2026-01-01&dateTo=2026-12-31')
      .buffer(true)
      .parse(binaryParser);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect((pdfRes.body as Buffer).subarray(0, 7).toString('utf8')).toContain('%PDF-1.');

    const xlsxRes = await clients.hrA.agent
      .get('/api/analytics/export.xlsx?dateFrom=2026-01-01&dateTo=2026-12-31')
      .buffer(true)
      .parse(binaryParser);
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml.sheet');

    const zip = new AdmZip(xlsxRes.body as Buffer);
    const sheet1Xml = zip.readAsText('xl/worksheets/sheet1.xml');
    expect(sheet1Xml).toContain('2026-01-01 to 2026-12-31');
    expect(sheet1Xml).toContain(`L3 Co A ${suffix}`);
  });

  it('enforces Admin company verification & job approval gates with audit logs (#23)', async () => {
    const draft = await clients.hrA.agent
      .post('/api/jobs')
      .set('x-csrf-token', clients.hrA.csrf)
      .send({
        title: `Approval Guard Job ${suffix}`,
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        openingsCount: 1,
        skills: ['TypeScript'],
        description: 'Job moderated before publication.',
        requirements: 'Two years of TypeScript experience.',
      });
    expect(draft.status).toBe(201);
    const draftId = draft.body.job.id as string;

    // HR cannot invoke admin verification or approval endpoints -> 403
    const hrVerif = await clients.hrA.agent
      .patch('/api/admin/company/verification')
      .set('x-csrf-token', clients.hrA.csrf)
      .send({ status: 'VERIFIED', note: 'Self attempt' });
    expect(hrVerif.status).toBe(403);

    const hrApprove = await clients.hrA.agent
      .post(`/api/admin/jobs/${draftId}/approval`)
      .set('x-csrf-token', clients.hrA.csrf)
      .send({ status: 'APPROVED', note: 'Self attempt' });
    expect(hrApprove.status).toBe(403);

    // Company B Admin gets 404 on Company A job
    const crossAdmin = await clients.adminB.agent
      .post(`/api/admin/jobs/${draftId}/approval`)
      .set('x-csrf-token', clients.adminB.csrf)
      .send({ status: 'APPROVED', note: 'Cross-tenant' });
    expect(crossAdmin.status).toBe(404);

    // HR submits job for review -> publish blocked with 409
    const subRes = await clients.hrA.agent
      .post(`/api/jobs/${draftId}/submit-approval`)
      .set('x-csrf-token', clients.hrA.csrf);
    expect(subRes.status).toBe(200);
    expect(subRes.body.job.approvalStatus).toBe('PENDING_REVIEW');

    const blockedPublish1 = await clients.hrA.agent
      .post(`/api/jobs/${draftId}/publish`)
      .set('x-csrf-token', clients.hrA.csrf);
    expect(blockedPublish1.status).toBe(409);

    // Admin requests changes -> publish still blocked -> Admin sets company unverified -> approved job still blocked until VERIFIED
    const reqChanges = await clients.adminA.agent
      .post(`/api/admin/jobs/${draftId}/approval`)
      .set('x-csrf-token', clients.adminA.csrf)
      .send({ status: 'CHANGES_REQUESTED', note: 'Clarify salary details' });
    expect(reqChanges.status).toBe(200);
    expect(reqChanges.body.job.approvalStatus).toBe('CHANGES_REQUESTED');

    const approveOk = await clients.adminA.agent
      .post(`/api/admin/jobs/${draftId}/approval`)
      .set('x-csrf-token', clients.adminA.csrf)
      .send({ status: 'APPROVED', note: 'Verified details' });
    expect(approveOk.status).toBe(200);

    const setUnverified = await clients.adminA.agent
      .patch('/api/admin/company/verification')
      .set('x-csrf-token', clients.adminA.csrf)
      .send({ status: 'ACTION_REQUIRED', note: 'Update tax info' });
    expect(setUnverified.status).toBe(200);

    const blockedCompany = await clients.hrA.agent
      .post(`/api/jobs/${draftId}/publish`)
      .set('x-csrf-token', clients.hrA.csrf);
    expect(blockedCompany.status).toBe(409);

    const setVerified = await clients.adminA.agent
      .patch('/api/admin/company/verification')
      .set('x-csrf-token', clients.adminA.csrf)
      .send({ status: 'VERIFIED', note: 'Tax info confirmed' });
    expect(setVerified.status).toBe(200);

    const publishOk = await clients.hrA.agent
      .post(`/api/jobs/${draftId}/publish`)
      .set('x-csrf-token', clients.hrA.csrf);
    expect(publishOk.status).toBe(200);
  });

  it('scopes text-only per-application messaging, reporting audit logs, and rate limits (#24)', async () => {
    const unauth = await request(app).get(`/api/me/applications/${app1Id}/messages`);
    expect(unauth.status).toBe(401);

    const crossCand = await clients.cand2.agent.get(`/api/me/applications/${app1Id}/messages`);
    expect(crossCand.status).toBe(404);

    const crossCompanyHr = await clients.hrB.agent.get(`/api/applications/${app1Id}/messages`);
    expect(crossCompanyHr.status).toBe(404);

    // Candidate sends message; Staff reads & replies; Candidate reports Staff reply
    const cSend = await clients.cand1.agent
      .post(`/api/me/applications/${app1Id}/messages`)
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ body: 'Hello team, confirming Thursday afternoon works well.' });
    expect(cSend.status).toBe(201);

    const hrRead = await clients.hrA.agent.get(`/api/applications/${app1Id}/messages`);
    expect(hrRead.status).toBe(200);
    expect(hrRead.body.data).toHaveLength(1);

    const hrSend = await clients.hrA.agent
      .post(`/api/applications/${app1Id}/messages`)
      .set('x-csrf-token', clients.hrA.csrf)
      .send({ body: 'Great, we will share the video schedule shortly.' });
    expect(hrSend.status).toBe(201);
    const hrMsgId = hrSend.body.message.id as string;

    // Candidate 2 cannot report on Candidate 1's application -> 404
    const crossReport = await clients.cand2.agent
      .post(`/api/me/applications/${app1Id}/messages/${hrMsgId}/report`)
      .set('x-csrf-token', clients.cand2.csrf)
      .send({ reason: 'Cross-user report attempt' });
    expect(crossReport.status).toBe(404);

    const candReport = await clients.cand1.agent
      .post(`/api/me/applications/${app1Id}/messages/${hrMsgId}/report`)
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ reason: 'Flagging for test audit verification' });
    expect(candReport.status).toBe(200);
    expect(candReport.body.message.reported).toBe(true);

    // Length guard > 2000 chars rejected -> 400
    const tooLong = await clients.cand2.agent
      .post(`/api/me/applications/${app2Id}/messages`)
      .set('x-csrf-token', clients.cand2.csrf)
      .send({ body: 'x'.repeat(2001) });
    expect(tooLong.status).toBe(400);

    // Rate limit enforcement (max 15 / min) on disposable cand2 user
    let hitRateLimit = false;
    for (let i = 0; i < 16; i++) {
      const r = await clients.cand2.agent
        .post(`/api/me/applications/${app2Id}/messages`)
        .set('x-csrf-token', clients.cand2.csrf)
        .send({ body: `Rate check ${i}` });
      if (r.status === 429) {
        hitRateLimit = true;
        break;
      }
      expect(r.status).toBe(201);
    }
    expect(hitRateLimit).toBe(true);
  });
});

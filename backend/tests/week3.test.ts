process.env.NODE_ENV = 'test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';
import {
  getRetryDecision,
  processPendingNotifications,
} from '../src/services/notificationWorker.js';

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

describe('Interviews, Outbox, Offers, Onboarding, and Admin (Week 3)', () => {
  const password = 'Week3Password!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  let adminAId = '';
  let hrAId = '';
  let candId = '';

  const adminAEmail = `w3-admin-a-${suffix}@example.com`;
  const hrAEmail = `w3-hr-a-${suffix}@example.com`;
  const adminBEmail = `w3-admin-b-${suffix}@example.com`;
  const candEmail = `w3-cand-${suffix}@example.com`;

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
        data: { name: `W3 Co A ${suffix}`, slug: `w3-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `W3 Co B ${suffix}`, slug: `w3-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const adminA = await prisma.user.create({
      data: { email: adminAEmail, passwordHash: hash, fullName: 'Admin A', roleCode: 'ADMIN', companyId: companyAId },
    });
    adminAId = adminA.id;

    const hrA = await prisma.user.create({
      data: { email: hrAEmail, passwordHash: hash, fullName: 'HR A', roleCode: 'HR', companyId: companyAId },
    });
    hrAId = hrA.id;

    await prisma.user.create({
      data: { email: adminBEmail, passwordHash: hash, fullName: 'Admin B', roleCode: 'ADMIN', companyId: companyBId },
    });

    const cand = await prisma.user.create({
      data: {
        email: candEmail,
        passwordHash: hash,
        fullName: 'W3 Candidate',
        roleCode: 'CANDIDATE',
        companyId: null,
        candidateProfile: {
          create: { city: 'Bengaluru', headline: 'Engineer', yearsExperience: 4, skills: ['TypeScript'] },
        },
      },
    });
    candId = cand.id;
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.onboardingTask.deleteMany({ where: { application: { job: { companyId: { in: [companyAId, companyBId] } } } } });
    await prisma.offer.deleteMany({ where: { application: { job: { companyId: { in: [companyAId, companyBId] } } } } });
    await prisma.offerTemplate.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.interviewFeedback.deleteMany({ where: { interview: { application: { job: { companyId: { in: [companyAId, companyBId] } } } } } });
    await prisma.interviewParticipant.deleteMany({ where: { interview: { application: { job: { companyId: { in: [companyAId, companyBId] } } } } } });
    await prisma.interview.deleteMany({ where: { application: { job: { companyId: { in: [companyAId, companyBId] } } } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.applicationStart.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.resume.deleteMany({ where: { candidateId: candId } });
    await prisma.user.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.user.deleteMany({ where: { id: candId } });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('computes outbox retry delays of 1m, 5m, 15m and FAILED on 4th failure', () => {
    const base = new Date('2026-12-02T10:00:00Z');
    const r1 = getRetryDecision(1, base);
    expect(r1.failedPermanently).toBe(false);
    expect(r1.nextAttemptAt.getTime() - base.getTime()).toBe(1 * 60_000);

    const r2 = getRetryDecision(2, base);
    expect(r2.failedPermanently).toBe(false);
    expect(r2.nextAttemptAt.getTime() - base.getTime()).toBe(5 * 60_000);

    const r3 = getRetryDecision(3, base);
    expect(r3.failedPermanently).toBe(false);
    expect(r3.nextAttemptAt.getTime() - base.getTime()).toBe(15 * 60_000);

    const r4 = getRetryDecision(4, base);
    expect(r4.failedPermanently).toBe(true);
  });

  it('runs interview validation, feedback, offer PDF, onboarding, email retry, and admin guards end-to-end', async () => {
    const adminA = await loginAs(adminAEmail, password);
    const hrA = await loginAs(hrAEmail, password);
    const adminB = await loginAs(adminBEmail, password);
    const cand = await loginAs(candEmail, password);

    // 1. Admin creates staff user, gets temporary password, cannot deactivate self
    const createStaff = await adminA.agent
      .post('/api/admin/users')
      .set('x-csrf-token', adminA.csrfToken)
      .send({ fullName: 'New Recruiter', email: `w3-new-${suffix}@example.com`, roleCode: 'HR' });
    expect(createStaff.status).toBe(201);
    expect(createStaff.body.temporaryPassword).toBeTruthy();

    const selfDeactivate = await adminA.agent
      .patch(`/api/admin/users/${adminAId}`)
      .set('x-csrf-token', adminA.csrfToken)
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(409);

    // 2. Create & publish job, upload resume, apply, move to INTERVIEW
    const jobRes = await hrA.agent
      .post('/api/jobs')
      .set('x-csrf-token', hrA.csrfToken)
      .send({
        title: 'Staff Systems Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Architect reliable distributed recruitment services.',
        requirements: 'TypeScript, PostgreSQL, systems design.',
        openingsCount: 1,
      });
    const jobId = jobRes.body.job.id as string;
    await hrA.agent.post(`/api/jobs/${jobId}/publish`).set('x-csrf-token', hrA.csrfToken);

    const upRes = await cand.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand.csrfToken)
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF'), {
        filename: 'w3.pdf',
        contentType: 'application/pdf',
      });
    const resumeId = upRes.body.resume.id as string;

    const appRes = await cand.agent
      .post(`/api/me/jobs/${jobId}/applications`)
      .set('x-csrf-token', cand.csrfToken)
      .send({ resumeId });
    const appId = appRes.body.application.id as string;

    const t1 = await hrA.agent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ toStatus: 'SCREENING', version: 1 });
    expect(t1.status).toBe(200);
    const t2 = await hrA.agent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ toStatus: 'INTERVIEW', version: 2 });
    expect(t2.status).toBe(200);

    // 3. Cannot move INTERVIEW -> SELECTED without completed interview + feedback
    const earlySelect = await hrA.agent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ toStatus: 'SELECTED', version: 3 });
    expect(earlySelect.status).toBe(409);

    // Schedule interview with future start
    const futureStart = new Date(Date.now() + 3600_000);
    const futureEnd = new Date(futureStart.getTime() + 45 * 60_000);
    const ivRes = await hrA.agent
      .post('/api/interviews')
      .set('x-csrf-token', hrA.csrfToken)
      .send({
        applicationId: appId,
        title: 'Architecture Panel',
        type: 'VIDEO',
        startsAt: futureStart.toISOString(),
        endsAt: futureEnd.toISOString(),
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/panel',
        participantIds: [hrAId],
      });
    expect(ivRes.status).toBe(201);
    const ivId = ivRes.body.interview.id as string;

    // Overlap rejected (409)
    const overlapRes = await hrA.agent
      .post('/api/interviews')
      .set('x-csrf-token', hrA.csrfToken)
      .send({
        applicationId: appId,
        title: 'Overlapping Call',
        type: 'PHONE',
        startsAt: futureStart.toISOString(),
        endsAt: futureEnd.toISOString(),
        timeZone: 'Asia/Kolkata',
        locationOrLink: '+91-9999999999',
        participantIds: [hrAId],
      });
    expect(overlapRes.status).toBe(409);

    // Cannot complete before start time
    const earlyComplete = await hrA.agent
      .post(`/api/interviews/${ivId}/complete`)
      .set('x-csrf-token', hrA.csrfToken);
    expect(earlyComplete.status).toBe(409);

    // Move interview start time slightly in past to simulate elapsed interview, then complete + feedback
    await prisma.interview.update({
      where: { id: ivId },
      data: {
        startsAt: new Date(Date.now() - 3600_000),
        endsAt: new Date(Date.now() - 1800_000),
      },
    });
    const compRes = await hrA.agent
      .post(`/api/interviews/${ivId}/complete`)
      .set('x-csrf-token', hrA.csrfToken);
    expect(compRes.status).toBe(200);

    // Unassigned admin A cannot submit feedback (403)
    const unauthFb = await adminA.agent
      .post(`/api/interviews/${ivId}/feedback`)
      .set('x-csrf-token', adminA.csrfToken)
      .send({ rating: 5, recommendation: 'STRONG_YES', notes: 'Great work' });
    expect(unauthFb.status).toBe(403);

    // Assigned HR A submits feedback
    const fbRes = await hrA.agent
      .post(`/api/interviews/${ivId}/feedback`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ rating: 5, recommendation: 'STRONG_YES', notes: 'Strong architectural depth.' });
    expect(fbRes.status).toBe(201);

    // Candidate views interviews without seeing feedback
    const candIv = await cand.agent.get('/api/me/interviews');
    expect(candIv.status).toBe(200);
    expect(candIv.body.data[0].feedback).toBeUndefined();

    // Now INTERVIEW -> SELECTED succeeds
    const selRes = await hrA.agent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({ toStatus: 'SELECTED', version: 3 });
    expect(selRes.status).toBe(200);

    // 4. Offer template drafting & Admin approval
    const tplRes = await hrA.agent
      .post('/api/offer-templates')
      .set('x-csrf-token', hrA.csrfToken)
      .send({
        name: 'Senior Offer Template',
        body: 'Dear {{candidate_name}}, offer for {{job_title}} at {{company_name}} for {{salary}} starting {{start_date}} ({{offer_date}}).',
      });
    expect(tplRes.status).toBe(201);
    const tplId = tplRes.body.template.id as string;

    // HR cannot approve (403)
    const hrApprove = await hrA.agent
      .post(`/api/offer-templates/${tplId}/approve`)
      .set('x-csrf-token', hrA.csrfToken);
    expect(hrApprove.status).toBe(403);

    // Admin approves (200)
    const adminApprove = await adminA.agent
      .post(`/api/offer-templates/${tplId}/approve`)
      .set('x-csrf-token', adminA.csrfToken);
    expect(adminApprove.status).toBe(200);

    // 5. Create & issue offer -> PDF generated -> candidate accepts -> HIRED + onboarding
    const offerRes = await hrA.agent
      .post(`/api/applications/${appId}/offers`)
      .set('x-csrf-token', hrA.csrfToken)
      .send({
        templateId: tplId,
        salary: 2200000,
        currency: 'INR',
        startDate: '2027-01-15',
      });
    expect(offerRes.status).toBe(201);
    const offerId = offerRes.body.offer.id as string;

    // Cross-company Admin B gets 404
    expect((await adminB.agent.get(`/api/offers/${offerId}`)).status).toBe(404);

    const issueRes = await hrA.agent
      .post(`/api/offers/${offerId}/issue`)
      .set('x-csrf-token', hrA.csrfToken);
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.offer.status).toBe('ISSUED');

    // Download PDF as candidate
    const pdfRes = await cand.agent.get(`/api/me/offers/${offerId}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-disposition']).toContain('attachment');
    expect(pdfRes.headers['x-content-type-options']).toBe('nosniff');

    // Candidate accepts offer -> HIRED + onboarding tasks
    const acceptRes = await cand.agent
      .post(`/api/me/offers/${offerId}/accept`)
      .set('x-csrf-token', cand.csrfToken)
      .send({ typedName: 'Week3 Candidate', acknowledged: true });
    expect(acceptRes.status).toBe(200);

    const myOnboarding = await cand.agent.get('/api/me/onboarding');
    expect(myOnboarding.status).toBe(200);
    expect(myOnboarding.body.data.length).toBe(2);
    const candTaskId = myOnboarding.body.data[0].id as string;

    const completeTask = await cand.agent
      .post(`/api/me/onboarding/${candTaskId}/complete`)
      .set('x-csrf-token', cand.csrfToken);
    expect(completeTask.status).toBe(200);
    expect(completeTask.body.task.status).toBe('DONE');

    // Outbox worker processes queued notifications to SIMULATED
    const processed = await processPendingNotifications(20);
    expect(processed).toBeGreaterThan(0);

    // Admin retries a FAILED notification
    const failedNotif = await prisma.notification.create({
      data: {
        companyId: companyAId,
        eventType: 'OFFER_ISSUED',
        toEmail: candEmail,
        subject: 'Retry test',
        body: 'Test',
        status: 'FAILED',
        attempts: 3,
        lastError: 'Simulated failure',
        idempotencyKey: `retry-test-${suffix}`,
      },
    });
    const retryRes = await adminA.agent
      .post(`/api/admin/notifications/${failedNotif.id}/retry`)
      .set('x-csrf-token', adminA.csrfToken);
    expect(retryRes.status).toBe(200);
  });
});

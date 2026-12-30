import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { deliverInAppNotification } from '../src/services/inAppNotificationService.js';

const app = createApp();
const suffix = `iaprefs-${Date.now()}`;
const password = 'TestPassword!123';

async function loginAs(email: string) {
  const agent = request.agent(app);
  const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent.post('/api/auth/login').set('x-csrf-token', csrf).send({ email, password });
  expect(res.status).toBe(200);
  return agent;
}

describe('In-App Notification Preferences API & Gating', () => {
  let companyId = '';
  let hrId = '';
  let candId = '';
  let jobId = '';
  let appId = '';
  const hrEmail = `iaprefs-hr-${suffix}@example.com`;
  const candEmail = `iaprefs-cand-${suffix}@example.com`;

  beforeAll(async () => {
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const company = await prisma.company.create({
      data: {
        name: `InApp Prefs Co ${suffix}`,
        slug: `inapp-prefs-co-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    companyId = company.id;

    const [hr, cand] = await Promise.all([
      prisma.user.create({
        data: {
          email: hrEmail,
          passwordHash: hash,
          fullName: 'Prefs HR',
          roleCode: 'HR',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hash,
          fullName: 'Prefs Candidate',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: { create: {} },
        },
      }),
    ]);
    hrId = hr.id;
    candId = cand.id;

    const resume = await prisma.resume.create({
      data: {
        candidateId: candId,
        storageKey: `iaprefs-${suffix}.pdf`,
        originalName: `iaprefs-${suffix}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: 512,
        sha256: suffix.padEnd(64, 'a').slice(0, 64),
      },
    });

    const job = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `iaprefs-job-${suffix}`,
        title: `Platform Engineer ${suffix}`,
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Build reliable API services.',
        requirements: 'TypeScript and PostgreSQL.',
        status: 'PUBLISHED',
        approvalStatus: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    jobId = job.id;

    const application = await prisma.application.create({
      data: {
        jobId,
        candidateId: candId,
        resumeId: resume.id,
        status: 'APPLIED',
        version: 1,
        history: {
          create: [{ toStatus: 'APPLIED', actor: { connect: { id: candId } } }],
        },
      },
    });
    appId = application.id;
  });

  afterAll(async () => {
    if (appId) {
      await prisma.applicationMessage.deleteMany({ where: { applicationId: appId } });
      await prisma.application.deleteMany({ where: { id: appId } });
    }
    if (jobId) {
      await prisma.job.deleteMany({ where: { companyId } });
    }
    if (candId || hrId) {
      const userIds = [candId, hrId].filter(Boolean);
      await prisma.inAppNotification.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.userNotificationPreference.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.jobAlert.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.resume.deleteMany({ where: { candidateId: candId } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (companyId) {
      await prisma.activityLog.deleteMany({ where: { companyId } });
      await prisma.company.deleteMany({ where: { id: companyId } });
    }
    await prisma.$disconnect();
  });

  it('requires auth, rejects turning off SECURITY_ACCOUNT, and keeps it forced true', async () => {
    const unauth = await request(app).get('/api/me/in-app-notification-preferences');
    expect(unauth.status).toBe(401);

    const hrAgent = await loginAs(hrEmail);
    const hrGet = await hrAgent.get('/api/me/in-app-notification-preferences');
    expect(hrGet.status).toBe(200);
    expect(hrGet.body.data).toHaveLength(5);
    const secRow = hrGet.body.data.find(
      (r: { category: string }) => r.category === 'SECURITY_ACCOUNT',
    );
    expect(secRow).toMatchObject({ category: 'SECURITY_ACCOUNT', enabled: true, locked: true });

    const csrf = (await hrAgent.get('/api/auth/csrf')).body.csrfToken as string;
    const rejectSecurityOff = await hrAgent
      .put('/api/me/in-app-notification-preferences')
      .set('x-csrf-token', csrf)
      .send({
        preferences: [{ category: 'SECURITY_ACCOUNT', enabled: false }],
      });
    expect(rejectSecurityOff.status).toBe(400);
    expect(JSON.stringify(rejectSecurityOff.body)).toContain(
      'Security and account notices cannot be turned off',
    );

    // Even if a database row existed with enabled=false, reading and delivery force it enabled
    await prisma.userNotificationPreference.upsert({
      where: { userId_eventType: { userId: hrId, eventType: 'IN_APP_SECURITY_ACCOUNT' } },
      update: { enabled: false },
      create: { userId: hrId, eventType: 'IN_APP_SECURITY_ACCOUNT', enabled: false },
    });
    const afterForce = await hrAgent.get('/api/me/in-app-notification-preferences');
    const secAfter = afterForce.body.data.find(
      (r: { category: string }) => r.category === 'SECURITY_ACCOUNT',
    );
    expect(secAfter).toMatchObject({ enabled: true, locked: true });
  });

  it('suppresses opted-out message, status, alert, and interview notices while always delivering security notices', async () => {
    const candAgent = await loginAs(candEmail);
    const hrAgent = await loginAs(hrEmail);

    const candCsrf = (await candAgent.get('/api/auth/csrf')).body.csrfToken as string;
    const hrCsrf = (await hrAgent.get('/api/auth/csrf')).body.csrfToken as string;

    // Candidate saves an alert while ALERTS is enabled, then disables all optional categories
    const createAlert = await candAgent
      .post('/api/me/job-alerts')
      .set('x-csrf-token', candCsrf)
      .send({ label: 'Prefs Alert', q: `PrefsMatch-${suffix}` });
    expect(createAlert.status).toBe(201);

    const disableAllOptional = await candAgent
      .put('/api/me/in-app-notification-preferences')
      .set('x-csrf-token', candCsrf)
      .send({
        preferences: [
          { category: 'INTERVIEWS', enabled: false },
          { category: 'MESSAGES', enabled: false },
          { category: 'STATUS_CHANGES', enabled: false },
          { category: 'ALERTS', enabled: false },
          { category: 'SECURITY_ACCOUNT', enabled: true },
        ],
      });
    expect(disableAllOptional.status).toBe(200);

    // 1. MESSAGES suppressed when HR sends application message
    const sendMsgOff = await hrAgent
      .post(`/api/applications/${appId}/messages`)
      .set('x-csrf-token', hrCsrf)
      .send({ body: 'First ping while messages muted.' });
    expect(sendMsgOff.status).toBe(201);

    // 2. STATUS_CHANGES suppressed on pipeline transition
    const stageOff = await hrAgent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrCsrf)
      .send({ toStatus: 'SCREENING', reason: 'Screen note', version: 1 });
    expect(stageOff.status).toBe(200);

    // 3. ALERTS suppressed on matching job publish
    const job2 = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `iaprefs-alert-off-${suffix}`,
        title: `PrefsMatch-${suffix} Backend`,
        department: 'Engineering',
        location: 'Remote',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        description: 'Build reliable API services.',
        requirements: 'TypeScript',
        status: 'DRAFT',
        approvalStatus: 'APPROVED',
      },
    });
    const pubOff = await hrAgent.post(`/api/jobs/${job2.id}/publish`).set('x-csrf-token', hrCsrf);
    expect(pubOff.status).toBe(200);

    // Move to INTERVIEW before proposing interview slots (still muted via STATUS_CHANGES)
    const stageInterview = await hrAgent
      .post(`/api/applications/${appId}/transitions`)
      .set('x-csrf-token', hrCsrf)
      .send({ toStatus: 'INTERVIEW', reason: 'Ready for interview', version: 2 });
    expect(stageInterview.status).toBe(200);

    // 4. INTERVIEWS suppressed on slot batch proposal
    const start1 = new Date(Date.now() + 48 * 3600_000).toISOString();
    const end1 = new Date(Date.now() + 49 * 3600_000).toISOString();
    const start2 = new Date(Date.now() + 72 * 3600_000).toISOString();
    const end2 = new Date(Date.now() + 73 * 3600_000).toISOString();
    const slotOff = await hrAgent
      .post('/api/interview-slots')
      .set('x-csrf-token', hrCsrf)
      .send({
        applicationId: appId,
        title: 'Technical Screen',
        type: 'VIDEO',
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/room-c1',
        participantIds: [hrId],
        expiresAt: start2,
        slots: [
          { startsAt: start1, endsAt: end1 },
          { startsAt: start2, endsAt: end2 },
        ],
      });
    expect(slotOff.status).toBe(201);

    const listWhileOff = await candAgent.get('/api/notifications');
    expect(listWhileOff.status).toBe(200);
    expect(listWhileOff.body.data).toHaveLength(0);

    // 5. Mandatory SECURITY_ACCOUNT still delivers cleanly
    const secDelivered = await deliverInAppNotification(prisma, 'SECURITY_ACCOUNT', {
      userId: candId,
      kind: 'SYSTEM',
      title: 'Account verification security notice',
      detail: 'Your account sign-in settings were verified.',
      href: '/notifications',
    });
    expect(secDelivered).toBe(true);

    const afterSecurity = await candAgent.get('/api/notifications');
    expect(afterSecurity.body.data).toHaveLength(1);
    expect(afterSecurity.body.data[0].title).toBe('Account verification security notice');

    // Re-enable MESSAGES -> next HR message delivers in-app notification
    const reEnableMsg = await candAgent
      .put('/api/me/in-app-notification-preferences')
      .set('x-csrf-token', candCsrf)
      .send({ preferences: [{ category: 'MESSAGES', enabled: true }] });
    expect(reEnableMsg.status).toBe(200);

    const sendMsgOn = await hrAgent
      .post(`/api/applications/${appId}/messages`)
      .set('x-csrf-token', hrCsrf)
      .send({ body: 'Second ping while messages enabled.' });
    expect(sendMsgOn.status).toBe(201);

    const afterMsgOn = await candAgent.get('/api/notifications');
    expect(afterMsgOn.body.data).toHaveLength(2);
    expect(
      afterMsgOn.body.data.some((n: { detail: string }) =>
        n.detail.includes('Second ping while messages enabled'),
      ),
    ).toBe(true);
  });
});

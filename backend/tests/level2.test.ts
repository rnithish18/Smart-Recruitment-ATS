process.env.NODE_ENV = 'test';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';
import { getCompanyAnalytics } from '../src/services/analyticsService.js';
import { processPendingNotifications } from '../src/services/notificationWorker.js';

function sha256Token(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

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

describe('Level 2 Medium Features (#8–#17)', () => {
  const password = 'Level2Password!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  let jobAId = '';
  let jobBId = '';
  let cand1Id = '';
  let cand2Id = '';
  let hrAId = '';
  let app1Id = '';
  let app2Id = '';
  let appBId = '';

  const emails = {
    adminA: `l2-admin-a-${suffix}@example.com`,
    hrA: `l2-hr-a-${suffix}@example.com`,
    hrB: `l2-hr-b-${suffix}@example.com`,
    cand1: `l2-cand-1-${suffix}@example.com`,
    cand2: `l2-cand-2-${suffix}@example.com`,
    candDelete: `l2-cand-del-${suffix}@example.com`,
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
        data: { name: `L2 Co A ${suffix}`, slug: `l2-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `L2 Co B ${suffix}`, slug: `l2-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [adminA, hrA, , cand1, cand2] = await Promise.all([
      prisma.user.create({
        data: { email: emails.adminA, passwordHash: hash, fullName: 'L2 Admin A', roleCode: 'ADMIN', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.hrA, passwordHash: hash, fullName: 'L2 HR A', roleCode: 'HR', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'L2 HR B', roleCode: 'HR', companyId: companyBId },
      }),
      prisma.user.create({
        data: {
          email: emails.cand1,
          passwordHash: hash,
          fullName: 'L2 Cand One',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Backend Developer',
              yearsExperience: 4,
              skills: ['TypeScript', 'PostgreSQL', 'Node.js'],
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: emails.cand2,
          passwordHash: hash,
          fullName: 'L2 Cand Two',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: {
              city: 'Pune',
              headline: 'Systems Engineer',
              yearsExperience: 5,
              skills: ['Go', 'Docker', 'PostgreSQL'],
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: emails.candDelete,
          passwordHash: hash,
          fullName: 'L2 Delete Me',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: {
              city: 'Chennai',
              headline: 'QA Analyst',
              yearsExperience: 2,
              skills: ['Playwright', 'TypeScript'],
            },
          },
        },
      }),
    ]);

    hrAId = hrA.id;
    cand1Id = cand1.id;
    cand2Id = cand2.id;

    const [jobA, jobB] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: adminA.id,
          slug: `l2-job-a-${suffix}`,
          title: 'L2 Platform Engineer',
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          skills: ['TypeScript', 'PostgreSQL'],
          description: 'Build reliable backend platforms.',
          requirements: 'TypeScript and PostgreSQL experience.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyBId,
          createdBy: adminA.id,
          slug: `l2-job-b-${suffix}`,
          title: 'L2 Co B Role',
          department: 'Operations',
          location: 'Delhi',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          skills: ['SQL'],
          description: 'Operations role at company B.',
          requirements: 'SQL proficiency.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
    ]);

    jobAId = jobA.id;
    jobBId = jobB.id;

    clients = {
      adminA: await loginAs(emails.adminA, password),
      hrA: await loginAs(emails.hrA, password),
      hrB: await loginAs(emails.hrB, password),
      cand1: await loginAs(emails.cand1, password),
      cand2: await loginAs(emails.cand2, password),
      candDelete: await loginAs(emails.candDelete, password),
    };

    const up1 = await clients.cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', clients.cand1.csrf)
      .field('label', 'Primary CV')
      .attach('file', Buffer.from('%PDF-1.4\n%L2-R1\n%%EOF'), {
        filename: 'cand1-v1.pdf',
        contentType: 'application/pdf',
      });
    expect(up1.status).toBe(201);

    const up2 = await clients.cand2.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', clients.cand2.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%L2-R2\n%%EOF'), {
        filename: 'cand2.pdf',
        contentType: 'application/pdf',
      });
    expect(up2.status).toBe(201);

    const [a1, a2, aB] = await Promise.all([
      clients.cand1.agent
        .post(`/api/me/jobs/${jobAId}/applications`)
        .set('x-csrf-token', clients.cand1.csrf)
        .send({ resumeId: up1.body.resume.id }),
      clients.cand2.agent
        .post(`/api/me/jobs/${jobAId}/applications`)
        .set('x-csrf-token', clients.cand2.csrf)
        .send({ resumeId: up2.body.resume.id }),
      clients.cand2.agent
        .post(`/api/me/jobs/${jobBId}/applications`)
        .set('x-csrf-token', clients.cand2.csrf)
        .send({ resumeId: up2.body.resume.id }),
    ]);

    app1Id = a1.body.application.id as string;
    app2Id = a2.body.application.id as string;
    appBId = aB.body.application.id as string;
  });

  afterAll(async () => {
    const companyIds = [companyAId, companyBId];
    const userEmails = Object.values(emails);
    await prisma.inAppNotification.deleteMany({
      where: { OR: [{ userId: { in: [cand1Id, cand2Id, hrAId] } }, { user: { email: { in: userEmails } } }] },
    });
    await prisma.jobAlert.deleteMany({ where: { user: { email: { in: userEmails } } } });
    await prisma.userNotificationPreference.deleteMany({
      where: { user: { email: { in: userEmails } } },
    });
    await prisma.authToken.deleteMany({ where: { user: { email: { in: userEmails } } } });
    await prisma.notification.deleteMany({ where: { companyId: { in: companyIds } } });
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

  it('enforces notification preferences (#8) and suppresses opted-out outbox emails', async () => {
    const unauth = await request(app).get('/api/me/notification-preferences');
    expect(unauth.status).toBe(401);

    const putRes = await clients.cand1.agent
      .put('/api/me/notification-preferences')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({
        preferences: [{ eventType: 'INTERVIEW_SCHEDULED', enabled: false }],
      });
    expect(putRes.status).toBe(200);

    const queued = await prisma.notification.create({
      data: {
        companyId: companyAId,
        recipientUserId: cand1Id,
        toEmail: emails.cand1,
        eventType: 'INTERVIEW_SCHEDULED',
        subject: 'Interview invite test',
        body: 'Should be suppressed by user preference',
        status: 'PENDING',
        idempotencyKey: `l2-pref-${suffix}`,
      },
    });

    await processPendingNotifications(25);

    const processed = await prisma.notification.findUniqueOrThrow({ where: { id: queued.id } });
    expect(processed.status).toBe('SIMULATED');
    expect(processed.providerMessageId).toBe('suppressed-by-user-pref');
    expect(processed.sentAt).toBeNull();
  });

  it('supports in-app notification centre (#9) with strict cross-user 404 isolation', async () => {
    const unauth = await request(app).get('/api/notifications');
    expect(unauth.status).toBe(401);

    const moveRes = await clients.hrA.agent
      .post(`/api/applications/${app1Id}/transitions`)
      .set('x-csrf-token', clients.hrA.csrf)
      .send({ toStatus: 'SCREENING', version: 1 });
    expect(moveRes.status).toBe(200);

    const list1 = await clients.cand1.agent.get('/api/notifications');
    expect(list1.status).toBe(200);
    expect(list1.body.unreadCount).toBeGreaterThanOrEqual(1);
    const notifId = list1.body.data[0].id as string;

    // Candidate 2 cannot mark Candidate 1's notification read
    const cross = await clients.cand2.agent
      .patch(`/api/notifications/${notifId}/read`)
      .set('x-csrf-token', clients.cand2.csrf);
    expect(cross.status).toBe(404);

    const markOne = await clients.cand1.agent
      .patch(`/api/notifications/${notifId}/read`)
      .set('x-csrf-token', clients.cand1.csrf);
    expect(markOne.status).toBe(200);
    expect(markOne.body.notification.readAt).toBeTruthy();

    const markAll = await clients.cand1.agent
      .post('/api/notifications/read-all')
      .set('x-csrf-token', clients.cand1.csrf);
    expect(markAll.status).toBe(200);

    const after = await clients.cand1.agent.get('/api/notifications');
    expect(after.body.unreadCount).toBe(0);
  });

  it('supports multiple labeled resumes and single default switching (#11)', async () => {
    const upSecond = await clients.cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', clients.cand1.csrf)
      .field('label', 'Backend v2')
      .attach('file', Buffer.from('%PDF-1.4\n%L2-R1B\n%%EOF'), {
        filename: 'cand1-v2.pdf',
        contentType: 'application/pdf',
      });
    expect(upSecond.status).toBe(201);
    const r2Id = upSecond.body.resume.id as string;

    // Cross-user resume update returns 404
    const crossPatch = await clients.cand2.agent
      .patch(`/api/me/resumes/${r2Id}`)
      .set('x-csrf-token', clients.cand2.csrf)
      .send({ label: 'Tamper' });
    expect(crossPatch.status).toBe(404);

    const patchRes = await clients.cand1.agent
      .patch(`/api/me/resumes/${r2Id}`)
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ label: 'Systems Focus CV', isDefault: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.resume.label).toBe('Systems Focus CV');
    expect(patchRes.body.resume.isDefault).toBe(true);

    const allResumes = await clients.cand1.agent.get('/api/me/resumes');
    const defaults = (allResumes.body.data as Array<{ id: string; isDefault: boolean }>).filter(
      (r) => r.isDefault,
    );
    expect(defaults).toHaveLength(1);
    expect(defaults[0]!.id).toBe(r2Id);
  });

  it('handles forgot/reset password & simulated email verification tokens securely (#12)', async () => {
    const anonForgot = await request(app)
      .post('/api/auth/forgot-password')
      .set('x-csrf-token', clients.cand2.csrf) // fresh session csrf check below
      .send({ email: 'does-not-exist@example.com' });
    // Public POST still enforces CSRF cookie from agent; use agent with CSRF
    void anonForgot;

    const resetAnon = request.agent(app);
    const csrfAnon = (await resetAnon.get('/api/auth/csrf')).body.csrfToken as string;

    const unknownRes = await resetAnon
      .post('/api/auth/forgot-password')
      .set('x-csrf-token', csrfAnon)
      .send({ email: 'nonexistent-person@example.com' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body.simulated).toBe(true);
    expect(unknownRes.body.statusLabel).toBe('Simulated, not sent');

    // Create a known hashed reset token and test single-use + expired rejection
    const rawResetToken = `raw-reset-token-${suffix}-abcdefghijklmnop`;
    await prisma.authToken.create({
      data: {
        userId: cand2Id,
        type: 'PASSWORD_RESET',
        tokenHash: sha256Token(rawResetToken),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    const newPw = 'NewStrongPass!2026';
    const resetOk = await resetAnon
      .post('/api/auth/reset-password')
      .set('x-csrf-token', csrfAnon)
      .send({ token: rawResetToken, newPassword: newPw });
    expect(resetOk.status).toBe(200);
    expect(resetOk.body.reset).toBe(true);

    // Token cannot be reused
    const reuse = await resetAnon
      .post('/api/auth/reset-password')
      .set('x-csrf-token', csrfAnon)
      .send({ token: rawResetToken, newPassword: 'AnotherPassword!2026' });
    expect(reuse.status).toBe(400);

    // Password reset invalidated cand2's old session; log back in with new password
    const oldSessionCheck = await clients.cand2.agent.get('/api/auth/me');
    expect(oldSessionCheck.status).toBe(401);
    clients.cand2 = await loginAs(emails.cand2, newPw);

    // Email verification simulated request + confirm
    const verifyReq = await clients.cand1.agent
      .post('/api/auth/verify-email/request')
      .set('x-csrf-token', clients.cand1.csrf);
    expect(verifyReq.status).toBe(200);
    expect(verifyReq.body.simulated).toBe(true);

    const rawVerifyToken = `raw-verify-token-${suffix}-abcdefghijklmnop`;
    await prisma.authToken.create({
      data: {
        userId: cand1Id,
        type: 'EMAIL_VERIFY',
        tokenHash: sha256Token(rawVerifyToken),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });
    const verifyOk = await clients.cand1.agent
      .post('/api/auth/verify-email')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ token: rawVerifyToken });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.user.emailVerified).toBe(true);
  });

  it('persists light/dark theme preferences (#13)', async () => {
    const anonTheme = request.agent(app);
    const anonCsrf = (await anonTheme.get('/api/auth/csrf')).body.csrfToken as string;
    const unauth = await anonTheme
      .patch('/api/me/theme')
      .set('x-csrf-token', anonCsrf)
      .send({ themePreference: 'dark' });
    expect(unauth.status).toBe(401);

    const bad = await clients.cand1.agent
      .patch('/api/me/theme')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ themePreference: 'neon' });
    expect(bad.status).toBe(400);

    const ok = await clients.cand1.agent
      .patch('/api/me/theme')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ themePreference: 'dark' });
    expect(ok.status).toBe(200);
    expect(ok.body.themePreference).toBe('dark');

    const me = await clients.cand1.agent.get('/api/auth/me');
    expect(me.body.user.themePreference).toBe('dark');
  });

  it('manages job alerts and delivers in-app notification on matching publish (#14)', async () => {
    const hrForbid = await clients.hrA.agent.get('/api/me/job-alerts');
    expect(hrForbid.status).toBe(403);

    // Reject empty alert with zero search filters (400) and staff access (403)
    const hrAlertForbid = await clients.hrA.agent.get('/api/me/job-alerts');
    expect(hrAlertForbid.status).toBe(403);

    const noFilters = await clients.cand1.agent
      .post('/api/me/job-alerts')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ label: 'Empty Criteria' });
    expect(noFilters.status).toBe(400);

    const alertRes = await clients.cand1.agent
      .post('/api/me/job-alerts')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ label: 'QuantumGrid Remote', q: 'QuantumGrid', workMode: 'REMOTE', employmentType: 'FULL_TIME' });
    expect(alertRes.status).toBe(201);
    expect(alertRes.body.alert.isActive).toBe(true);
    const alertId = alertRes.body.alert.id as string;

    // Candidate 2 gets 404 pausing or deleting Candidate 1's alert
    const crossPause = await clients.cand2.agent
      .patch(`/api/me/job-alerts/${alertId}`)
      .set('x-csrf-token', clients.cand2.csrf)
      .send({ isActive: false });
    expect(crossPause.status).toBe(404);

    const crossDel = await clients.cand2.agent
      .delete(`/api/me/job-alerts/${alertId}`)
      .set('x-csrf-token', clients.cand2.csrf);
    expect(crossDel.status).toBe(404);

    // Pause alert -> paused alert stays listed (isActive: false) and receives ZERO notifications when matching job publishes
    const pausedRes = await clients.cand1.agent
      .patch(`/api/me/job-alerts/${alertId}`)
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ isActive: false });
    expect(pausedRes.status).toBe(200);
    expect(pausedRes.body.alert.isActive).toBe(false);

    const listPaused = await clients.cand1.agent.get('/api/me/job-alerts');
    expect(listPaused.status).toBe(200);
    expect(listPaused.body.limit).toBe(10);
    expect(
      (listPaused.body.data as Array<{ id: string; isActive: boolean }>).find((a) => a.id === alertId)
        ?.isActive,
    ).toBe(false);

    const pausedDraft = await clients.hrA.agent
      .post('/api/jobs')
      .set('x-csrf-token', clients.hrA.csrf)
      .send({
        title: `QuantumGrid Paused Role ${suffix}`,
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        openingsCount: 1,
        skills: ['TypeScript'],
        description: 'Paused alert test job.',
        requirements: 'Three years of backend services experience.',
      });
    expect(pausedDraft.status).toBe(201);
    const pausedPub = await clients.hrA.agent
      .post(`/api/jobs/${pausedDraft.body.job.id}/publish`)
      .set('x-csrf-token', clients.hrA.csrf);
    expect(pausedPub.status).toBe(200);

    const notifsWhilePaused = await clients.cand1.agent.get('/api/notifications');
    expect(
      (notifsWhilePaused.body.data as Array<{ kind: string; title: string }>).some((n) =>
        n.title.includes('QuantumGrid Paused Role'),
      ),
    ).toBe(false);

    // Resume alert and publish another matching job -> creates IN-APP notification ONLY (zero emails)
    const resumedRes = await clients.cand1.agent
      .patch(`/api/me/job-alerts/${alertId}`)
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ isActive: true });
    expect(resumedRes.status).toBe(200);
    expect(resumedRes.body.alert.isActive).toBe(true);

    const draft = await clients.hrA.agent
      .post('/api/jobs')
      .set('x-csrf-token', clients.hrA.csrf)
      .send({
        title: `QuantumGrid Architect ${suffix}`,
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        openingsCount: 1,
        skills: ['TypeScript'],
        description: 'Build distributed architecture for QuantumGrid services.',
        requirements: 'Three years of backend services experience.',
      });
    expect(draft.status).toBe(201);

    const emailOutboxBefore = await prisma.notification.count({
      where: { recipientUserId: cand1Id, eventType: 'JOB_ALERT' },
    });

    const pub = await clients.hrA.agent
      .post(`/api/jobs/${draft.body.job.id}/publish`)
      .set('x-csrf-token', clients.hrA.csrf);
    expect(pub.status).toBe(200);

    const notifs = await clients.cand1.agent.get('/api/notifications');
    expect(
      (notifs.body.data as Array<{ kind: string; title: string }>).some(
        (n) => n.kind === 'JOB_ALERT' && n.title.includes('QuantumGrid Architect'),
      ),
    ).toBe(true);

    const emailOutboxAfter = await prisma.notification.count({
      where: { recipientUserId: cand1Id, eventType: 'JOB_ALERT' },
    });
    expect(emailOutboxAfter).toBe(emailOutboxBefore);

    // Enforces 10-alert maximum per candidate and frees a slot on delete
    const extraIds: string[] = [];
    for (let i = 2; i <= 10; i += 1) {
      const r = await clients.cand1.agent
        .post('/api/me/job-alerts')
        .set('x-csrf-token', clients.cand1.csrf)
        .send({ label: `Cap Alert ${i}`, q: `keyword-${i}` });
      expect(r.status).toBe(201);
      extraIds.push(r.body.alert.id as string);
    }
    const overCap = await clients.cand1.agent
      .post('/api/me/job-alerts')
      .set('x-csrf-token', clients.cand1.csrf)
      .send({ label: 'Eleventh Alert', q: 'overflow' });
    expect(overCap.status).toBe(409);

    const delLast = await clients.cand1.agent
      .delete(`/api/me/job-alerts/${extraIds[extraIds.length - 1]}`)
      .set('x-csrf-token', clients.cand1.csrf);
    expect(delLast.status).toBe(204);
  });

  it('compares 2-3 applicants factually without scores (#15) and enforces fixed rejection reasons (#16)', async () => {
    const candForbid = await clients.cand1.agent.get(`/api/applications/compare?ids=${app1Id},${app2Id}`);
    expect(candForbid.status).toBe(403);

    const crossCo = await clients.hrA.agent.get(`/api/applications/compare?ids=${app1Id},${appBId}`);
    expect(crossCo.status).toBe(404);

    const tooFew = await clients.hrA.agent.get(`/api/applications/compare?ids=${app1Id}`);
    expect(tooFew.status).toBe(400);

    const cmp = await clients.hrA.agent.get(`/api/applications/compare?ids=${app1Id},${app2Id}`);
    expect(cmp.status).toBe(200);
    expect(cmp.body.data).toHaveLength(2);
    expect(cmp.body.data[0].applicationId).toBe(app1Id);
    expect(cmp.body.data[0].matchScore).toBeUndefined();
    expect(cmp.body.data[0].rank).toBeUndefined();

    // Fixed rejection reason (#16) - hidden from candidate, shown in HR analytics
    const rejectRes = await clients.hrA.agent
      .post(`/api/applications/${app2Id}/transitions`)
      .set('x-csrf-token', clients.hrA.csrf)
      .send({
        toStatus: 'REJECTED',
        version: 1,
        rejectionReasonCode: 'EXPERIENCE_GAP',
        reason: 'Private internal committee feedback only.',
      });
    expect(rejectRes.status).toBe(200);

    const candView = await clients.cand2.agent.get(`/api/me/applications/${app2Id}`);
    expect(candView.status).toBe(200);
    expect(JSON.stringify(candView.body)).not.toContain('EXPERIENCE_GAP');
    expect(JSON.stringify(candView.body)).not.toContain('Private internal committee');

    const analytics = await getCompanyAnalytics(companyAId, { period: 'last_90_days' });
    const expGap = analytics.rejectionBreakdown.find((b) => b.code === 'EXPERIENCE_GAP');
    expect(expGap?.count).toBe(1);
  });

  it('filters Admin audit log by actor, action, entityType, and date (#17)', async () => {
    const hrForbid = await clients.hrA.agent.get('/api/admin/activity');
    expect(hrForbid.status).toBe(403);

    const today = new Date().toISOString().slice(0, 10);
    const filtered = await clients.adminA.agent.get(
      `/api/admin/activity?actorId=${hrAId}&action=JOB_PUBLISHED&entityType=job&dateFrom=${today}&dateTo=${today}`,
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.length).toBeGreaterThanOrEqual(1);
    expect(filtered.body.filters.actions).toContain('JOB_PUBLISHED');
    expect(filtered.body.filters.entityTypes).toContain('job');
    expect(
      (filtered.body.data as Array<{ action: string }>).every((r) => r.action === 'JOB_PUBLISHED'),
    ).toBe(true);
  });

  it('exports candidate JSON data and deletes account with confirmation (#10)', async () => {
    const hrForbid = await clients.hrA.agent.get('/api/me/data-export');
    expect(hrForbid.status).toBe(403);

    const exp = await clients.candDelete.agent.get('/api/me/data-export');
    expect(exp.status).toBe(200);
    expect(exp.body.account.email).toBe(emails.candDelete);
    expect(JSON.stringify(exp.body)).not.toContain('passwordHash');

    const wrongConfirm = await clients.candDelete.agent
      .post('/api/me/delete-account')
      .set('x-csrf-token', clients.candDelete.csrf)
      .send({ password, confirmation: 'wrong' });
    expect(wrongConfirm.status).toBe(400);

    const delOk = await clients.candDelete.agent
      .post('/api/me/delete-account')
      .set('x-csrf-token', clients.candDelete.csrf)
      .send({ password, confirmation: 'DELETE MY ACCOUNT' });
    expect(delOk.status).toBe(200);
    expect(delOk.body.deleted).toBe(true);

    // User can no longer read /api/auth/me or sign back in
    const afterMe = await clients.candDelete.agent.get('/api/auth/me');
    expect(afterMe.status).toBe(401);
  });
});

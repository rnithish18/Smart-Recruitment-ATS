import crypto from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CURRENT_PRIVACY_NOTICE_VERSION } from '@ats/shared';
import { createApp } from '../src/app.js';
import { env, parseEnv } from '../src/config/env.js';
import { pgPool, prisma } from '../src/db/prisma.js';
import { createMailAdapter } from '../src/services/mailAdapter.js';
import { processPendingNotifications } from '../src/services/notificationWorker.js';
import { buildRobotsTxt, buildSitemapXml } from '../src/services/seoService.js';

describe('Part 1: Real-Use Readiness (Privacy, Export/Delete, Retention & Pluggable Mail Adapter)', () => {
  const app = createApp();
  const suffix = `${Date.now()}-${crypto.randomInt(1000, 9999)}`;
  const password = 'ReadinessPass!2026';

  let companyAId = '';
  let companyBId = '';
  let adminAId = '';
  let hrAId = '';
  let candId = '';
  let jobAId = '';
  let appAId = '';
  let oldNotifId = '';
  let recentNotifId = '';
  let oldStartId = '';

  const adminAEmail = `p1-admin-a-${suffix}@example.com`;
  const hrAEmail = `p1-hr-a-${suffix}@example.com`;
  const candEmail = `p1-cand-${suffix}@example.com`;

  beforeAll(async () => {
    const pwHash = await argon2.hash(password, { type: argon2.argon2id });

    const compA = await prisma.company.create({
      data: {
        name: `Readiness Co A ${suffix}`,
        slug: `readiness-a-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
    const compB = await prisma.company.create({
      data: {
        name: `Readiness Co B ${suffix}`,
        slug: `readiness-b-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
    companyAId = compA.id;
    companyBId = compB.id;

    const adminA = await prisma.user.create({
      data: {
        email: adminAEmail,
        passwordHash: pwHash,
        fullName: 'Part 1 Admin A',
        roleCode: 'ADMIN',
        companyId: companyAId,
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    adminAId = adminA.id;

    const hrA = await prisma.user.create({
      data: {
        email: hrAEmail,
        passwordHash: pwHash,
        fullName: 'Part 1 HR A',
        roleCode: 'HR',
        companyId: companyAId,
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    hrAId = hrA.id;

    const jobA = await prisma.job.create({
      data: {
        companyId: companyAId,
        createdBy: hrAId,
        slug: `p1-job-${suffix}`,
        title: `Part 1 Role ${suffix}`,
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Part 1 retention test role',
        requirements: 'TypeScript',
        skills: ['TypeScript'],
        status: 'CLOSED',
      },
    });
    jobAId = jobA.id;

    // Seed candidate via registration API later; create a secondary candidate record for aged retention test
    const agedCand = await prisma.user.create({
      data: {
        email: `p1-aged-cand-${suffix}@example.com`,
        passwordHash: pwHash,
        fullName: 'Aged Retention Candidate',
        roleCode: 'CANDIDATE',
        companyId: null,
        isActive: true,
        candidateProfile: { create: {} },
      },
    });

    const agedResume = await prisma.resume.create({
      data: {
        candidateId: agedCand.id,
        storageKey: `resumes/p1-aged-${suffix}.pdf`,
        originalName: 'aged-resume.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 128,
        sha256: 'a'.repeat(64),
        isDefault: true,
      },
    });

    const oldDate = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
    const recentDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

    const agedApp = await prisma.application.create({
      data: {
        jobId: jobAId,
        candidateId: agedCand.id,
        resumeId: agedResume.id,
        status: 'REJECTED',
        coverNote: 'Aged cover note eligible for retention cleanup',
        submittedAt: oldDate,
      },
    });
    appAId = agedApp.id;
    // Set updatedAt directly past retention cutoff
    await prisma.$executeRaw`
      UPDATE applications SET updated_at = ${oldDate} WHERE id = ${appAId}::uuid
    `;

    const oldStart = await prisma.applicationStart.create({
      data: {
        jobId: jobAId,
        candidateId: agedCand.id,
        startedAt: oldDate,
        completedAt: null,
      },
    });
    oldStartId = oldStart.id;

    const oldNotif = await prisma.notification.create({
      data: {
        companyId: companyAId,
        eventType: 'APPLICATION_SUBMITTED',
        toEmail: `aged-${suffix}@example.com`,
        subject: 'Aged notification',
        body: 'Aged body',
        status: 'SIMULATED',
        idempotencyKey: `p1-old-${suffix}`,
        createdAt: oldDate,
      },
    });
    oldNotifId = oldNotif.id;

    const recentNotif = await prisma.notification.create({
      data: {
        companyId: companyAId,
        eventType: 'APPLICATION_SUBMITTED',
        toEmail: `recent-${suffix}@example.com`,
        subject: 'Recent notification',
        body: 'Recent body',
        status: 'SIMULATED',
        idempotencyKey: `p1-recent-${suffix}`,
        createdAt: recentDate,
      },
    });
    recentNotifId = recentNotif.id;
  });

  afterAll(async () => {
    await prisma.applicationStart.deleteMany({ where: { jobId: jobAId } });
    await prisma.application.deleteMany({ where: { jobId: jobAId } });
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.job.deleteMany({ where: { id: jobAId } });
    const usersToClean = await prisma.user.findMany({
      where: {
        OR: [
          { companyId: { in: [companyAId, companyBId] } },
          { email: { contains: suffix } },
          ...(candId ? [{ id: candId }] : []),
        ],
      },
      select: { id: true },
    });
    const ids = usersToClean.map((u) => u.id);
    if (ids.length > 0) {
      await prisma.resume.deleteMany({ where: { candidateId: { in: ids } } });
      await prisma.candidateProfile.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('keeps MAIL_MODE=simulated default and parses SMTP/retention/privacy env settings', () => {
    const parsedDefault = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/ats_dev',
      SESSION_SECRET: 'abcdefghijklmnopqrstuvwxyz123456',
    });
    expect(parsedDefault.MAIL_MODE).toBe('simulated');
    expect(parsedDefault.SMTP_SECURE).toBe(false);
    expect(parsedDefault.DATA_RETENTION_DAYS).toBe(365);
    expect(parsedDefault.PRIVACY_CONTACT_EMAIL).toBe('privacy@tidewell-ats.local');

    const parsedProdOff = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db.example/prod?sslmode=require',
      SESSION_SECRET: 'unique-random-prod-secret-value-over-32-chars',
      DEMO_MODE: 'false',
      MAIL_MODE: 'smtp',
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      MAIL_FROM: 'careers@example.com',
      DATA_RETENTION_DAYS: '180',
      PRIVACY_CONTACT_EMAIL: 'privacy@example.com',
    });
    expect(parsedProdOff.DEMO_MODE).toBe(false);
    expect(parsedProdOff.MAIL_MODE).toBe('smtp');
    expect(parsedProdOff.SMTP_SECURE).toBe(true);
    expect(parsedProdOff.DATA_RETENTION_DAYS).toBe(180);
    expect(parsedProdOff.PRIVACY_CONTACT_EMAIL).toBe('privacy@example.com');
  });

  it('provides pluggable SimulatedMailAdapter and SmtpMailAdapter with outbox integration', async () => {
    const simAdapter = createMailAdapter({ mailMode: 'simulated' });
    const simRes = await simAdapter.sendMail({
      to: 'candidate@example.com',
      subject: 'Status update',
      text: 'Your interview is scheduled.',
    });
    expect(simRes.simulated).toBe(true);
    expect(simRes.providerMessageId).toMatch(/^sim-/);

    const mockSendMail = vi.fn(async () => ({ messageId: 'smtp-msg-001' }));
    const smtpAdapter = createMailAdapter({
      mailMode: 'smtp',
      smtp: {
        host: 'smtp.example.com',
        port: 587,
        secure: false,
        from: 'noreply@example.com',
        transporter: { sendMail: mockSendMail },
      },
    });
    const smtpRes = await smtpAdapter.sendMail({
      to: 'candidate@example.com',
      subject: 'Offer ready',
      text: 'Review your offer letter.',
    });
    expect(smtpRes).toEqual({ simulated: false, providerMessageId: 'smtp-msg-001' });
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'noreply@example.com',
        to: 'candidate@example.com',
        subject: 'Offer ready',
      }),
    );

    expect(() =>
      createMailAdapter({
        mailMode: 'smtp',
        smtp: { host: '  ', port: 587, secure: false, from: 'a@b.com' },
      }),
    ).toThrow(/SMTP_HOST/);

    // Verify existing pending worker in simulated default handles pending notifications cleanly
    const pending = await prisma.notification.create({
      data: {
        companyId: companyAId,
        eventType: 'INTERVIEW_SCHEDULED',
        toEmail: `worker-${suffix}@example.com`,
        subject: 'Worker check',
        body: 'Test',
        status: 'PENDING',
        idempotencyKey: `p1-worker-${suffix}`,
      },
    });
    await processPendingNotifications(5);
    const afterWorker = await prisma.notification.findUnique({ where: { id: pending.id } });
    expect(afterWorker?.status).toBe(env.MAIL_MODE === 'simulated' ? 'SIMULATED' : 'SENT');
  });

  it('requires privacy consent on registration, exports consent/retention in JSON, and deletes account cleanly', async () => {
    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/auth/csrf');
    const csrf = csrfRes.body.csrfToken;

    const noConsent = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrf)
      .send({
        email: candEmail,
        password,
        fullName: 'Privacy Consent Candidate',
      });
    expect(noConsent.status).toBe(400);

    const regOk = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrf)
      .send({
        email: candEmail,
        password,
        fullName: 'Privacy Consent Candidate',
        privacyAccepted: true,
      });
    expect(regOk.status).toBe(201);
    candId = regOk.body.user.id;
    expect(regOk.body.user.privacyNoticeVersion).toBe(CURRENT_PRIVACY_NOTICE_VERSION);
    expect(typeof regOk.body.user.privacyAcceptedAt).toBe('string');

    const expRes = await agent.get('/api/me/data-export');
    expect(expRes.status).toBe(200);
    expect(expRes.body.retentionPolicyDays).toBe(env.DATA_RETENTION_DAYS);
    expect(expRes.body.account.privacyConsent.noticeVersion).toBe(CURRENT_PRIVACY_NOTICE_VERSION);
    expect(Array.isArray(expRes.body.onboardingDocuments)).toBe(true);
    expect(Array.isArray(expRes.body.onboardingForms)).toBe(true);

    const delRes = await agent
      .post('/api/me/delete-account')
      .set('x-csrf-token', regOk.body.csrfToken)
      .send({ password, confirmation: 'DELETE MY ACCOUNT' });
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    const dbUserAfter = await prisma.user.findUnique({ where: { id: candId } });
    expect(dbUserAfter?.isActive).toBe(false);
    expect(dbUserAfter?.privacyAcceptedAt).toBeNull();
  });

  it('manages company retention setting and runs dry-run & real retention cleanup with strict Admin auth', async () => {
    const hrAgent = request.agent(app);
    const hrCsrf = (await hrAgent.get('/api/auth/csrf')).body.csrfToken;
    const hrLogin = await hrAgent
      .post('/api/auth/login')
      .set('x-csrf-token', hrCsrf)
      .send({ email: hrAEmail, password });
    expect(hrLogin.status).toBe(200);

    const hrForbidCleanup = await hrAgent
      .post('/api/admin/company/retention-cleanup')
      .set('x-csrf-token', hrLogin.body.csrfToken)
      .send({ dryRun: true });
    expect(hrForbidCleanup.status).toBe(403);

    const adminAgent = request.agent(app);
    const adminCsrf = (await adminAgent.get('/api/auth/csrf')).body.csrfToken;
    const adminLogin = await adminAgent
      .post('/api/auth/login')
      .set('x-csrf-token', adminCsrf)
      .send({ email: adminAEmail, password });
    expect(adminLogin.status).toBe(200);
    const token = adminLogin.body.csrfToken;

    const getRes = await adminAgent.get('/api/admin/company');
    expect(getRes.status).toBe(200);
    expect(getRes.body.company.effectiveRetentionDays).toBe(env.DATA_RETENTION_DAYS);

    const badRetention = await adminAgent
      .patch('/api/admin/company')
      .set('x-csrf-token', token)
      .send({
        name: `Readiness Co A ${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        dataRetentionDays: 5,
      });
    expect(badRetention.status).toBe(400);

    const updateRes = await adminAgent
      .patch('/api/admin/company')
      .set('x-csrf-token', token)
      .send({
        name: `Readiness Co A ${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        dataRetentionDays: 90,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.company.dataRetentionDays).toBe(90);
    expect(updateRes.body.company.effectiveRetentionDays).toBe(90);

    const dryRunRes = await adminAgent
      .post('/api/admin/company/retention-cleanup')
      .set('x-csrf-token', token)
      .send({ dryRun: true });
    expect(dryRunRes.status).toBe(200);
    expect(dryRunRes.body.dryRun).toBe(true);
    expect(dryRunRes.body.retentionDays).toBe(90);
    expect(dryRunRes.body.expiredCoverNotes).toBeGreaterThanOrEqual(1);
    expect(dryRunRes.body.expiredNotifications).toBeGreaterThanOrEqual(1);
    expect(dryRunRes.body.expiredAbandonedStarts).toBeGreaterThanOrEqual(1);

    // Dry-run must not modify aged records
    const appBeforeRun = await prisma.application.findUnique({ where: { id: appAId } });
    expect(appBeforeRun?.coverNote).toContain('Aged cover note');

    const realRunRes = await adminAgent
      .post('/api/admin/company/retention-cleanup')
      .set('x-csrf-token', token)
      .send({ dryRun: false });
    expect(realRunRes.status).toBe(200);
    expect(realRunRes.body.dryRun).toBe(false);
    expect(realRunRes.body.expiredCoverNotes).toBeGreaterThanOrEqual(1);

    const appAfterRun = await prisma.application.findUnique({ where: { id: appAId } });
    expect(appAfterRun?.coverNote).toBeNull();
    expect(await prisma.notification.findUnique({ where: { id: oldNotifId } })).toBeNull();
    expect(await prisma.notification.findUnique({ where: { id: recentNotifId } })).not.toBeNull();
    expect(await prisma.applicationStart.findUnique({ where: { id: oldStartId } })).toBeNull();

    const audit = await prisma.activityLog.findFirst({
      where: { companyId: companyAId, actorId: adminAId, action: 'RETENTION_CLEANUP_RUN' },
    });
    expect(audit).not.toBeNull();
  });

  it('includes /privacy in robots.txt and sitemap.xml', async () => {
    const robots = buildRobotsTxt();
    expect(robots).toContain('Allow: /privacy');
    const sitemap = await buildSitemapXml();
    expect(sitemap).toContain('/privacy</loc>');
  });
});

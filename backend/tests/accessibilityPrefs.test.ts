import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';

const app = createApp();
const suffix = `a11y-${Date.now()}`;
const password = 'TestPassword!123';

async function loginAs(email: string) {
  const agent = request.agent(app);
  const csrf0 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrf0)
    .send({ email, password });
  expect(res.status).toBe(200);
  return { agent, csrf: res.body.csrfToken as string, body: res.body };
}

describe('Per-User Accessibility Preferences API', () => {
  let companyId = '';
  let candId = '';
  let hrId = '';
  let adminId = '';

  const emails = {
    cand: `a11y-cand-${suffix}@example.com`,
    hr: `a11y-hr-${suffix}@example.com`,
    admin: `a11y-admin-${suffix}@example.com`,
  };

  beforeAll(async () => {
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const company = await prisma.company.create({
      data: {
        name: `A11y Co ${suffix}`,
        slug: `a11y-co-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    companyId = company.id;

    const [cand, hr, admin] = await Promise.all([
      prisma.user.create({
        data: {
          email: emails.cand,
          passwordHash: hash,
          fullName: 'A11y Candidate',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: { create: {} },
        },
      }),
      prisma.user.create({
        data: {
          email: emails.hr,
          passwordHash: hash,
          fullName: 'A11y HR',
          roleCode: 'HR',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.admin,
          passwordHash: hash,
          fullName: 'A11y Admin',
          roleCode: 'ADMIN',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    candId = cand.id;
    hrId = hr.id;
    adminId = admin.id;
  });

  afterAll(async () => {
    await prisma.candidateProfile.deleteMany({ where: { userId: candId } }).catch(() => {});
    await prisma.user
      .deleteMany({ where: { id: { in: [candId, hrId, adminId].filter(Boolean) } } })
      .catch(() => {});
    if (companyId) {
      await prisma.company.deleteMany({ where: { id: companyId } }).catch(() => {});
    }
  });

  it('requires authentication and strictly validates accessibility preference payloads', async () => {
    const anon = request.agent(app);
    const anonGet = await anon.get('/api/me/accessibility');
    expect(anonGet.status).toBe(401);

    const anonCsrf = (await anon.get('/api/auth/csrf')).body.csrfToken as string;
    const anonPatch = await anon
      .patch('/api/me/accessibility')
      .set('x-csrf-token', anonCsrf)
      .send({ highContrast: true });
    expect(anonPatch.status).toBe(401);

    const cand = await loginAs(emails.cand);
    expect(cand.body.user.accessibility).toEqual({
      textScale: 'standard',
      reducedMotion: false,
      highContrast: false,
    });

    expect(
      (await cand.agent.patch('/api/me/accessibility').set('x-csrf-token', cand.csrf).send({}))
        .status,
    ).toBe(400);

    expect(
      (
        await cand.agent
          .patch('/api/me/accessibility')
          .set('x-csrf-token', cand.csrf)
          .send({ textScale: 'giant' })
      ).status,
    ).toBe(400);

    expect(
      (
        await cand.agent
          .patch('/api/me/accessibility')
          .set('x-csrf-token', cand.csrf)
          .send({ reducedMotion: true, unknownField: 123 })
      ).status,
    ).toBe(400);
  });

  it('persists per-user preferences independently for Candidate, HR, and Admin across sessions and GDPR export', async () => {
    const cand = await loginAs(emails.cand);
    const updateCand = await cand.agent
      .patch('/api/me/accessibility')
      .set('x-csrf-token', cand.csrf)
      .send({ textScale: 'larger', reducedMotion: true, highContrast: true });
    expect(updateCand.status).toBe(200);
    expect(updateCand.body.accessibility).toEqual({
      textScale: 'larger',
      reducedMotion: true,
      highContrast: true,
    });

    const candFresh = await loginAs(emails.cand);
    expect(candFresh.body.user.accessibility).toEqual({
      textScale: 'larger',
      reducedMotion: true,
      highContrast: true,
    });

    const exportRes = await candFresh.agent.get('/api/me/data-export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.account.accessibility).toEqual({
      textScale: 'larger',
      reducedMotion: true,
      highContrast: true,
    });

    const hr = await loginAs(emails.hr);
    const updateHr = await hr.agent
      .patch('/api/me/accessibility')
      .set('x-csrf-token', hr.csrf)
      .send({ textScale: 'large' });
    expect(updateHr.status).toBe(200);
    expect(updateHr.body.accessibility).toEqual({
      textScale: 'large',
      reducedMotion: false,
      highContrast: false,
    });

    const admin = await loginAs(emails.admin);
    expect(admin.body.user.accessibility).toEqual({
      textScale: 'standard',
      reducedMotion: false,
      highContrast: false,
    });
  });
});

process.env.NODE_ENV = 'test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

const app = createApp();

async function getAgentWithCsrf() {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  expect(csrfRes.status).toBe(200);
  return { agent, csrfToken: csrfRes.body.csrfToken as string };
}

describe('Auth, CSRF, and Role Access (Week 1)', () => {
  const testPassword = 'TestPassword!2026';
  let companyId = '';
  const suffix = Date.now();
  const candEmail = `test-cand-${suffix}@example.com`;
  const hrEmail = `test-hr-${suffix}@example.com`;
  const adminEmail = `test-admin-${suffix}@example.com`;
  const tempHrEmail = `test-temp-hr-${suffix}@example.com`;

  beforeAll(async () => {
    await prisma.role.upsert({
      where: { code: 'ADMIN' },
      update: {},
      create: { code: 'ADMIN', label: 'Administrator' },
    });
    await prisma.role.upsert({
      where: { code: 'HR' },
      update: {},
      create: { code: 'HR', label: 'HR Recruiter' },
    });
    await prisma.role.upsert({
      where: { code: 'CANDIDATE' },
      update: {},
      create: { code: 'CANDIDATE', label: 'Candidate' },
    });

    const company = await prisma.company.create({
      data: {
        name: `Test Corp ${suffix}`,
        slug: `test-corp-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
    companyId = company.id;

    const hash = await argon2.hash(testPassword, { type: argon2.argon2id });
    await prisma.user.createMany({
      data: [
        {
          email: hrEmail,
          passwordHash: hash,
          fullName: 'Test HR',
          roleCode: 'HR',
          companyId,
        },
        {
          email: adminEmail,
          passwordHash: hash,
          fullName: 'Test Admin',
          roleCode: 'ADMIN',
          companyId,
        },
        {
          email: tempHrEmail,
          passwordHash: hash,
          fullName: 'Temp HR',
          roleCode: 'HR',
          companyId,
          mustChangePassword: true,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [candEmail, hrEmail, adminEmail, tempHrEmail] } },
    });
    if (companyId) {
      await prisma.company.delete({ where: { id: companyId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('returns healthy status from /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects write requests without CSRF token with 403', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: candEmail, password: testPassword, fullName: 'Test Candidate' });
    expect(res.status).toBe(403);
  });

  it('rejects unknown fields (like roleCode or companyId) on candidate registration', async () => {
    const { agent, csrfToken } = await getAgentWithCsrf();
    const res = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        email: candEmail,
        password: testPassword,
        fullName: 'Test Candidate',
        privacyAccepted: true,
        roleCode: 'ADMIN',
      });
    expect(res.status).toBe(400);
  });

  it('rejects candidate registration without privacy notice consent', async () => {
    const { agent, csrfToken } = await getAgentWithCsrf();
    const res = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        email: candEmail,
        password: testPassword,
        fullName: 'Test Candidate',
        privacyAccepted: false,
      });
    expect(res.status).toBe(400);
  });

  it('registers candidate, enforces role boundaries, and logs out', async () => {
    const { agent, csrfToken } = await getAgentWithCsrf();
    const regRes = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        email: candEmail,
        password: testPassword,
        fullName: 'Test Candidate',
        privacyAccepted: true,
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('CANDIDATE');
    expect(regRes.body.user.companyId).toBeNull();

    // Candidate can reach /api/me/overview
    const candOverview = await agent.get('/api/me/overview');
    expect(candOverview.status).toBe(200);

    // Candidate is refused HR and Admin endpoints
    const hrRes = await agent.get('/api/dashboard/hr');
    expect(hrRes.status).toBe(403);
    const adminRes = await agent.get('/api/admin/overview');
    expect(adminRes.status).toBe(403);

    // Logout
    const { csrfToken: postLoginCsrf } = await (async () => {
      const r = await agent.get('/api/auth/csrf');
      return { csrfToken: r.body.csrfToken as string };
    })();
    const logoutRes = await agent.post('/api/auth/logout').set('x-csrf-token', postLoginCsrf);
    expect(logoutRes.status).toBe(204);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('enforces HR and Admin role boundaries', async () => {
    // HR login
    const hrClient = await getAgentWithCsrf();
    const hrLogin = await hrClient.agent
      .post('/api/auth/login')
      .set('x-csrf-token', hrClient.csrfToken)
      .send({ email: hrEmail, password: testPassword });
    expect(hrLogin.status).toBe(200);
    expect((await hrClient.agent.get('/api/dashboard/hr')).status).toBe(200);
    expect((await hrClient.agent.get('/api/admin/overview')).status).toBe(403);
    expect((await hrClient.agent.get('/api/me/overview')).status).toBe(403);

    // Admin login
    const adminClient = await getAgentWithCsrf();
    const adminLogin = await adminClient.agent
      .post('/api/auth/login')
      .set('x-csrf-token', adminClient.csrfToken)
      .send({ email: adminEmail, password: testPassword });
    expect(adminLogin.status).toBe(200);
    expect((await adminClient.agent.get('/api/admin/overview')).status).toBe(200);
    expect((await adminClient.agent.get('/api/dashboard/hr')).status).toBe(200);
    expect((await adminClient.agent.get('/api/me/overview')).status).toBe(403);
  });

  it('blocks staff with mustChangePassword until password is changed', async () => {
    const client = await getAgentWithCsrf();
    const loginRes = await client.agent
      .post('/api/auth/login')
      .set('x-csrf-token', client.csrfToken)
      .send({ email: tempHrEmail, password: testPassword });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.mustChangePassword).toBe(true);

    expect((await client.agent.get('/api/dashboard/hr')).status).toBe(403);

    const csrf2 = (await client.agent.get('/api/auth/csrf')).body.csrfToken as string;
    const changeRes = await client.agent
      .post('/api/auth/change-password')
      .set('x-csrf-token', csrf2)
      .send({ currentPassword: testPassword, newPassword: 'NewStrongPassword!2026' });
    expect(changeRes.status).toBe(200);
    expect(changeRes.body.user.mustChangePassword).toBe(false);

    expect((await client.agent.get('/api/dashboard/hr')).status).toBe(200);
  });
});

process.env.NODE_ENV = 'test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import express from 'express';
import rateLimit from 'express-rate-limit';
import sharp from 'sharp';
import request from 'supertest';
import { env, isInsecureSessionSecret, parseEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';
import { validateVercelConfig } from '../../scripts/check-vercel-config.mjs';

const VALID_PROD_BASE = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/ats_test?schema=public',
  SESSION_SECRET: '9c4f8a2e7b1d6035f4a9c2e8d1b70463a5f8e2c9d1b40736',
  PUBLIC_URL: 'https://smart-ats.example.com',
  ALLOWED_ORIGINS: 'https://smart-ats.example.com',
};

function makeMinimalPdf(tag = 'prod-test'): Buffer {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n% Experience Skills Education ${tag} candidate@example.com +91-9800000000\n%%EOF`,
    'utf8',
  );
}

async function makeValidPng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 16,
      height: 16,
      channels: 3,
      background: { r: 36, g: 87, b: 214 },
    },
  })
    .png()
    .toBuffer();
}

describe('Production Readiness, Proxy Trust, Storage Drivers & Health', () => {
  const originalTrustProxy = env.TRUST_PROXY;
  const originalUploadDriver = process.env.UPLOAD_DRIVER;
  const suffix = Date.now();
  const cand1Email = `prod-c1-${suffix}@example.com`;
  const cand2Email = `prod-c2-${suffix}@example.com`;
  const hrEmail = `prod-hr-${suffix}@example.com`;
  const password = 'TestPassword!2026';
  let companyId = '';
  let jobId = '';
  let cand1Id = '';
  let cand2Id = '';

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
        name: `Prod Test Co ${suffix}`,
        slug: `prod-test-co-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
    companyId = company.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const hr = await prisma.user.create({
      data: {
        email: hrEmail,
        passwordHash: hash,
        fullName: 'Prod HR',
        roleCode: 'HR',
        companyId,
        emailVerifiedAt: new Date(),
      },
    });
    const c1 = await prisma.user.create({
      data: {
        email: cand1Email,
        passwordHash: hash,
        fullName: 'Prod Candidate One',
        roleCode: 'CANDIDATE',
        emailVerifiedAt: new Date(),
        candidateProfile: {
          create: {
            city: 'Bengaluru',
            headline: 'Backend Developer',
            yearsExperience: 3,
            skills: ['Node.js', 'PostgreSQL'],
          },
        },
      },
    });
    const c2 = await prisma.user.create({
      data: {
        email: cand2Email,
        passwordHash: hash,
        fullName: 'Prod Candidate Two',
        roleCode: 'CANDIDATE',
        emailVerifiedAt: new Date(),
      },
    });
    cand1Id = c1.id;
    cand2Id = c2.id;

    const job = await prisma.job.create({
      data: {
        companyId,
        createdBy: hr.id,
        slug: `prod-backend-eng-${suffix}`,
        title: 'Backend Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        description: 'Build reliable APIs.',
        requirements: 'Node.js and PostgreSQL.',
        skills: ['Node.js', 'PostgreSQL'],
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    jobId = job.id;
  });

  afterAll(async () => {
    (env as { TRUST_PROXY: number }).TRUST_PROXY = originalTrustProxy;
    if (originalUploadDriver === undefined) {
      delete process.env.UPLOAD_DRIVER;
    } else {
      process.env.UPLOAD_DRIVER = originalUploadDriver;
    }

    await prisma.storedFile.deleteMany({
      where: { storageKey: { contains: String(suffix) } },
    });
    await prisma.application.deleteMany({ where: { jobId } });
    await prisma.applicationStart.deleteMany({ where: { jobId } });
    await prisma.job.deleteMany({ where: { id: jobId } });
    await prisma.resume.deleteMany({ where: { candidateId: { in: [cand1Id, cand2Id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [cand1Id, cand2Id] } } });
    await prisma.user.deleteMany({ where: { companyId } });
    await prisma.company.deleteMany({ where: { id: companyId } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('validates production env defaults, SESSION_SECRET strength, TRUST_PROXY, MAX_UPLOAD_MB, and AI_PROVIDER', () => {
    const parsedProd = parseEnv(VALID_PROD_BASE);
    expect(parsedProd.TRUST_PROXY).toBe(2);
    expect(parsedProd.MAX_UPLOAD_MB).toBe(4);
    expect(parsedProd.AI_PROVIDER).toBe('none');
    expect(parsedProd.ALLOWED_ORIGINS).toEqual(['https://smart-ats.example.com']);

    const parsedDev = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/ats_dev',
      SESSION_SECRET: 'replace-with-at-least-32-character-random-secret',
    });
    expect(parsedDev.TRUST_PROXY).toBe(1);
    expect(parsedDev.MAX_UPLOAD_MB).toBe(5);
    expect(parsedDev.UPLOAD_DRIVER).toBe('local');

    expect(isInsecureSessionSecret('short')).toBe(true);
    expect(isInsecureSessionSecret('replace-with-at-least-32-character-random-secret')).toBe(true);
    expect(isInsecureSessionSecret('ci-session-secret-must-be-at-least-32-chars-long')).toBe(true);
    expect(isInsecureSessionSecret('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')).toBe(true);

    expect(() =>
      parseEnv({
        ...VALID_PROD_BASE,
        SESSION_SECRET: 'replace-with-at-least-32-character-random-secret',
      }),
    ).toThrow(/SESSION_SECRET/);

    expect(() =>
      parseEnv({
        ...VALID_PROD_BASE,
        SESSION_SECRET: 'too-short',
      }),
    ).toThrow();

    expect(() =>
      parseEnv({
        ...VALID_PROD_BASE,
        AI_PROVIDER: 'external',
      }),
    ).toThrow();
  });

  it('rejects Vercel placeholder URL and passes when replaced with a real Render HTTPS URL', () => {
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const liveCheck = validateVercelConfig(repoRoot);
    expect(liveCheck).toEqual({ ok: true });

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ats-vercel-check-'));
    try {
      const placeholderVercel = fs
        .readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8')
        .replaceAll('https://smart-recruitment-ats-api.onrender.com', 'https://REPLACE-ME.onrender.com');
      fs.writeFileSync(path.join(tempDir, 'vercel.json'), placeholderVercel);
      fs.mkdirSync(path.join(tempDir, 'frontend'), { recursive: true });
      fs.copyFileSync(
        path.join(repoRoot, 'frontend', 'index.html'),
        path.join(tempDir, 'frontend', 'index.html'),
      );
      const placeholderCheck = validateVercelConfig(tempDir);
      expect(placeholderCheck.ok).toBe(false);
      if (!placeholderCheck.ok) {
        expect(placeholderCheck.reason).toContain('REPLACE-ME.onrender.com');
      }

      const validVercel = placeholderVercel.replaceAll(
        'https://REPLACE-ME.onrender.com',
        'https://ats-api.onrender.com',
      );
      fs.writeFileSync(path.join(tempDir, 'vercel.json'), validVercel);
      const validCheck = validateVercelConfig(tempDir);
      expect(validCheck).toEqual({ ok: true });
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('resolves client IP behind 2 proxies and blocks rate-limit bypass with forged X-Forwarded-For', async () => {
    const proxyApp = express();
    proxyApp.set('trust proxy', 2);
    const limiter = rateLimit({
      windowMs: 60_000,
      max: 3,
      keyGenerator: (req) => req.ip ?? 'unknown',
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: { code: 'RATE_LIMITED', message: 'Limited' } },
    });
    proxyApp.get('/probe', limiter, (req, res) => {
      res.json({ ip: req.ip });
    });

    // Forged leftmost IPs rotate on every request, while real client IP (203.0.113.55) behind 2 hops stays constant
    for (const forged of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) {
      const r = await request(proxyApp)
        .get('/probe')
        .set('X-Forwarded-For', `${forged}, 203.0.113.55, 198.51.100.10`);
      expect(r.status).toBe(200);
      expect(r.body.ip).toBe('203.0.113.55');
    }

    const blocked = await request(proxyApp)
      .get('/probe')
      .set('X-Forwarded-For', '4.4.4.4, 203.0.113.55, 198.51.100.10');
    expect(blocked.status).toBe(429);

    const differentClient = await request(proxyApp)
      .get('/probe')
      .set('X-Forwarded-For', '4.4.4.4, 203.0.113.99, 198.51.100.10');
    expect(differentClient.status).toBe(200);
    expect(differentClient.body.ip).toBe('203.0.113.99');
  });

  it('serves /healthz, /readyz, /api/public/config, and enforces CSRF Origin against ALLOWED_ORIGINS', async () => {
    const app = createApp();

    const health = await request(app).get('/healthz');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok', database: 'connected' });
    expect(health.headers['cache-control']).toBe('no-store');
    expect(health.headers['content-security-policy']).toContain("default-src 'none'");

    const ready = await request(app).get('/readyz');
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe('ready');
    expect(ready.body.database).toBe('connected');

    const cfg = await request(app).get('/api/public/config');
    expect(cfg.status).toBe(200);
    expect(cfg.body).toEqual({
      maxUploadMb: env.MAX_UPLOAD_MB,
      demoMode: env.DEMO_MODE,
      aiProvider: 'none',
      aiEnabled: false,
      mailMode: env.MAIL_MODE,
      dataRetentionDays: env.DATA_RETENTION_DAYS,
      privacyContactEmail: env.PRIVACY_CONTACT_EMAIL,
      googleAuthEnabled: env.GOOGLE_AUTH_ENABLED,
      socketUrl: env.SOCKET_PUBLIC_URL,
    });

    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/auth/csrf');
    expect(csrfRes.status).toBe(200);

    const badOrigin = await agent
      .post('/api/auth/login')
      .set('Origin', 'https://evil-attacker.example')
      .set('x-csrf-token', csrfRes.body.csrfToken)
      .send({ email: cand1Email, password });
    expect(badOrigin.status).toBe(403);

    const goodOrigin = await agent
      .post('/api/auth/login')
      .set('Origin', env.ALLOWED_ORIGINS[0]!)
      .set('x-csrf-token', csrfRes.body.csrfToken)
      .send({ email: cand1Email, password });
    expect(goodOrigin.status).toBe(200);
  });

  it.each(['local', 'database'] as const)(
    'handles resume, photo, and account-deletion cleanup under UPLOAD_DRIVER=%s',
    async (driver) => {
      process.env.UPLOAD_DRIVER = driver;
      const app = createApp();

      const agent1 = request.agent(app);
      const csrf1 = (await agent1.get('/api/auth/csrf')).body.csrfToken as string;
      const login1 = await agent1
        .post('/api/auth/login')
        .set('x-csrf-token', csrf1)
        .send({ email: cand1Email, password });
      expect(login1.status).toBe(200);
      const token1 = login1.body.csrfToken as string;

      const agent2 = request.agent(app);
      const csrf2 = (await agent2.get('/api/auth/csrf')).body.csrfToken as string;
      const login2 = await agent2
        .post('/api/auth/login')
        .set('x-csrf-token', csrf2)
        .send({ email: cand2Email, password });
      expect(login2.status).toBe(200);

      // Upload resume
      const pdfBytes = makeMinimalPdf(`${driver}-${suffix}`);
      const upResume = await agent1
        .post('/api/me/resumes')
        .set('x-csrf-token', token1)
        .attach('file', pdfBytes, { filename: `cv-${driver}.pdf`, contentType: 'application/pdf' });
      expect(upResume.status).toBe(201);
      const resumeId = upResume.body.resume.id as string;

      // Authorized download -> 200
      const dlOwn = await agent1.get(`/api/me/resumes/${resumeId}/file`);
      expect(dlOwn.status).toBe(200);
      expect(Buffer.compare(Buffer.from(dlOwn.body), pdfBytes)).toBe(0);

      // Unauthorized downloads -> 401 and 404
      const dlAnon = await request(app).get(`/api/me/resumes/${resumeId}/file`);
      expect(dlAnon.status).toBe(401);
      const dlOther = await agent2.get(`/api/me/resumes/${resumeId}/file`);
      expect(dlOther.status).toBe(404);

      // Resume analysis reads file cleanly under both drivers
      const analyze = await agent1
        .post(`/api/me/resumes/${resumeId}/analysis`)
        .set('x-csrf-token', token1)
        .send({});
      expect(analyze.status).toBe(200);
      expect(analyze.body.analysis.disclaimer).toBe('Automated checklist, not a hiring decision');

      // Upload & download profile photo
      const pngBytes = await makeValidPng();
      const upPhoto = await agent1
        .post('/api/me/photo')
        .set('x-csrf-token', token1)
        .attach('file', pngBytes, { filename: 'avatar.png', contentType: 'image/png' });
      expect(upPhoto.status).toBe(201);
      const getPhoto = await agent1.get('/api/me/photo');
      expect(getPhoto.status).toBe(200);
      expect(getPhoto.headers['content-type']).toContain('image/webp');

      const dbResumeRow = await prisma.resume.findUnique({ where: { id: resumeId } });
      expect(dbResumeRow).toBeTruthy();

      if (driver === 'database') {
        const storedRow = await prisma.storedFile.findUnique({
          where: { storageKey: dbResumeRow!.storageKey },
        });
        expect(storedRow).toBeTruthy();
        expect(storedRow?.sizeBytes).toBe(pdfBytes.length);
      }

      // Clean up resume & photo
      const delPhoto = await agent1.delete('/api/me/photo').set('x-csrf-token', token1);
      expect(delPhoto.status).toBe(204);
      const delResume = await agent1.delete(`/api/me/resumes/${resumeId}`).set('x-csrf-token', token1);
      expect(delResume.status).toBe(204);

      if (driver === 'database') {
        const storedAfterDelete = await prisma.storedFile.findUnique({
          where: { storageKey: dbResumeRow!.storageKey },
        });
        expect(storedAfterDelete).toBeNull();
      }
    },
  );

  it('removes database-stored resume files on candidate account deletion', async () => {
    process.env.UPLOAD_DRIVER = 'database';
    const app = createApp();
    const deleteEmail = `prod-del-${suffix}@example.com`;
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const tempUser = await prisma.user.create({
      data: {
        email: deleteEmail,
        passwordHash: hash,
        fullName: 'Delete Me Candidate',
        roleCode: 'CANDIDATE',
        emailVerifiedAt: new Date(),
      },
    });

    const agent = request.agent(app);
    const csrf0 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const login = await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf0)
      .send({ email: deleteEmail, password });
    expect(login.status).toBe(200);
    const token = login.body.csrfToken as string;

    const up = await agent
      .post('/api/me/resumes')
      .set('x-csrf-token', token)
      .attach('file', makeMinimalPdf(`del-${suffix}`), {
        filename: 'delete-me.pdf',
        contentType: 'application/pdf',
      });
    expect(up.status).toBe(201);
    const resumeRow = await prisma.resume.findUnique({ where: { id: up.body.resume.id } });
    expect(resumeRow).toBeTruthy();

    const storedBefore = await prisma.storedFile.findUnique({
      where: { storageKey: resumeRow!.storageKey },
    });
    expect(storedBefore).toBeTruthy();

    const delAcc = await agent
      .post('/api/me/delete-account')
      .set('x-csrf-token', token)
      .send({ password, confirmation: 'DELETE MY ACCOUNT' });
    expect(delAcc.status).toBe(200);

    const storedAfter = await prisma.storedFile.findUnique({
      where: { storageKey: resumeRow!.storageKey },
    });
    expect(storedAfter).toBeNull();

    await prisma.resume.deleteMany({ where: { candidateId: tempUser.id } });
    await prisma.user.deleteMany({ where: { id: tempUser.id } });
  });
});

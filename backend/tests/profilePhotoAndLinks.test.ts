process.env.NODE_ENV = 'test';
import argon2 from 'argon2';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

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

describe('Profile photo, privacy, profile links, and saved jobs security', () => {
  const password = 'PhotoLinksTest!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  let jobAId = '';
  let closingSoonJobId = '';
  let draftJobId = '';
  let cand1Id = '';
  let appId = '';
  let resumeId = '';

  const emails = {
    hrA: `pl-hr-a-${suffix}@example.com`,
    hrB: `pl-hr-b-${suffix}@example.com`,
    cand1: `pl-cand-1-${suffix}@example.com`,
    cand2: `pl-cand-2-${suffix}@example.com`,
  };

  let hrAClient: Awaited<ReturnType<typeof loginAs>>;
  let hrBClient: Awaited<ReturnType<typeof loginAs>>;
  let cand1Client: Awaited<ReturnType<typeof loginAs>>;
  let cand2Client: Awaited<ReturnType<typeof loginAs>>;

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
        data: { name: `PL Co A ${suffix}`, slug: `pl-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `PL Co B ${suffix}`, slug: `pl-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [hrA, , cand1] = await Promise.all([
      prisma.user.create({
        data: { email: emails.hrA, passwordHash: hash, fullName: 'HR A', roleCode: 'HR', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'HR B', roleCode: 'HR', companyId: companyBId },
      }),
      prisma.user.create({
        data: {
          email: emails.cand1,
          passwordHash: hash,
          fullName: 'Photo Candidate',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: { city: 'Bengaluru', headline: 'Backend Engineer', yearsExperience: 4, skills: ['Node.js'] },
          },
        },
      }),
      prisma.user.create({
        data: { email: emails.cand2, passwordHash: hash, fullName: 'Other Candidate', roleCode: 'CANDIDATE', companyId: null },
      }),
    ]);
    cand1Id = cand1.id;

    const closingSoon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const [jobA, jobClosingSoon, draftJob] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrA.id,
          slug: `pl-job-a-${suffix}`,
          title: 'PL Backend Role',
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Backend role description text.',
          requirements: 'Node.js and PostgreSQL.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyBId,
          createdBy: hrA.id,
          slug: `pl-closing-${suffix}`,
          title: 'PL Closing Soon Role',
          department: 'Engineering',
          location: 'Remote',
          workMode: 'REMOTE',
          employmentType: 'FULL_TIME',
          description: 'Closing soon role description text.',
          requirements: 'TypeScript experience.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
          closingAt: closingSoon,
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrA.id,
          slug: `pl-draft-${suffix}`,
          title: 'PL Draft Role',
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          description: 'Draft role description text.',
          requirements: 'Requirements text.',
          status: 'DRAFT',
        },
      }),
    ]);
    jobAId = jobA.id;
    closingSoonJobId = jobClosingSoon.id;
    draftJobId = draftJob.id;

    hrAClient = await loginAs(emails.hrA, password);
    hrBClient = await loginAs(emails.hrB, password);
    cand1Client = await loginAs(emails.cand1, password);
    cand2Client = await loginAs(emails.cand2, password);

    const up = await cand1Client.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand1Client.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF'), {
        filename: 'pl-resume.pdf',
        contentType: 'application/pdf',
      });
    resumeId = up.body.resume.id as string;

    const appRes = await cand1Client.agent
      .post(`/api/me/jobs/${jobAId}/applications`)
      .set('x-csrf-token', cand1Client.csrf)
      .send({ resumeId });
    appId = appRes.body.application.id as string;
  });

  afterAll(async () => {
    await cand1Client.agent.delete('/api/me/photo').set('x-csrf-token', cand1Client.csrf).catch(() => undefined);
    await prisma.savedJob.deleteMany({ where: { candidateId: { in: [cand1Id] } } });
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.applicationStart.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.resume.deleteMany({ where: { candidateId: cand1Id } });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('validates photo upload (size/signature/EXIF stripping) and enforces consent & company isolation', async () => {
    // Reject renamed executable as jpg (415)
    const exeRes = await cand1Client.agent
      .post('/api/me/photo')
      .set('x-csrf-token', cand1Client.csrf)
      .attach('file', Buffer.from('MZ\x90\x00badbinary', 'binary'), {
        filename: 'evil.jpg',
        contentType: 'image/jpeg',
      });
    expect(exeRes.status).toBe(415);

    // Reject oversized (>2 MB) upload (413)
    const oversized = Buffer.alloc(2 * 1024 * 1024 + 50, 0x89);
    const bigRes = await cand1Client.agent
      .post('/api/me/photo')
      .set('x-csrf-token', cand1Client.csrf)
      .attach('file', oversized, {
        filename: 'too-big.png',
        contentType: 'image/png',
      });
    expect(bigRes.status).toBe(413);

    // Upload valid JPEG with EXIF data
    const sampleJpgWithExif = await sharp({
      create: { width: 320, height: 180, channels: 3, background: { r: 20, g: 100, b: 200 } },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Artist: 'EXIF_LOCATION_LEAK_TEST' } } })
      .toBuffer();

    const uploadRes = await cand1Client.agent
      .post('/api/me/photo')
      .set('x-csrf-token', cand1Client.csrf)
      .attach('file', sampleJpgWithExif, {
        filename: 'avatar.jpg',
        contentType: 'image/jpeg',
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.hasPhoto).toBe(true);
    expect(uploadRes.body.showPhotoToRecruiters).toBe(false);

    // Owner sees their own normalized 256x256 WebP without EXIF, private cache-control & nosniff
    const ownGet = await cand1Client.agent.get('/api/me/photo');
    expect(ownGet.status).toBe(200);
    expect(ownGet.headers['content-type']).toContain('image/webp');
    expect(ownGet.headers['cache-control']).toBe('private, no-store');
    expect(ownGet.headers['x-content-type-options']).toBe('nosniff');
    const servedMeta = await sharp(ownGet.body as Buffer).metadata();
    expect(servedMeta.format).toBe('webp');
    expect(servedMeta.width).toBe(256);
    expect(servedMeta.height).toBe(256);
    expect(servedMeta.exif).toBeUndefined();

    // Unauthenticated visitor & non-candidate roles on /me/photo
    expect((await request(app).get('/api/me/photo')).status).toBe(401);
    expect((await hrAClient.agent.get('/api/me/photo')).status).toBe(403);

    // Default consent is FALSE: own-company HR sees 404 on photo endpoint and photoUrl=null on detail
    const staffBeforeConsent = await hrAClient.agent.get(`/api/candidates/${cand1Id}/photo`);
    expect(staffBeforeConsent.status).toBe(404);
    const appDetailBefore = await hrAClient.agent.get(`/api/applications/${appId}`);
    expect(appDetailBefore.status).toBe(200);
    expect(appDetailBefore.body.application.candidate.photoUrl).toBeNull();

    // Enable consent: own-company HR sees photo (200), Company B HR gets 404, Candidate 2 gets 403
    const consentRes = await cand1Client.agent
      .patch('/api/me/photo-visibility')
      .set('x-csrf-token', cand1Client.csrf)
      .send({ showPhotoToRecruiters: true });
    expect(consentRes.status).toBe(200);

    const staffAfterConsent = await hrAClient.agent.get(`/api/candidates/${cand1Id}/photo`);
    expect(staffAfterConsent.status).toBe(200);
    expect(staffAfterConsent.headers['content-type']).toContain('image/webp');
    expect(staffAfterConsent.headers['cache-control']).toBe('private, no-store');

    const companyBStaffPhoto = await hrBClient.agent.get(`/api/candidates/${cand1Id}/photo`);
    expect(companyBStaffPhoto.status).toBe(404);
    const cand2StaffPhoto = await cand2Client.agent.get(`/api/candidates/${cand1Id}/photo`);
    expect(cand2StaffPhoto.status).toBe(403);

    // Delete photo removes access cleanly
    const delRes = await cand1Client.agent
      .delete('/api/me/photo')
      .set('x-csrf-token', cand1Client.csrf);
    expect(delRes.status).toBe(204);
    expect((await cand1Client.agent.get('/api/me/photo')).status).toBe(404);
  });

  it('validates profile links strictly, updates 8-item completion, and isolates saved jobs + next best step', async () => {
    // Reject bad URL schemes & wrong domain
    const badLinkRes = await cand1Client.agent
      .put('/api/me/profile')
      .set('x-csrf-token', cand1Client.csrf)
      .send({
        fullName: 'Photo Candidate',
        city: 'Bengaluru',
        headline: 'Backend Engineer',
        yearsExperience: 4,
        skills: ['Node.js'],
        githubUrl: 'javascript:alert(1)',
      });
    expect(badLinkRes.status).toBe(400);

    const wrongHostRes = await cand1Client.agent
      .put('/api/me/profile')
      .set('x-csrf-token', cand1Client.csrf)
      .send({
        fullName: 'Photo Candidate',
        city: 'Bengaluru',
        headline: 'Backend Engineer',
        yearsExperience: 4,
        skills: ['Node.js'],
        linkedinUrl: 'https://evil.example.com/in/attacker',
      });
    expect(wrongHostRes.status).toBe(400);

    // Accept valid HTTPS links and reflect in 8-item completion & HR applicant view
    const saveLinksRes = await cand1Client.agent
      .put('/api/me/profile')
      .set('x-csrf-token', cand1Client.csrf)
      .send({
        fullName: 'Photo Candidate',
        city: 'Bengaluru',
        headline: 'Backend Engineer',
        yearsExperience: 4,
        skills: ['Node.js'],
        githubUrl: 'https://github.com/photo-candidate',
        portfolioUrl: 'https://photocandidate.dev',
      });
    expect(saveLinksRes.status).toBe(200);
    // 7 of 8 complete (no photo currently): 88%
    expect(saveLinksRes.body.profile.profileStrength.completedCount).toBe(7);
    expect(saveLinksRes.body.profile.profileStrength.percent).toBe(88);

    const hrDetail = await hrAClient.agent.get(`/api/applications/${appId}`);
    expect(hrDetail.body.application.candidate.candidateProfile.githubUrl).toBe(
      'https://github.com/photo-candidate',
    );
    expect((await hrBClient.agent.get(`/api/applications/${appId}`)).status).toBe(404);

    // Saved jobs permissions & closing-soon nextBestStep
    expect((await request(app).get('/api/me/saved-jobs')).status).toBe(401);
    expect((await hrAClient.agent.get('/api/me/saved-jobs')).status).toBe(403);
    expect(
      (
        await cand1Client.agent
          .post(`/api/me/saved-jobs/${draftJobId}`)
          .set('x-csrf-token', cand1Client.csrf)
      ).status,
    ).toBe(404);

    const saveJobRes = await cand1Client.agent
      .post(`/api/me/saved-jobs/${closingSoonJobId}`)
      .set('x-csrf-token', cand1Client.csrf);
    expect(saveJobRes.status).toBe(201);

    const overviewRes = await cand1Client.agent.get('/api/me/overview');
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.nextBestStep.kind).toBe('SAVED_CLOSING_SOON');
    expect(overviewRes.body.profileCompletionPercent).toBe(88);

    const savedListRes = await cand1Client.agent.get('/api/me/saved-jobs');
    expect(savedListRes.status).toBe(200);
    expect(savedListRes.body.data).toHaveLength(1);

    // Other candidate has empty saved jobs list
    const cand2Saved = await cand2Client.agent.get('/api/me/saved-jobs');
    expect(cand2Saved.status).toBe(200);
    expect(cand2Saved.body.data).toHaveLength(0);

    // Delete saved job returns to Browse jobs
    const unsaveRes = await cand1Client.agent
      .delete(`/api/me/saved-jobs/${closingSoonJobId}`)
      .set('x-csrf-token', cand1Client.csrf);
    expect(unsaveRes.status).toBe(204);
    const overviewAfter = await cand1Client.agent.get('/api/me/overview');
    expect(overviewAfter.body.nextBestStep.kind).toBe('BROWSE_JOBS');
  });
});

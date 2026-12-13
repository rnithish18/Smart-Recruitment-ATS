process.env.NODE_ENV = 'test';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';
import { calculateHiringForecast } from '../src/services/analyticsService.js';

describe('Part 3 Level 4 Stage 2 (Talent Pool, Forecast, E-Signature, Assessments, References)', () => {
  const suffix = `p3-${Date.now()}`;
  const password = 'Part3Password!2026';
  const candEmail = `p3-cand-${suffix}@example.com`;
  const cand2Email = `p3-cand2-${suffix}@example.com`;
  const hrEmail = `p3-hr-${suffix}@example.com`;
  const otherHrEmail = `p3-hr-b-${suffix}@example.com`;

  let companyId = '';
  let otherCompanyId = '';
  let candId = '';
  let cand2Id = '';
  let hrId = '';
  let otherHrId = '';
  let jobId = '';
  let resumeId = '';
  let applicationId = '';
  let templateId = '';
  let offerId = '';

  beforeAll(async () => {
    for (const r of [
      { code: 'HR', label: 'HR Recruiter' },
      { code: 'CANDIDATE', label: 'Candidate' },
    ]) {
      await prisma.role.upsert({ where: { code: r.code }, update: {}, create: r });
    }

    const [companyA, companyB] = await Promise.all([
      prisma.company.create({
        data: {
          name: `Part3 Co A ${suffix}`,
          slug: `p3-co-a-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
      prisma.company.create({
        data: {
          name: `Part3 Co B ${suffix}`,
          slug: `p3-co-b-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
    ]);
    companyId = companyA.id;
    otherCompanyId = companyB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });

    const [c1, c2, hr, otherHr] = await Promise.all([
      prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hash,
          fullName: 'Part3 Candidate One',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12-v1',
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Distributed Systems Engineer',
              yearsExperience: 4,
              skills: ['TypeScript', 'PostgreSQL', 'Node.js'],
              showPhotoToRecruiters: false,
              talentPoolOptIn: false,
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: cand2Email,
          passwordHash: hash,
          fullName: 'Part3 Candidate Two',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12-v1',
          candidateProfile: {
            create: {
              city: 'Pune',
              headline: 'Frontend Engineer',
              yearsExperience: 2,
              skills: ['React', 'CSS'],
              showPhotoToRecruiters: false,
              talentPoolOptIn: false,
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: hrEmail,
          passwordHash: hash,
          fullName: 'Part3 HR User',
          roleCode: 'HR',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: otherHrEmail,
          passwordHash: hash,
          fullName: 'Part3 Other HR User',
          roleCode: 'HR',
          companyId: otherCompanyId,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    candId = c1.id;
    cand2Id = c2.id;
    hrId = hr.id;
    otherHrId = otherHr.id;

    const job = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `p3-role-${suffix}`,
        title: `Part3 Staff Engineer ${suffix}`,
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Architect reliable PostgreSQL and TypeScript services for enterprise hiring workflows.',
        requirements: '4+ years building full-stack TypeScript web platforms.',
        skills: ['TypeScript', 'PostgreSQL'],
        status: 'PUBLISHED',
        approvalStatus: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    jobId = job.id;

    const resume = await prisma.resume.create({
      data: {
        candidateId: candId,
        originalName: 'p3-cand1.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 312,
        sha256: crypto.createHash('sha256').update(`p3-${suffix}`).digest('hex'),
        storageKey: `local/p3-${suffix}.pdf`,
      },
    });
    resumeId = resume.id;

    const appRow = await prisma.application.create({
      data: {
        jobId,
        candidateId: candId,
        resumeId,
        status: 'OFFERED',
        coverNote: 'Looking forward to contributing.',
      },
    });
    applicationId = appRow.id;

    const tmpl = await prisma.offerTemplate.create({
      data: {
        companyId,
        createdBy: hrId,
        name: `P3 Template ${suffix}`,
        status: 'APPROVED',
        body: 'Welcome {{candidate_name}} to {{company_name}} as {{job_title}}.',
      },
    });
    templateId = tmpl.id;

    const offer = await prisma.offer.create({
      data: {
        applicationId,
        templateId,
        issuedBy: hrId,
        salary: 2200000,
        currency: 'INR',
        startDate: new Date(Date.now() + 21 * 86400_000),
        status: 'ISSUED',
        letterSnapshot: 'Offer snapshot for Part3 Candidate One',
        issuedAt: new Date(),
      },
    });
    offerId = offer.id;
  });

  afterAll(async () => {
    const companyIds = [companyId, otherCompanyId].filter(Boolean);
    const userIds = [candId, cand2Id, hrId, otherHrId].filter(Boolean);
    if (companyIds.length > 0) {
      await prisma.referenceRequest.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.assessmentSubmission.deleteMany({
        where: { assessment: { companyId: { in: companyIds } } },
      });
      await prisma.assessmentQuestion.deleteMany({
        where: { assessment: { companyId: { in: companyIds } } },
      });
      await prisma.assessment.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.talentPoolEntry.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.offerSignatureAudit.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.onboardingTask.deleteMany({
        where: { application: { job: { companyId: { in: companyIds } } } },
      });
      await prisma.offer.deleteMany({ where: { application: { job: { companyId: { in: companyIds } } } } });
      await prisma.offerTemplate.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.applicationStatusHistory.deleteMany({
        where: { application: { job: { companyId: { in: companyIds } } } },
      });
      await prisma.application.deleteMany({ where: { job: { companyId: { in: companyIds } } } });
      await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.notification.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.activityLog.deleteMany({ where: { companyId: { in: companyIds } } });
    }
    if (userIds.length > 0) {
      await prisma.inAppNotification.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.resume.deleteMany({ where: { candidateId: { in: [candId, cand2Id].filter(Boolean) } } });
      await prisma.candidateProfile.deleteMany({ where: { userId: { in: userIds } } });
    }
    await prisma.user.deleteMany({
      where: { email: { in: [candEmail, cand2Email, hrEmail, otherHrEmail] } },
    });
    if (companyIds.length > 0) {
      await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    }
    await pgPool.end();
  });

  async function loginAs(app: ReturnType<typeof createApp>, email: string) {
    const agent = request.agent(app);
    const csrf0 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const res = await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf0)
      .send({ email, password });
    expect(res.status).toBe(200);
    return { agent, csrf: res.body.csrfToken as string };
  }

  it('computes honest hiring forecast only when sufficient history exists', async () => {
    const insufficient = calculateHiringForecast({
      weeksOfHistory: 2,
      applicationsObserved: 4,
      cohortTotal: 4,
      hiredCount: 0,
      hireSampleSize: 0,
      openingsCount: 2,
      activePipelineCount: 3,
      pendingOffers: 0,
      acceptedOffers: 0,
      declinedOffers: 0,
    });
    expect(insufficient.hasEnoughData).toBe(false);
    expect(insufficient.reason).toBe('Not enough data');
    expect(insufficient.projectedHiresNext30Days).toBeNull();
    expect(insufficient.estimatedWeeksToFillOpenings).toBeNull();

    const enough = calculateHiringForecast({
      weeksOfHistory: 4,
      applicationsObserved: 20,
      cohortTotal: 20,
      hiredCount: 4,
      hireSampleSize: 4,
      openingsCount: 3,
      activePipelineCount: 6,
      pendingOffers: 2,
      acceptedOffers: 3,
      declinedOffers: 1,
    });
    expect(enough.hasEnoughData).toBe(true);
    expect(enough.weeklyApplicationRate).toBe(5);
    expect(enough.projectedHiresNext30Days).toBeGreaterThan(0);
    expect(enough.estimatedWeeksToFillOpenings).toBeGreaterThan(0);

    const app = createApp();
    const { agent: hrAgent } = await loginAs(app, hrEmail);
    const forecastRes = await hrAgent.get('/api/analytics/forecast');
    expect(forecastRes.status).toBe(200);
    expect(forecastRes.body.hiringForecast.hasEnoughData).toBe(false);
    expect(forecastRes.body.hiringForecast.reason).toBe('Not enough data');
  });

  it('allows HR to save only opted-in candidates in Talent Pool without ranking/scores and enforces isolation', async () => {
    const app = createApp();
    const { agent: cAgent, csrf: cCsrf } = await loginAs(app, candEmail);
    const { agent: hrAgent, csrf: hrCsrf } = await loginAs(app, hrEmail);
    const { agent: otherAgent } = await loginAs(app, otherHrEmail);

    // Un-opted candidates cannot be saved or discovered
    const discoverBefore = await hrAgent.get('/api/talent-pool/candidates');
    expect(discoverBefore.status).toBe(200);
    expect(
      discoverBefore.body.data.some((c: { candidateId: string }) => c.candidateId === candId),
    ).toBe(false);

    const forbiddenSave = await hrAgent
      .post('/api/talent-pool')
      .set('x-csrf-token', hrCsrf)
      .send({ candidateId: candId, tags: ['Backend'] });
    expect(forbiddenSave.status).toBe(409);

    // Candidate opts into talent pool discovery
    const optRes = await cAgent
      .patch('/api/me/talent-pool-opt-in')
      .set('x-csrf-token', cCsrf)
      .send({ talentPoolOptIn: true });
    expect(optRes.status).toBe(200);
    expect(optRes.body.talentPoolOptIn).toBe(true);

    const discoverAfter = await hrAgent.get(`/api/talent-pool/candidates?q=${encodeURIComponent('Part3 Candidate One')}`);
    expect(discoverAfter.status).toBe(200);
    const candRow = discoverAfter.body.data.find(
      (c: { candidateId: string }) => c.candidateId === candId,
    );
    expect(candRow).toBeTruthy();
    expect(candRow.photoUrl).toBeNull(); // Photo remains hidden unless explicitly enabled
    expect(JSON.stringify(candRow)).not.toMatch(/score|rank/i);

    // Save candidate in company pool
    const saved = await hrAgent
      .post('/api/talent-pool')
      .set('x-csrf-token', hrCsrf)
      .send({ candidateId: candId, tags: ['Backend', 'PostgreSQL'], notes: 'Solid distributed design skills.' });
    expect(saved.status).toBe(201);
    const entryId = saved.body.entry.id as string;

    const listPool = await hrAgent.get('/api/talent-pool');
    expect(listPool.status).toBe(200);
    expect(listPool.body.data.some((e: { id: string }) => e.id === entryId)).toBe(true);
    expect(JSON.stringify(listPool.body)).not.toMatch(/score|rank/i);

    // Other company sees empty pool and gets 404 deleting Company A's entry
    const otherPool = await otherAgent.get('/api/talent-pool');
    expect(otherPool.body.data).toEqual([]);
    const otherCsrf = (await otherAgent.get('/api/auth/csrf')).body.csrfToken as string;
    const crossDelete = await otherAgent
      .delete(`/api/talent-pool/${entryId}`)
      .set('x-csrf-token', otherCsrf);
    expect(crossDelete.status).toBe(404);

    // Candidate opts back out -> hidden immediately from saved & discover lists
    await cAgent
      .patch('/api/me/talent-pool-opt-in')
      .set('x-csrf-token', cCsrf)
      .send({ talentPoolOptIn: false });
    const afterOptOut = await hrAgent.get('/api/talent-pool');
    expect(afterOptOut.body.data.some((e: { id: string }) => e.id === entryId)).toBe(false);

    // Cleanly delete entry
    const delRes = await hrAgent
      .delete(`/api/talent-pool/${entryId}`)
      .set('x-csrf-token', hrCsrf);
    expect(delRes.status).toBe(200);
  });

  it('requires typed offer e-signature with timestamp, audit trail, and non-legal-validity notice', async () => {
    const app = createApp();
    const { agent: cAgent, csrf: cCsrf } = await loginAs(app, candEmail);
    const { agent: hrAgent } = await loginAs(app, hrEmail);

    const missingSig = await cAgent
      .post(`/api/me/offers/${offerId}/accept`)
      .set('x-csrf-token', cCsrf)
      .send({});
    expect(missingSig.status).toBe(400);

    const acceptRes = await cAgent
      .post(`/api/me/offers/${offerId}/accept`)
      .set('x-csrf-token', cCsrf)
      .send({ typedName: 'Part3 Candidate One', acknowledged: true });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.offer.status).toBe('ACCEPTED');
    expect(acceptRes.body.offer.signedByName).toBe('Part3 Candidate One');
    expect(acceptRes.body.offer.signedAt).toBeTruthy();
    expect(acceptRes.body.offer.signatureStatement).toContain('No claim of legal validity');

    const hrOfferDetail = await hrAgent.get(`/api/offers/${offerId}`);
    expect(hrOfferDetail.status).toBe(200);
    expect(hrOfferDetail.body.offer.signatureAudits.length).toBe(1);
    expect(hrOfferDetail.body.offer.signatureAudits[0].typedName).toBe('Part3 Candidate One');
    expect(hrOfferDetail.body.offer.signatureAudits[0].statement).toContain('No claim of legal validity');
  });

  it('creates MCQ assessments by HR, hides keys from candidates, scores deterministically, and prevents resubmits', async () => {
    const app = createApp();
    const { agent: hrAgent, csrf: hrCsrf } = await loginAs(app, hrEmail);
    const { agent: c2Agent, csrf: c2Csrf } = await loginAs(app, cand2Email);

    const createRes = await hrAgent
      .post('/api/assessments')
      .set('x-csrf-token', hrCsrf)
      .send({
        title: 'PostgreSQL Indexing Check',
        description: 'Verify core indexing knowledge.',
        jobId,
        isPublished: true,
        questions: [
          {
            prompt: 'Which index guarantees column uniqueness across rows?',
            options: ['GIN index', 'UNIQUE B-tree index', 'BRIN index'],
            correctOptionIndex: 1,
            points: 2,
          },
          {
            prompt: 'Which command checks pending Prisma migrations in deploy?',
            options: ['prisma migrate deploy', 'prisma db pull', 'prisma format'],
            correctOptionIndex: 0,
            points: 1,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    const assessmentId = createRes.body.assessment.id as string;

    // Candidate sees questions without correctOptionIndex
    const candList = await c2Agent.get('/api/me/assessments');
    expect(candList.status).toBe(200);
    const row = candList.body.data.find((a: { id: string }) => a.id === assessmentId);
    expect(row).toBeTruthy();
    expect(row.questions[0].correctOptionIndex).toBeUndefined();

    // Candidate submits one right (2pt) and one wrong -> 2/3 (67%)
    const submitRes = await c2Agent
      .post(`/api/me/assessments/${assessmentId}/submit`)
      .set('x-csrf-token', c2Csrf)
      .send({ answers: [1, 2] });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.submission.scorePoints).toBe(2);
    expect(submitRes.body.submission.maxPoints).toBe(3);
    expect(submitRes.body.submission.percentage).toBe(67);

    // Duplicate submission blocked
    const dupRes = await c2Agent
      .post(`/api/me/assessments/${assessmentId}/submit`)
      .set('x-csrf-token', c2Csrf)
      .send({ answers: [1, 0] });
    expect(dupRes.status).toBe(409);

    // HR sees submission score without cross-candidate ranking
    const hrList = await hrAgent.get('/api/assessments');
    expect(hrList.status).toBe(200);
    const hrAssessment = hrList.body.data.find((a: { id: string }) => a.id === assessmentId);
    expect(hrAssessment.submissions[0].scorePoints).toBe(2);
    expect(JSON.stringify(hrAssessment.submissions)).not.toMatch(/rank/i);
  });

  it('runs expiring reference request workflow with referee consent and blocks expired/cancelled links', async () => {
    const app = createApp();
    const { agent: hrAgent, csrf: hrCsrf } = await loginAs(app, hrEmail);
    const { agent: otherAgent } = await loginAs(app, otherHrEmail);

    const createReq = await hrAgent
      .post(`/api/applications/${applicationId}/reference-requests`)
      .set('x-csrf-token', hrCsrf)
      .send({
        refereeName: 'Kiran Deshmukh',
        refereeEmail: 'kiran.ref@example.org',
        relationship: 'Tech Lead',
        expiresInDays: 7,
      });
    expect(createReq.status).toBe(201);
    const shareUrl = createReq.body.shareUrl as string;
    const reqId = createReq.body.request.id as string;
    const rawToken = shareUrl.split('/reference/')[1]!;

    // Stored hashed in database
    const dbReq = await prisma.referenceRequest.findUnique({ where: { id: reqId } });
    expect(dbReq?.tokenHash).not.toBe(rawToken);

    // Other company HR gets 404
    const crossApps = await otherAgent.get(`/api/applications/${applicationId}/reference-requests`);
    expect(crossApps.status).toBe(404);

    // Public referee fetches prompt and requires consentConfirmed=true
    const pubAgent = request.agent(app);
    const pubCsrf = (await pubAgent.get('/api/auth/csrf')).body.csrfToken as string;

    const promptRes = await pubAgent.get(`/api/public/references/${rawToken}`);
    expect(promptRes.status).toBe(200);
    expect(promptRes.body.reference.status).toBe('PENDING');

    const noConsent = await pubAgent
      .post(`/api/public/references/${rawToken}`)
      .set('x-csrf-token', pubCsrf)
      .send({ feedbackText: 'Strong engineer who owns production incidents calmly.', consentConfirmed: false });
    expect(noConsent.status).toBe(400);

    const submitOk = await pubAgent
      .post(`/api/public/references/${rawToken}`)
      .set('x-csrf-token', pubCsrf)
      .send({ feedbackText: 'Strong engineer who owns production incidents calmly.', consentConfirmed: true });
    expect(submitOk.status).toBe(200);
    expect(submitOk.body.submitted).toBe(true);

    // Duplicate response blocked
    const dupResp = await pubAgent
      .post(`/api/public/references/${rawToken}`)
      .set('x-csrf-token', pubCsrf)
      .send({ feedbackText: 'Duplicate attempt text here.', consentConfirmed: true });
    expect(dupResp.status).toBe(409);

    // HR creates another request and tests expiration + cancellation (410 Gone)
    const expReq = await hrAgent
      .post(`/api/applications/${applicationId}/reference-requests`)
      .set('x-csrf-token', hrCsrf)
      .send({
        refereeName: 'Expired Referee',
        refereeEmail: 'expired.ref@example.org',
        relationship: 'Peer',
        expiresInDays: 1,
      });
    const expToken = (expReq.body.shareUrl as string).split('/reference/')[1]!;
    await prisma.referenceRequest.update({
      where: { id: expReq.body.request.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expGet = await request(app).get(`/api/public/references/${expToken}`);
    expect(expGet.status).toBe(410);

    const cancelReq = await hrAgent
      .post(`/api/applications/${applicationId}/reference-requests`)
      .set('x-csrf-token', hrCsrf)
      .send({
        refereeName: 'Cancel Referee',
        refereeEmail: 'cancel.ref@example.org',
        relationship: 'Peer',
        expiresInDays: 5,
      });
    const cancelToken = (cancelReq.body.shareUrl as string).split('/reference/')[1]!;
    const doCancel = await hrAgent
      .post(`/api/reference-requests/${cancelReq.body.request.id}/cancel`)
      .set('x-csrf-token', hrCsrf)
      .send({});
    expect(doCancel.status).toBe(200);
    expect((await request(app).get(`/api/public/references/${cancelToken}`)).status).toBe(410);
  });
});

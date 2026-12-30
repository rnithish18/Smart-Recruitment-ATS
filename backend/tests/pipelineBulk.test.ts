import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';

const app = createApp();
const suffix = `bulk-${Date.now()}`;
const password = 'TestPassword!123';

async function loginAs(email: string) {
  const agent = request.agent(app);
  const csrf0 = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrf0)
    .send({ email, password });
  expect(res.status).toBe(200);
  return { agent, csrf: res.body.csrfToken as string };
}

describe('HR Pipeline Safe Bulk Actions API', () => {
  let companyAId = '';
  let companyBId = '';
  let hrAId = '';
  let hrBId = '';
  let cand1Id = '';
  let cand2Id = '';
  let cand3Id = '';
  let jobAId = '';
  let jobBId = '';
  let appAppliedId = '';
  let appScreeningId = '';
  let appInterviewNoFeedbackId = '';
  let appOtherCompanyId = '';

  const emails = {
    hrA: `bulk-hr-a-${suffix}@example.com`,
    hrB: `bulk-hr-b-${suffix}@example.com`,
    cand1: `bulk-cand1-${suffix}@example.com`,
    cand2: `bulk-cand2-${suffix}@example.com`,
    cand3: `bulk-cand3-${suffix}@example.com`,
  };

  beforeAll(async () => {
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [coA, coB] = await Promise.all([
      prisma.company.create({
        data: {
          name: `Bulk Co A ${suffix}`,
          slug: `bulk-co-a-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
      prisma.company.create({
        data: {
          name: `Bulk Co B ${suffix}`,
          slug: `bulk-co-b-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          verificationStatus: 'VERIFIED',
        },
      }),
    ]);
    companyAId = coA.id;
    companyBId = coB.id;

    const [hrA, hrB, cand1, cand2, cand3] = await Promise.all([
      prisma.user.create({
        data: {
          email: emails.hrA,
          passwordHash: hash,
          fullName: 'Bulk HR A',
          roleCode: 'HR',
          companyId: companyAId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.hrB,
          passwordHash: hash,
          fullName: 'Bulk HR B',
          roleCode: 'HR',
          companyId: companyBId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.cand1,
          passwordHash: hash,
          fullName: 'Bulk Candidate One',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.cand2,
          passwordHash: hash,
          fullName: 'Bulk Candidate Two',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: emails.cand3,
          passwordHash: hash,
          fullName: 'Bulk Candidate Three',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);
    hrAId = hrA.id;
    hrBId = hrB.id;
    cand1Id = cand1.id;
    cand2Id = cand2.id;
    cand3Id = cand3.id;

    const [jobA, jobB] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrAId,
          slug: `bulk-job-a-${suffix}`,
          title: 'Systems Engineer Bulk A',
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Build reliable backend pipelines.',
          requirements: 'TypeScript',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyBId,
          createdBy: hrBId,
          slug: `bulk-job-b-${suffix}`,
          title: 'Secret Job Bulk B',
          department: 'Operations',
          location: 'Pune',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          description: 'Company B role.',
          requirements: 'Ops',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
        },
      }),
    ]);
    jobAId = jobA.id;
    jobBId = jobB.id;

    const [r1, r2, r3] = await Promise.all([
      prisma.resume.create({
        data: {
          candidateId: cand1Id,
          storageKey: `bulk-r1-${suffix}.pdf`,
          originalName: 'r1.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: '1'.repeat(64),
        },
      }),
      prisma.resume.create({
        data: {
          candidateId: cand2Id,
          storageKey: `bulk-r2-${suffix}.pdf`,
          originalName: 'r2.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: '2'.repeat(64),
        },
      }),
      prisma.resume.create({
        data: {
          candidateId: cand3Id,
          storageKey: `bulk-r3-${suffix}.pdf`,
          originalName: 'r3.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: '3'.repeat(64),
        },
      }),
    ]);

    const [a1, a2, a3, aOther] = await Promise.all([
      prisma.application.create({
        data: {
          jobId: jobAId,
          candidateId: cand1Id,
          resumeId: r1.id,
          status: 'APPLIED',
          version: 1,
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobAId,
          candidateId: cand2Id,
          resumeId: r2.id,
          status: 'SCREENING',
          version: 2,
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobAId,
          candidateId: cand3Id,
          resumeId: r3.id,
          status: 'INTERVIEW',
          version: 3,
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobBId,
          candidateId: cand1Id,
          resumeId: r1.id,
          status: 'APPLIED',
          version: 1,
        },
      }),
    ]);

    appAppliedId = a1.id;
    appScreeningId = a2.id;
    appInterviewNoFeedbackId = a3.id;
    appOtherCompanyId = aOther.id;
  });

  afterAll(async () => {
    await prisma.inAppNotification.deleteMany({
      where: { userId: { in: [cand1Id, cand2Id, cand3Id, hrAId, hrBId].filter(Boolean) } },
    });
    await prisma.activityLog.deleteMany({
      where: { companyId: { in: [companyAId, companyBId].filter(Boolean) } },
    });
    await prisma.applicationStatusHistory.deleteMany({
      where: {
        applicationId: {
          in: [appAppliedId, appScreeningId, appInterviewNoFeedbackId, appOtherCompanyId].filter(
            Boolean,
          ),
        },
      },
    });
    await prisma.application.deleteMany({
      where: {
        id: {
          in: [appAppliedId, appScreeningId, appInterviewNoFeedbackId, appOtherCompanyId].filter(
            Boolean,
          ),
        },
      },
    });
    await prisma.resume.deleteMany({
      where: { candidateId: { in: [cand1Id, cand2Id, cand3Id].filter(Boolean) } },
    });
    await prisma.job.deleteMany({
      where: { id: { in: [jobAId, jobBId].filter(Boolean) } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [hrAId, hrBId, cand1Id, cand2Id, cand3Id].filter(Boolean) } },
    });
    await prisma.company.deleteMany({
      where: { id: { in: [companyAId, companyBId].filter(Boolean) } },
    });
  });

  it('blocks unauthenticated, candidate, REJECTED bulk attempts, and cross-company IDs with 404', async () => {
    const anonAgent = request.agent(app);
    const anonCsrf = (await anonAgent.get('/api/auth/csrf')).body.csrfToken as string;
    const anonRes = await anonAgent
      .post('/api/applications/bulk')
      .set('x-csrf-token', anonCsrf)
      .send({
        action: 'MOVE_STAGE',
        toStatus: 'SCREENING',
        items: [{ applicationId: appAppliedId, version: 1 }],
      });
    expect(anonRes.status).toBe(401);

    const cand = await loginAs(emails.cand1);
    const candRes = await cand.agent
      .post('/api/applications/bulk')
      .set('x-csrf-token', cand.csrf)
      .send({
        action: 'ADD_TAG',
        tag: 'Reviewed',
        items: [{ applicationId: appAppliedId }],
      });
    expect(candRes.status).toBe(403);

    const hrA = await loginAs(emails.hrA);
    const rejectRes = await hrA.agent
      .post('/api/applications/bulk')
      .set('x-csrf-token', hrA.csrf)
      .send({
        action: 'MOVE_STAGE',
        toStatus: 'REJECTED',
        items: [{ applicationId: appAppliedId, version: 1 }],
      });
    expect(rejectRes.status).toBe(400);

    // Mixing another company's application ID rejects the entire batch with 404 without mutating own record
    const crossRes = await hrA.agent
      .post('/api/applications/bulk')
      .set('x-csrf-token', hrA.csrf)
      .send({
        action: 'MOVE_STAGE',
        toStatus: 'SCREENING',
        items: [
          { applicationId: appAppliedId, version: 1 },
          { applicationId: appOtherCompanyId, version: 1 },
        ],
      });
    expect(crossRes.status).toBe(404);

    const stillApplied = await prisma.application.findUniqueOrThrow({ where: { id: appAppliedId } });
    expect(stillApplied.status).toBe('APPLIED');
  });

  it('runs MOVE_STAGE with per-item stage rules, optimistic locks, and writes an audit log entry', async () => {
    const hrA = await loginAs(emails.hrA);

    // Move appApplied -> SCREENING (ok), appScreening -> SCREENING (skipped: already), appInterviewNoFeedback -> SCREENING (skipped: invalid transition)
    const moveRes = await hrA.agent
      .post('/api/applications/bulk')
      .set('x-csrf-token', hrA.csrf)
      .send({
        action: 'MOVE_STAGE',
        toStatus: 'SCREENING',
        note: 'Batch initial screening review',
        items: [
          { applicationId: appAppliedId, version: 1 },
          { applicationId: appScreeningId, version: 2 },
          { applicationId: appInterviewNoFeedbackId, version: 3 },
        ],
      });

    expect(moveRes.status).toBe(200);
    expect(moveRes.body.summary).toEqual({
      requested: 3,
      succeeded: 1,
      skipped: 2,
      failed: 0,
    });
    expect(moveRes.body.results).toHaveLength(3);
    expect(moveRes.body.results[0]).toMatchObject({
      applicationId: appAppliedId,
      outcome: 'succeeded',
      fromStatus: 'APPLIED',
      toStatus: 'SCREENING',
    });
    expect(moveRes.body.results[1].outcome).toBe('skipped');
    expect(moveRes.body.results[2].outcome).toBe('skipped');

    // Attempt moving appInterviewNoFeedback -> SELECTED without interview feedback -> must fail per-item with existing rule!
    const selectRes = await hrA.agent
      .post('/api/applications/bulk')
      .set('x-csrf-token', hrA.csrf)
      .send({
        action: 'MOVE_STAGE',
        toStatus: 'SELECTED',
        items: [
          { applicationId: appInterviewNoFeedbackId, version: 3 },
          // Also pass stale version on appAppliedId (now version 2)
          { applicationId: appAppliedId, version: 1 },
        ],
      });
    expect(selectRes.status).toBe(200);
    expect(selectRes.body.summary).toEqual({
      requested: 2,
      succeeded: 0,
      skipped: 1,
      failed: 1,
    });
    expect(selectRes.body.results[0].outcome).toBe('failed');
    expect(selectRes.body.results[0].reason).toContain('interview');
    expect(selectRes.body.results[1].outcome).toBe('skipped');

    const auditLogs = await prisma.activityLog.findMany({
      where: { companyId: companyAId, action: 'APPLICATION_BULK_STAGE_MOVED' },
      orderBy: { createdAt: 'desc' },
    });
    expect(auditLogs.length).toBeGreaterThanOrEqual(2);
    const details = auditLogs[1].details as Record<string, unknown>;
    expect(details.succeededCount).toBe(1);
    expect(details.requestedCount).toBe(3);
    expect(details).not.toHaveProperty('note');
  });

  it('adds internal tags safely, deduplicates, filters by tag, writes audit log, and hides tags from candidates', async () => {
    const hrA = await loginAs(emails.hrA);

    const tagRes = await hrA.agent
      .post('/api/applications/bulk')
      .set('x-csrf-token', hrA.csrf)
      .send({
        action: 'ADD_TAG',
        tag: 'Backend team',
        items: [
          { applicationId: appAppliedId },
          { applicationId: appScreeningId },
        ],
      });

    expect(tagRes.status).toBe(200);
    expect(tagRes.body.summary).toEqual({
      requested: 2,
      succeeded: 2,
      skipped: 0,
      failed: 0,
    });

    // Re-running with different casing skips cleanly without duplicating tag
    const dupTagRes = await hrA.agent
      .post('/api/applications/bulk')
      .set('x-csrf-token', hrA.csrf)
      .send({
        action: 'ADD_TAG',
        tag: 'backend team',
        items: [{ applicationId: appAppliedId }],
      });
    expect(dupTagRes.status).toBe(200);
    expect(dupTagRes.body.summary).toEqual({
      requested: 1,
      succeeded: 0,
      skipped: 1,
      failed: 0,
    });

    // Filter pipeline applications by tag
    const filteredList = await hrA.agent.get('/api/applications?tag=Backend%20team');
    expect(filteredList.status).toBe(200);
    expect(filteredList.body.data).toHaveLength(2);
    expect(filteredList.body.data[0].tags).toContain('Backend team');

    // Candidate detail never exposes internal HR tags
    const cand1 = await loginAs(emails.cand1);
    const candAppRes = await cand1.agent.get(`/api/me/applications/${appAppliedId}`);
    expect(candAppRes.status).toBe(200);
    expect(candAppRes.body.application).not.toHaveProperty('tags');

    const auditLogs = await prisma.activityLog.findMany({
      where: { companyId: companyAId, action: 'APPLICATION_BULK_TAG_ADDED' },
      orderBy: { createdAt: 'asc' },
    });
    expect(auditLogs).toHaveLength(2);
    expect((auditLogs[0].details as Record<string, unknown>).tag).toBe('Backend team');
    expect((auditLogs[0].details as Record<string, unknown>).succeededCount).toBe(2);
    expect((auditLogs[1].details as Record<string, unknown>).tag).toBe('backend team');
    expect((auditLogs[1].details as Record<string, unknown>).skippedCount).toBe(1);
  });
});

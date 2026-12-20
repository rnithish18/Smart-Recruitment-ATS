process.env.NODE_ENV = 'test';
import { Writable } from 'node:stream';
import argon2 from 'argon2';
import pino from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { LOG_REDACT_PATHS } from '../src/config/logger.js';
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

const FORBIDDEN_METRIC_KEY_PATTERN =
  /^(total|totalScore|totalRating|sum|average|averageScore|averageRating|avg|mean|rank|ranking|percentile|pass|fail|passed|passFail|recommendation|recommended|overallRating|scoreSummary)$/i;

function findForbiddenKeys(value: unknown, trail = ''): string[] {
  const hits: string[] = [];
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      hits.push(...findForbiddenKeys(item, `${trail}[${idx}]`));
    });
    return hits;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const nextTrail = trail ? `${trail}.${k}` : k;
      if (FORBIDDEN_METRIC_KEY_PATTERN.test(k)) {
        hits.push(nextTrail);
      }
      hits.push(...findForbiddenKeys(v, nextTrail));
    }
  }
  return hits;
}

describe('Interview Scorecards & Job Rubrics API', () => {
  const password = 'ScorecardPass!2026';
  const suffix = Date.now();

  let companyAId = '';
  let companyBId = '';
  let adminAId = '';
  let hrA1Id = '';
  let hrA2Id = '';
  let hrBId = '';
  let cand1Id = '';
  let candDeleteId = '';
  let jobAId = '';
  let jobRetId = '';
  let jobArchivedId = '';
  let app1Id = '';
  let appClosedRetentionId = '';
  let appDeleteId = '';
  let interviewScheduledId = '';
  let interviewCompletedId = '';
  let interviewRetentionId = '';
  let interviewDeleteId = '';

  const emails = {
    adminA: `sc-admin-a-${suffix}@example.com`,
    hrA1: `sc-hr-a1-${suffix}@example.com`,
    hrA2: `sc-hr-a2-${suffix}@example.com`,
    hrB: `sc-hr-b-${suffix}@example.com`,
    cand1: `sc-cand1-${suffix}@example.com`,
    candDelete: `sc-cand-del-${suffix}@example.com`,
  };

  let adminAClient: { agent: ReturnType<typeof request.agent>; csrf: string };
  let hrA1Client: { agent: ReturnType<typeof request.agent>; csrf: string };
  let hrA2Client: { agent: ReturnType<typeof request.agent>; csrf: string };
  let hrBClient: { agent: ReturnType<typeof request.agent>; csrf: string };
  let cand1Client: { agent: ReturnType<typeof request.agent>; csrf: string };
  let candDeleteClient: { agent: ReturnType<typeof request.agent>; csrf: string };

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
        data: {
          name: `Scorecard Co A ${suffix}`,
          slug: `sc-co-a-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
          dataRetentionDays: 90,
        },
      }),
      prisma.company.create({
        data: {
          name: `Scorecard Co B ${suffix}`,
          slug: `sc-co-b-${suffix}`,
          timeZone: 'Asia/Kolkata',
          currency: 'INR',
        },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [adminA, hrA1, hrA2, hrB, c1, cDel] = await Promise.all([
      prisma.user.create({
        data: { email: emails.adminA, passwordHash: hash, fullName: 'Admin A', roleCode: 'ADMIN', companyId: companyAId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.hrA1, passwordHash: hash, fullName: 'Interviewer One', roleCode: 'HR', companyId: companyAId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.hrA2, passwordHash: hash, fullName: 'Interviewer Two', roleCode: 'HR', companyId: companyAId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'Foreign HR', roleCode: 'HR', companyId: companyBId, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.cand1, passwordHash: hash, fullName: 'Cand Active', roleCode: 'CANDIDATE', companyId: null, emailVerifiedAt: new Date() },
      }),
      prisma.user.create({
        data: { email: emails.candDelete, passwordHash: hash, fullName: 'Cand Delete', roleCode: 'CANDIDATE', companyId: null, emailVerifiedAt: new Date() },
      }),
    ]);
    adminAId = adminA.id;
    hrA1Id = hrA1.id;
    hrA2Id = hrA2.id;
    hrBId = hrB.id;
    cand1Id = c1.id;
    candDeleteId = cDel.id;

    const oldDate = new Date(Date.now() - 120 * 86_400_000);
    const [jobA, jobRet, jobArc] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrA1Id,
          slug: `sc-job-a-${suffix}`,
          title: 'Staff Systems Engineer',
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Build distributed services and clean schemas.',
          requirements: 'Node.js, PostgreSQL, TypeScript.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrA1Id,
          slug: `sc-job-ret-${suffix}`,
          title: 'Closed Retention Role',
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Role used for retention cleanup scorecard test.',
          requirements: 'PostgreSQL',
          status: 'CLOSED',
          closedAt: oldDate,
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrA1Id,
          slug: `sc-job-arc-${suffix}`,
          title: 'Archived Role',
          department: 'Engineering',
          location: 'Remote',
          workMode: 'REMOTE',
          employmentType: 'FULL_TIME',
          description: 'Archived engineering role for lock tests.',
          requirements: 'TypeScript',
          status: 'ARCHIVED',
          archivedAt: new Date(),
        },
      }),
    ]);
    jobAId = jobA.id;
    jobRetId = jobRet.id;
    jobArchivedId = jobArc.id;

    const [r1, rDel] = await Promise.all([
      prisma.resume.create({
        data: {
          candidateId: cand1Id,
          storageKey: `sc-r1-${suffix}.pdf`,
          originalName: 'c1.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1200,
          sha256: 'c'.repeat(64),
        },
      }),
      prisma.resume.create({
        data: {
          candidateId: candDeleteId,
          storageKey: `sc-rdel-${suffix}.pdf`,
          originalName: 'cdel.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1200,
          sha256: 'd'.repeat(64),
        },
      }),
    ]);

    const [a1, aRet, aDel] = await Promise.all([
      prisma.application.create({
        data: {
          jobId: jobAId,
          candidateId: cand1Id,
          resumeId: r1.id,
          status: 'INTERVIEW',
          version: 1,
          history: { create: [{ toStatus: 'INTERVIEW', actor: { connect: { id: hrA1Id } } }] },
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobRetId,
          candidateId: cand1Id,
          resumeId: r1.id,
          status: 'REJECTED',
          rejectionReasonCode: 'EXPERIENCE_GAP',
          updatedAt: oldDate,
          statusChangedAt: oldDate,
          submittedAt: oldDate,
          history: { create: [{ toStatus: 'REJECTED', actor: { connect: { id: hrA1Id } } }] },
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobAId,
          candidateId: candDeleteId,
          resumeId: rDel.id,
          status: 'INTERVIEW',
          version: 1,
          history: { create: [{ toStatus: 'INTERVIEW', actor: { connect: { id: hrA1Id } } }] },
        },
      }),
    ]);
    app1Id = a1.id;
    appClosedRetentionId = aRet.id;
    appDeleteId = aDel.id;

    // Manually age closed retention application updatedAt past 90-day cutoff
    await prisma.$executeRaw`UPDATE applications SET updated_at = ${oldDate} WHERE id = ${appClosedRetentionId}::uuid`;

    const pastStart = new Date(Date.now() - 7200_000);
    const pastEnd = new Date(Date.now() - 3600_000);
    const futureStart = new Date(Date.now() + 86_400_000);
    const futureEnd = new Date(futureStart.getTime() + 3600_000);

    const [ivSched, ivComp, ivRet, ivDel] = await Promise.all([
      prisma.interview.create({
        data: {
          applicationId: app1Id,
          title: 'Upcoming Screen',
          type: 'VIDEO',
          startsAt: futureStart,
          endsAt: futureEnd,
          timeZone: 'Asia/Kolkata',
          locationOrLink: 'https://meet.example.com/sc-sched',
          status: 'SCHEDULED',
          createdBy: hrA1Id,
          participants: { create: [{ userId: hrA1Id }] },
        },
      }),
      prisma.interview.create({
        data: {
          applicationId: app1Id,
          title: 'Architecture Panel',
          type: 'VIDEO',
          startsAt: pastStart,
          endsAt: pastEnd,
          timeZone: 'Asia/Kolkata',
          locationOrLink: 'https://meet.example.com/sc-comp',
          status: 'COMPLETED',
          createdBy: hrA1Id,
          participants: { create: [{ userId: hrA1Id }, { userId: hrA2Id }] },
        },
      }),
      prisma.interview.create({
        data: {
          applicationId: appClosedRetentionId,
          title: 'Retention Past Panel',
          type: 'VIDEO',
          startsAt: new Date(oldDate.getTime()),
          endsAt: new Date(oldDate.getTime() + 3600_000),
          timeZone: 'Asia/Kolkata',
          locationOrLink: 'https://meet.example.com/sc-ret',
          status: 'COMPLETED',
          createdBy: hrA1Id,
          participants: { create: [{ userId: hrA1Id }] },
          feedback: {
            create: {
              authorId: hrA1Id,
              rating: null,
              recommendation: null,
              notes: 'Confidential aged interviewer note slated for retention purge.',
              scorecardRatings: {
                create: [
                  {
                    criterionName: 'Legacy Criterion',
                    criterionDescription: 'Preserved numeric rating',
                    sortOrder: 0,
                    score: 4,
                  },
                ],
              },
            },
          },
        },
      }),
      prisma.interview.create({
        data: {
          applicationId: appDeleteId,
          title: 'Account Deletion Panel',
          type: 'VIDEO',
          startsAt: pastStart,
          endsAt: pastEnd,
          timeZone: 'Asia/Kolkata',
          locationOrLink: 'https://meet.example.com/sc-del',
          status: 'COMPLETED',
          createdBy: hrA1Id,
          participants: { create: [{ userId: hrA1Id }] },
          feedback: {
            create: {
              authorId: hrA1Id,
              rating: null,
              recommendation: null,
              notes: 'Confidential candidate observation note removed on deletion.',
              scorecardRatings: {
                create: [
                  {
                    criterionName: 'System Clarity',
                    criterionDescription: 'Anonymized criterion rating retained',
                    sortOrder: 0,
                    score: 5,
                  },
                ],
              },
            },
          },
        },
      }),
    ]);

    interviewScheduledId = ivSched.id;
    interviewCompletedId = ivComp.id;
    interviewRetentionId = ivRet.id;
    interviewDeleteId = ivDel.id;

    [adminAClient, hrA1Client, hrA2Client, hrBClient, cand1Client, candDeleteClient] =
      await Promise.all([
        loginAs(emails.adminA, password),
        loginAs(emails.hrA1, password),
        loginAs(emails.hrA2, password),
        loginAs(emails.hrB, password),
        loginAs(emails.cand1, password),
        loginAs(emails.candDelete, password),
      ]);
  });

  afterAll(async () => {
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.interview.deleteMany({ where: { application: { job: { companyId: companyAId } } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.resume.deleteMany({ where: { candidateId: { in: [cand1Id, candDeleteId] } } });
    await prisma.user.deleteMany({
      where: { id: { in: [adminAId, hrA1Id, hrA2Id, hrBId, cand1Id, candDeleteId] } },
    });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('enforces rubric limits (max 6 criteria), archived lock, company isolation (404), and candidate exclusion (403)', async () => {
    const candGetRubric = await cand1Client.agent.get(`/api/jobs/${jobAId}/rubric`);
    expect(candGetRubric.status).toBe(403);

    const candPutRubric = await cand1Client.agent
      .put(`/api/jobs/${jobAId}/rubric`)
      .set('x-csrf-token', cand1Client.csrf)
      .send({ criteria: [{ name: 'Hack', description: 'Should fail' }] });
    expect(candPutRubric.status).toBe(403);

    const foreignGetRubric = await hrBClient.agent.get(`/api/jobs/${jobAId}/rubric`);
    expect(foreignGetRubric.status).toBe(404);

    const foreignPutRubric = await hrBClient.agent
      .put(`/api/jobs/${jobAId}/rubric`)
      .set('x-csrf-token', hrBClient.csrf)
      .send({ criteria: [{ name: 'Cross', description: 'Cross company test' }] });
    expect(foreignPutRubric.status).toBe(404);

    // 7 criteria rejected (400)
    const tooMany = await hrA1Client.agent
      .put(`/api/jobs/${jobAId}/rubric`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        criteria: Array.from({ length: 7 }, (_, i) => ({
          name: `Criterion ${i + 1}`,
          description: `One-line criterion ${i + 1}`,
        })),
      });
    expect(tooMany.status).toBe(400);

    // Archived job rejected (409)
    const archivedPut = await hrA1Client.agent
      .put(`/api/jobs/${jobArchivedId}/rubric`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        criteria: [{ name: 'Design', description: 'Single line criterion' }],
      });
    expect(archivedPut.status).toBe(409);

    // Valid 6 criteria succeeds
    const validSix = await hrA1Client.agent
      .put(`/api/jobs/${jobAId}/rubric`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        criteria: [
          { name: 'System design', description: 'Designs clear API boundaries and failure recovery' },
          { name: 'PostgreSQL modeling', description: 'Chooses normalized schemas, constraints, and indexes' },
          { name: 'Testing discipline', description: 'Covers edge cases cleanly with reproducible checks' },
          { name: 'Security awareness', description: 'Enforces server-side authorization and input validation' },
          { name: 'Code clarity', description: 'Writes small single-purpose modules without duplication' },
          { name: 'Communication', description: 'Explains trade-offs accurately in plain English' },
        ],
      });
    expect(validSix.status).toBe(200);
    expect(validSix.body.criteria).toHaveLength(6);

    // Replace cleanly with 2 criteria for scoring checks
    const validTwo = await hrA1Client.agent
      .put(`/api/jobs/${jobAId}/rubric`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        criteria: [
          { name: 'System design', description: 'Designs clear API boundaries and failure recovery' },
          { name: 'PostgreSQL modeling', description: 'Chooses normalized schemas, constraints, and indexes' },
        ],
      });
    expect(validTwo.status).toBe(200);
    expect(validTwo.body.criteria).toHaveLength(2);
    expect(findForbiddenKeys(validTwo.body)).toEqual([]);

    // Public endpoints must NEVER include rubric criteria
    const pubList = await cand1Client.agent.get(`/api/public/jobs?q=Staff+Systems`);
    expect(pubList.status).toBe(200);
    expect(JSON.stringify(pubList.body)).not.toContain('rubricCriteria');
    expect(JSON.stringify(pubList.body)).not.toContain('PostgreSQL modeling');

    const pubDetail = await cand1Client.agent.get(`/api/public/jobs/sc-job-a-${suffix}`);
    expect(pubDetail.status).toBe(200);
    expect(JSON.stringify(pubDetail.body)).not.toContain('rubricCriteria');
  });

  it('enforces interviewer ownership, candidate block, stage-change read-only lock, zero totals/averages/ranks, and log safety', async () => {
    const rubricRes = await hrA1Client.agent.get(`/api/jobs/${jobAId}/rubric`);
    const criteria = rubricRes.body.criteria as Array<{ id: string; name: string }>;
    expect(criteria).toHaveLength(2);
    const [c1, c2] = criteria;

    const secretNoteOne = `PRIVATE_SCORECARD_NOTE_ONE_${suffix}`;
    const secretNoteTwo = `PRIVATE_SCORECARD_NOTE_TWO_${suffix}`;

    // Candidate cannot read or export scorecards (403)
    const candAppSc = await cand1Client.agent.get(`/api/applications/${app1Id}/scorecards`);
    expect(candAppSc.status).toBe(403);
    const candCsvSc = await cand1Client.agent.get(`/api/applications/${app1Id}/scorecards/export.csv`);
    expect(candCsvSc.status).toBe(403);

    // Foreign company HR B gets 404
    expect((await hrBClient.agent.get(`/api/applications/${app1Id}/scorecards`)).status).toBe(404);
    expect((await hrBClient.agent.get(`/api/interviews/${interviewCompletedId}/scorecards`)).status).toBe(404);
    expect(
      (
        await hrBClient.agent
          .put(`/api/interviews/${interviewCompletedId}/scorecard`)
          .set('x-csrf-token', hrBClient.csrf)
          .send({
            ratings: [
              { criterionId: c1!.id, score: 3 },
              { criterionId: c2!.id, score: 4 },
            ],
            notes: 'Unauthorized cross-company note',
          })
      ).status,
    ).toBe(404);

    // Unassigned staff (Admin A not in participants) gets 403 when trying to score
    const unassignedScore = await adminAClient.agent
      .put(`/api/interviews/${interviewCompletedId}/scorecard`)
      .set('x-csrf-token', adminAClient.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 4 },
          { criterionId: c2!.id, score: 4 },
        ],
        notes: 'Unassigned reviewer attempt',
      });
    expect(unassignedScore.status).toBe(403);

    // Scheduled (not yet completed) interview returns 409
    const uncompletedScore = await hrA1Client.agent
      .put(`/api/interviews/${interviewScheduledId}/scorecard`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 4 },
          { criterionId: c2!.id, score: 4 },
        ],
        notes: 'Scheduled interview cannot be scored yet',
      });
    expect(uncompletedScore.status).toBe(409);

    // Assigned HR A1 records scorecard #1
    const sc1Res = await hrA1Client.agent
      .put(`/api/interviews/${interviewCompletedId}/scorecard`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 4 },
          { criterionId: c2!.id, score: 5 },
        ],
        notes: secretNoteOne,
      });
    expect(sc1Res.status).toBe(200);
    const sc1Id = sc1Res.body.scorecard.id as string;

    // Assigned HR A2 records scorecard #2
    const sc2Res = await hrA2Client.agent
      .put(`/api/interviews/${interviewCompletedId}/scorecard`)
      .set('x-csrf-token', hrA2Client.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 3 },
          { criterionId: c2!.id, score: 4 },
        ],
        notes: secretNoteTwo,
      });
    expect(sc2Res.status).toBe(200);

    // HR A2 trying to edit HR A1's scorecard by ID gets 403
    const stealEditByHr2 = await hrA2Client.agent
      .put(`/api/scorecards/${sc1Id}`)
      .set('x-csrf-token', hrA2Client.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 1 },
          { criterionId: c2!.id, score: 1 },
        ],
        notes: 'Attempting to tamper with colleague scorecard',
      });
    expect(stealEditByHr2.status).toBe(403);

    // Even Company Admin A cannot edit HR A1's scorecard (403)
    const stealEditByAdmin = await adminAClient.agent
      .put(`/api/scorecards/${sc1Id}`)
      .set('x-csrf-token', adminAClient.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 1 },
          { criterionId: c2!.id, score: 1 },
        ],
        notes: 'Admin tamper check',
      });
    expect(stealEditByAdmin.status).toBe(403);

    // HR A1 edits their OWN scorecard while still in INTERVIEW stage -> 200
    const updatedNoteOne = `UPDATED_SCORECARD_NOTE_ONE_${suffix}`;
    const selfEdit = await hrA1Client.agent
      .put(`/api/scorecards/${sc1Id}`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 5 },
          { criterionId: c2!.id, score: 5 },
        ],
        notes: updatedNoteOne,
      });
    expect(selfEdit.status).toBe(200);
    expect(selfEdit.body.scorecard.notes).toBe(updatedNoteOne);

    // Side-by-side scorecard check, detail check, interviews list, and CSV export contain ZERO totals/averages/ranks/recommendations
    const appScRes = await hrA1Client.agent.get(`/api/applications/${app1Id}/scorecards`);
    expect(appScRes.status).toBe(200);
    expect(appScRes.body.scorecards).toHaveLength(2);
    expect(appScRes.body.isEditableStage).toBe(true);

    const ivScRes = await hrA1Client.agent.get(`/api/interviews/${interviewCompletedId}/scorecards`);
    expect(ivScRes.status).toBe(200);

    const appDetailRes = await hrA1Client.agent.get(`/api/applications/${app1Id}`);
    expect(appDetailRes.status).toBe(200);

    const ivListRes = await hrA1Client.agent.get('/api/interviews?pageSize=20');
    expect(ivListRes.status).toBe(200);

    const cmpRes = await hrA1Client.agent.get(
      `/api/applications/compare?ids=${app1Id},${appClosedRetentionId}`,
    );
    expect(cmpRes.status).toBe(200);

    for (const payload of [
      rubricRes.body,
      sc1Res.body,
      sc2Res.body,
      selfEdit.body,
      appScRes.body,
      ivScRes.body,
      appDetailRes.body,
      // PaginatedResponse uses top-level `total` for page count; inspect every item in `data`
      ivListRes.body.data,
      cmpRes.body,
    ]) {
      expect(findForbiddenKeys(payload)).toEqual([]);
    }

    const appsCsv = await hrA1Client.agent.get('/api/applications/export.csv');
    expect(appsCsv.status).toBe(200);
    expect(appsCsv.text.split(/\r?\n/)[0]!.toLowerCase()).not.toMatch(/total|average|avg|rank|pass|fail|recommend/);

    const candsCsv = await hrA1Client.agent.get('/api/candidates/export.csv');
    expect(candsCsv.status).toBe(200);
    expect(candsCsv.text.split(/\r?\n/)[0]!.toLowerCase()).not.toMatch(/total|average|avg|rank|pass|fail|recommend/);

    const csvRes = await hrA1Client.agent.get(`/api/applications/${app1Id}/scorecards/export.csv`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    const csvHeader = csvRes.text.split(/\r?\n/)[0]!;
    expect(csvHeader.toLowerCase()).not.toMatch(/total|average|avg|rank|pass|fail|recommend/);
    expect(csvRes.text).toContain(updatedNoteOne);
    expect(csvRes.text).toContain(secretNoteTwo);

    // Candidate endpoints NEVER expose scorecard ratings or notes
    const candIv = await cand1Client.agent.get('/api/me/interviews');
    expect(candIv.status).toBe(200);
    expect(JSON.stringify(candIv.body)).not.toContain(updatedNoteOne);
    expect(JSON.stringify(candIv.body)).not.toContain(secretNoteTwo);
    expect(JSON.stringify(candIv.body)).not.toContain('scorecardRatings');

    const candApp = await cand1Client.agent.get(`/api/me/applications/${app1Id}`);
    expect(candApp.status).toBe(200);
    expect(JSON.stringify(candApp.body)).not.toContain(updatedNoteOne);
    expect(JSON.stringify(candApp.body)).not.toContain('scorecardRatings');

    // Cancel future scheduled interview cleanly so transition to SELECTED succeeds
    const cancelSched = await hrA1Client.agent
      .post(`/api/interviews/${interviewScheduledId}/cancel`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({ reason: 'Panel decision reached cleanly' });
    expect(cancelSched.status).toBe(200);

    const moveSelected = await hrA1Client.agent
      .post(`/api/applications/${app1Id}/transitions`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({ toStatus: 'SELECTED', version: 1 });
    expect(moveSelected.status).toBe(200);

    // Editing scorecard after leaving INTERVIEW stage must fail (409), while history stays readable
    const editAfterSelect = await hrA1Client.agent
      .put(`/api/scorecards/${sc1Id}`)
      .set('x-csrf-token', hrA1Client.csrf)
      .send({
        ratings: [
          { criterionId: c1!.id, score: 2 },
          { criterionId: c2!.id, score: 2 },
        ],
        notes: 'Attempted post-stage edit',
      });
    expect(editAfterSelect.status).toBe(409);

    const postStageView = await hrA1Client.agent.get(`/api/applications/${app1Id}/scorecards`);
    expect(postStageView.status).toBe(200);
    expect(postStageView.body.isEditableStage).toBe(false);
    expect(postStageView.body.scorecards).toHaveLength(2);
    expect(
      (postStageView.body.scorecards as Array<{ canEdit: boolean }>).every((s) => !s.canEdit),
    ).toBe(true);

    // Activity logs must never contain notes or forbidden score summaries
    const logs = await prisma.activityLog.findMany({
      where: {
        companyId: companyAId,
        action: { in: ['JOB_RUBRIC_UPDATED', 'INTERVIEW_SCORECARD_SAVED'] },
      },
    });
    expect(logs.length).toBeGreaterThanOrEqual(3);
    const logsSerialized = JSON.stringify(logs);
    expect(logsSerialized).not.toContain(updatedNoteOne);
    expect(logsSerialized).not.toContain(secretNoteTwo);
    expect(logsSerialized).not.toMatch(/total|average|recommendation/i);

    // Verify configured Pino redaction paths strip notes and scorecardRatings from log lines
    const capturedLines: string[] = [];
    const memStream = new Writable({
      write(chunk, _enc, cb) {
        capturedLines.push(chunk.toString('utf8'));
        cb();
      },
    });
    const redactingLogger = pino(
      {
        level: 'info',
        redact: {
          paths: [...LOG_REDACT_PATHS],
          censor: '[REDACTED]',
        },
      },
      memStream,
    );
    redactingLogger.info({
      notes: secretNoteOne,
      scorecardRatings: [{ score: 5 }],
      req: { body: { notes: secretNoteTwo } },
    });
    const logBlob = capturedLines.join('\n');
    expect(logBlob).not.toContain(secretNoteOne);
    expect(logBlob).not.toContain(secretNoteTwo);
    expect(logBlob).toContain('[REDACTED]');
  });

  it('clears scorecard notes under company retention cleanup and candidate account deletion while preserving anonymized criteria ratings', async () => {
    // 1. Retention cleanup dry-run and real run purge expired interview notes
    const dryRes = await adminAClient.agent
      .post('/api/admin/company/retention-cleanup')
      .set('x-csrf-token', adminAClient.csrf)
      .send({ dryRun: true });
    expect(dryRes.status).toBe(200);
    expect(dryRes.body.expiredInterviewNotes).toBeGreaterThanOrEqual(1);

    const beforePurge = await prisma.interviewFeedback.findFirst({
      where: { interviewId: interviewRetentionId },
      include: { scorecardRatings: true },
    });
    expect(beforePurge?.notes).toContain('retention purge');

    const applyRes = await adminAClient.agent
      .post('/api/admin/company/retention-cleanup')
      .set('x-csrf-token', adminAClient.csrf)
      .send({ dryRun: false });
    expect(applyRes.status).toBe(200);
    expect(applyRes.body.expiredInterviewNotes).toBeGreaterThanOrEqual(1);

    const afterPurge = await prisma.interviewFeedback.findFirst({
      where: { interviewId: interviewRetentionId },
      include: { scorecardRatings: true },
    });
    expect(afterPurge?.notes).toBeNull();
    expect(afterPurge?.scorecardRatings).toHaveLength(1);
    expect(afterPurge?.scorecardRatings[0]?.score).toBe(4);

    // 2. Candidate account deletion clears scorecard notes while keeping de-identified numeric history
    const delRes = await candDeleteClient.agent
      .post('/api/me/delete-account')
      .set('x-csrf-token', candDeleteClient.csrf)
      .send({ password, confirmation: 'DELETE MY ACCOUNT' });
    expect(delRes.status).toBe(200);

    const afterDelete = await prisma.interviewFeedback.findFirst({
      where: { interviewId: interviewDeleteId },
      include: { scorecardRatings: true },
    });
    expect(afterDelete?.notes).toBeNull();
    expect(afterDelete?.scorecardRatings).toHaveLength(1);
    expect(afterDelete?.scorecardRatings[0]?.score).toBe(5);
  });
});

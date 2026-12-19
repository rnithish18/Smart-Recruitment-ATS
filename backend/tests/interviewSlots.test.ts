process.env.NODE_ENV = 'test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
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

function futureIso(daysAhead: number, hourUtc: number, minuteUtc = 0): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  d.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return d.toISOString();
}

describe('Interview Slot Booking API', () => {
  const password = 'SlotBooking!2026';
  const suffix = Date.now();
  let companyAId = '';
  let companyBId = '';
  let hrAUserId = '';
  let hrBUserId = '';
  let cand1Id = '';
  let cand2Id = '';
  let app1Id = '';
  let app2Id = '';
  let appAppliedId = '';

  const emails = {
    hrA: `slots-hra-${suffix}@example.com`,
    hrB: `slots-hrb-${suffix}@example.com`,
    cand1: `slots-c1-${suffix}@example.com`,
    cand2: `slots-c2-${suffix}@example.com`,
  };

  let hrAClient: { agent: ReturnType<typeof request.agent>; csrf: string };
  let hrBClient: { agent: ReturnType<typeof request.agent>; csrf: string };
  let cand1Client: { agent: ReturnType<typeof request.agent>; csrf: string };
  let cand2Client: { agent: ReturnType<typeof request.agent>; csrf: string };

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
        data: { name: `Slot Co A ${suffix}`, slug: `slot-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `Slot Co B ${suffix}`, slug: `slot-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const [hrA, hrB, c1, c2] = await Promise.all([
      prisma.user.create({
        data: { email: emails.hrA, passwordHash: hash, fullName: 'Recruiter Alpha', roleCode: 'HR', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: emails.hrB, passwordHash: hash, fullName: 'Recruiter Beta', roleCode: 'HR', companyId: companyBId },
      }),
      prisma.user.create({
        data: { email: emails.cand1, passwordHash: hash, fullName: 'Candidate One', roleCode: 'CANDIDATE', companyId: null },
      }),
      prisma.user.create({
        data: { email: emails.cand2, passwordHash: hash, fullName: 'Candidate Two', roleCode: 'CANDIDATE', companyId: null },
      }),
    ]);
    hrAUserId = hrA.id;
    hrBUserId = hrB.id;
    cand1Id = c1.id;
    cand2Id = c2.id;

    const jobA = await prisma.job.create({
      data: {
        companyId: companyAId,
        createdBy: hrA.id,
        slug: `slot-job-a-${suffix}`,
        title: 'Product Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Build reliable platform workflows and APIs.',
        requirements: 'TypeScript and PostgreSQL experience.',
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    const jobA2 = await prisma.job.create({
      data: {
        companyId: companyAId,
        createdBy: hrA.id,
        slug: `slot-job-a2-${suffix}`,
        title: 'Platform QA Engineer',
        department: 'Quality',
        location: 'Remote',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        description: 'Automate API and accessibility checks.',
        requirements: 'Playwright and TypeScript experience.',
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });

    const [r1, r2] = await Promise.all([
      prisma.resume.create({
        data: {
          candidateId: cand1Id,
          storageKey: `test-c1-${suffix}.pdf`,
          originalName: 'c1.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1200,
          sha256: 'a'.repeat(64),
        },
      }),
      prisma.resume.create({
        data: {
          candidateId: cand2Id,
          storageKey: `test-c2-${suffix}.pdf`,
          originalName: 'c2.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1200,
          sha256: 'b'.repeat(64),
        },
      }),
    ]);

    const [a1, a2, aApplied] = await Promise.all([
      prisma.application.create({
        data: {
          jobId: jobA.id,
          candidateId: cand1Id,
          resumeId: r1.id,
          status: 'INTERVIEW',
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobA.id,
          candidateId: cand2Id,
          resumeId: r2.id,
          status: 'INTERVIEW',
        },
      }),
      prisma.application.create({
        data: {
          jobId: jobA2.id,
          candidateId: cand1Id,
          resumeId: r1.id,
          status: 'APPLIED',
        },
      }),
    ]);
    app1Id = a1.id;
    app2Id = a2.id;
    appAppliedId = aApplied.id;

    hrAClient = await loginAs(emails.hrA, password);
    hrBClient = await loginAs(emails.hrB, password);
    cand1Client = await loginAs(emails.cand1, password);
    cand2Client = await loginAs(emails.cand2, password);
  });

  afterAll(async () => {
    await prisma.inAppNotification.deleteMany({
      where: { userId: { in: [hrAUserId, hrBUserId, cand1Id, cand2Id] } },
    });
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.interviewSlotBatch.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.interview.deleteMany({ where: { application: { job: { companyId: companyAId } } } });
    await prisma.application.deleteMany({ where: { job: { companyId: { in: [companyAId, companyBId] } } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.resume.deleteMany({ where: { candidateId: { in: [cand1Id, cand2Id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [hrAUserId, hrBUserId, cand1Id, cand2Id] } } });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('rejects wrong roles, non-INTERVIEW applications, and cross-company access with 403/404/409', async () => {
    const candAsHr = await cand1Client.agent
      .post('/api/interview-slots')
      .set('x-csrf-token', cand1Client.csrf)
      .send({});
    expect(candAsHr.status).toBe(403);

    const hrAsCand = await hrAClient.agent.get('/api/me/interview-slots');
    expect(hrAsCand.status).toBe(403);

    const crossCompany = await hrBClient.agent
      .post('/api/interview-slots')
      .set('x-csrf-token', hrBClient.csrf)
      .send({
        applicationId: app1Id,
        title: 'Unauthorized Batch',
        type: 'VIDEO',
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/unauth',
        participantIds: [hrBUserId],
        expiresAt: futureIso(5, 12),
        slots: [
          { startsAt: futureIso(7, 4), endsAt: futureIso(7, 5) },
          { startsAt: futureIso(8, 4), endsAt: futureIso(8, 5) },
        ],
      });
    expect(crossCompany.status).toBe(404);

    const nonInterviewStage = await hrAClient.agent
      .post('/api/interview-slots')
      .set('x-csrf-token', hrAClient.csrf)
      .send({
        applicationId: appAppliedId,
        title: 'Stage Check',
        type: 'VIDEO',
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/stage',
        participantIds: [hrAUserId],
        expiresAt: futureIso(5, 12),
        slots: [
          { startsAt: futureIso(7, 4), endsAt: futureIso(7, 5) },
          { startsAt: futureIso(8, 4), endsAt: futureIso(8, 5) },
        ],
      });
    expect(nonInterviewStage.status).toBe(409);
  });

  it('rejects expired batches with 410 Gone and marks them EXPIRED', async () => {
    const expiredBatch = await prisma.interviewSlotBatch.create({
      data: {
        applicationId: app1Id,
        companyId: companyAId,
        createdBy: hrAUserId,
        title: 'Expired Proposal',
        type: 'VIDEO',
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/expired',
        expiresAt: new Date(Date.now() - 3600_000),
        participants: { create: [{ userId: hrAUserId }] },
        options: {
          create: [
            { startsAt: new Date(futureIso(10, 4)), endsAt: new Date(futureIso(10, 5)) },
            { startsAt: new Date(futureIso(11, 4)), endsAt: new Date(futureIso(11, 5)) },
          ],
        },
      },
      include: { options: true },
    });

    const chooseExpired = await cand1Client.agent
      .post(`/api/me/interview-slots/${expiredBatch.id}/choose`)
      .set('x-csrf-token', cand1Client.csrf)
      .send({ slotId: expiredBatch.options[0]!.id });
    expect(chooseExpired.status).toBe(410);

    const requestNewExpired = await cand1Client.agent
      .post(`/api/me/interview-slots/${expiredBatch.id}/request-new-times`)
      .set('x-csrf-token', cand1Client.csrf)
      .send({ note: 'Please send next week options' });
    expect(requestNewExpired.status).toBe(410);

    const refreshed = await prisma.interviewSlotBatch.findUnique({ where: { id: expiredBatch.id } });
    expect(refreshed?.status).toBe('EXPIRED');
  });

  it('blocks a candidate from acting on another candidates batch, supports request-new-times, slot confirmation, notifications, and .ics export', async () => {
    // 1. HR A proposes 2 slots for Candidate 1
    const propose1 = await hrAClient.agent
      .post('/api/interview-slots')
      .set('x-csrf-token', hrAClient.csrf)
      .send({
        applicationId: app1Id,
        title: 'First Technical Discussion',
        type: 'VIDEO',
        timeZone: 'America/New_York',
        locationOrLink: 'https://meet.example.com/tech-1',
        participantIds: [hrAUserId],
        expiresAt: futureIso(4, 15),
        slots: [
          { startsAt: futureIso(6, 13), endsAt: futureIso(6, 14) },
          { startsAt: futureIso(7, 13), endsAt: futureIso(7, 14) },
        ],
      });
    expect(propose1.status).toBe(201);
    const batch1 = propose1.body.batch;
    expect(batch1.options).toHaveLength(2);
    expect(batch1.timeZone).toBe('America/New_York');

    // Candidate 2 cannot inspect or choose Candidate 1's batch
    const cand2List = await cand2Client.agent.get('/api/me/interview-slots');
    expect(cand2List.status).toBe(200);
    expect(cand2List.body.data.some((b: { id: string }) => b.id === batch1.id)).toBe(false);

    const cand2Steal = await cand2Client.agent
      .post(`/api/me/interview-slots/${batch1.id}/choose`)
      .set('x-csrf-token', cand2Client.csrf)
      .send({ slotId: batch1.options[0].id });
    expect(cand2Steal.status).toBe(404);

    // Candidate 1 received an in-app notification for the proposal (with both detail and body fields)
    const candNotifs = await cand1Client.agent.get('/api/notifications');
    expect(candNotifs.status).toBe(200);
    const proposalNotif = candNotifs.body.data.find((n: { title: string }) =>
      n.title.includes('First Technical Discussion'),
    );
    expect(proposalNotif).toBeTruthy();
    expect(proposalNotif.body).toBe(proposalNotif.detail);
    expect(proposalNotif.linkUrl).toBe('/candidate/interviews');

    // 2. Candidate 1 requests new times
    const reqNewRes = await cand1Client.agent
      .post(`/api/me/interview-slots/${batch1.id}/request-new-times`)
      .set('x-csrf-token', cand1Client.csrf)
      .send({ note: 'Fridays after 16:00 UTC work much better for me' });
    expect(reqNewRes.status).toBe(200);
    expect(reqNewRes.body.batch.status).toBe('NEW_TIMES_REQUESTED');

    const hrNotifs = await hrAClient.agent.get('/api/notifications');
    expect(hrNotifs.status).toBe(200);
    expect(
      hrNotifs.body.data.some((n: { title: string }) =>
        n.title.includes('New interview times requested: First Technical Discussion'),
      ),
    ).toBe(true);

    // 3. HR A proposes 2 replacement slots
    const chosenStart = futureIso(12, 9);
    const chosenEnd = futureIso(12, 10);
    const propose2 = await hrAClient.agent
      .post('/api/interview-slots')
      .set('x-csrf-token', hrAClient.csrf)
      .send({
        applicationId: app1Id,
        title: 'Final Architecture Chat',
        type: 'VIDEO',
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/arch-final',
        participantIds: [hrAUserId],
        expiresAt: futureIso(5, 12),
        slots: [
          { startsAt: futureIso(11, 9), endsAt: futureIso(11, 10) },
          { startsAt: chosenStart, endsAt: chosenEnd },
        ],
      });
    expect(propose2.status).toBe(201);
    const batch2 = propose2.body.batch;

    // Candidate 1 chooses the second slot
    const chooseRes = await cand1Client.agent
      .post(`/api/me/interview-slots/${batch2.id}/choose`)
      .set('x-csrf-token', cand1Client.csrf)
      .send({ slotId: batch2.options[1].id });
    expect(chooseRes.status).toBe(200);
    expect(chooseRes.body.interview.status).toBe('SCHEDULED');
    expect(chooseRes.body.interview.timeZone).toBe('Asia/Kolkata');

    const interviewId = chooseRes.body.interview.id as string;

    // Cancelling an already-confirmed batch returns 409
    const cancelConfirmed = await hrAClient.agent
      .post(`/api/interview-slots/${batch2.id}/cancel`)
      .set('x-csrf-token', hrAClient.csrf)
      .send({});
    expect(cancelConfirmed.status).toBe(409);

    // Confirmed interview appears on candidate interviews list and serves valid .ics
    const interviewsRes = await cand1Client.agent.get('/api/me/interviews');
    expect(interviewsRes.status).toBe(200);
    expect(interviewsRes.body.data.some((iv: { id: string }) => iv.id === interviewId)).toBe(true);

    const icsRes = await cand1Client.agent.get(`/api/me/interviews/${interviewId}/ics`);
    expect(icsRes.status).toBe(200);
    expect(icsRes.headers['content-type']).toContain('text/calendar');
    expect(icsRes.text).toContain('SUMMARY:Final Architecture Chat');

    // Simulated email outbox rows were queued for proposal + confirmation
    const mailRows = await prisma.notification.findMany({
      where: { companyId: companyAId, recipientUserId: cand1Id },
    });
    expect(mailRows.length).toBeGreaterThanOrEqual(2);
  });

  it('prevents double booking the same HR user both at proposal time and concurrently during candidate selection', async () => {
    const busyStart = futureIso(15, 6);
    const busyEnd = futureIso(15, 7);

    // Propose an overlapping slot batch against the SAME busy hour for BOTH Cand 1 and Cand 2
    const [b1Res, b2Res] = await Promise.all([
      hrAClient.agent
        .post('/api/interview-slots')
        .set('x-csrf-token', hrAClient.csrf)
        .send({
          applicationId: app1Id,
          title: 'Concurrent Check 1',
          type: 'VIDEO',
          timeZone: 'Asia/Kolkata',
          locationOrLink: 'https://meet.example.com/con-1',
          participantIds: [hrAUserId],
          expiresAt: futureIso(5, 12),
          slots: [
            { startsAt: busyStart, endsAt: busyEnd },
            { startsAt: futureIso(16, 6), endsAt: futureIso(16, 7) },
          ],
        }),
      hrAClient.agent
        .post('/api/interview-slots')
        .set('x-csrf-token', hrAClient.csrf)
        .send({
          applicationId: app2Id,
          title: 'Concurrent Check 2',
          type: 'VIDEO',
          timeZone: 'Asia/Kolkata',
          locationOrLink: 'https://meet.example.com/con-2',
          participantIds: [hrAUserId],
          expiresAt: futureIso(5, 12),
          slots: [
            { startsAt: busyStart, endsAt: busyEnd },
            { startsAt: futureIso(17, 6), endsAt: futureIso(17, 7) },
          ],
        }),
    ]);
    expect(b1Res.status).toBe(201);
    expect(b2Res.status).toBe(201);

    // Both candidates attempt to book the exact same busyStart..busyEnd slot concurrently
    const [pick1, pick2] = await Promise.all([
      cand1Client.agent
        .post(`/api/me/interview-slots/${b1Res.body.batch.id}/choose`)
        .set('x-csrf-token', cand1Client.csrf)
        .send({ slotId: b1Res.body.batch.options[0].id }),
      cand2Client.agent
        .post(`/api/me/interview-slots/${b2Res.body.batch.id}/choose`)
        .set('x-csrf-token', cand2Client.csrf)
        .send({ slotId: b2Res.body.batch.options[0].id }),
    ]);

    const statuses = [pick1.status, pick2.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Proposing a NEW batch overlapping the now-confirmed busyStart..busyEnd must fail with 409
    const overlapProposal = await hrAClient.agent
      .post('/api/interview-slots')
      .set('x-csrf-token', hrAClient.csrf)
      .send({
        applicationId: app2Id,
        title: 'Should Reject Overlap',
        type: 'VIDEO',
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/overlap',
        participantIds: [hrAUserId],
        expiresAt: futureIso(5, 12),
        slots: [
          { startsAt: busyStart, endsAt: busyEnd },
          { startsAt: futureIso(18, 6), endsAt: futureIso(18, 7) },
        ],
      });
    expect(overlapProposal.status).toBe(409);

    // The candidate whose concurrent pick hit 409 can still safely choose their non-overlapping slot
    if (pick2.status === 409) {
      const fallbackPick = await cand2Client.agent
        .post(`/api/me/interview-slots/${b2Res.body.batch.id}/choose`)
        .set('x-csrf-token', cand2Client.csrf)
        .send({ slotId: b2Res.body.batch.options[1].id });
      expect(fallbackPick.status).toBe(200);
    } else {
      const fallbackPick = await cand1Client.agent
        .post(`/api/me/interview-slots/${b1Res.body.batch.id}/choose`)
        .set('x-csrf-token', cand1Client.csrf)
        .send({ slotId: b1Res.body.batch.options[1].id });
      expect(fallbackPick.status).toBe(200);
    }
  });
});

process.env.NODE_ENV = 'test';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildCareerRoadmap,
  buildPracticeChecklistReport,
  computeCandidateAchievements,
  computeTodaysFocus,
  hasNonZeroSparklineSeries,
  isTrendDeltaVisible,
  isWhitelistedCandidateRoute,
  sanitizeAssistantActions,
} from '@ats/shared';
import { createApp } from '../src/app.js';
import { pgPool, prisma } from '../src/db/prisma.js';

const app = createApp();

async function loginAs(email: string, password: string) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const loginRes = await agent
    .post('/api/auth/login')
    .set('x-csrf-token', csrfRes.body.csrfToken)
    .send({ email, password });
  expect(loginRes.status).toBe(200);
  const csrfAfter = await agent.get('/api/auth/csrf');
  return { agent, csrf: csrfAfter.body.csrfToken as string };
}

describe('Candidate Career Cockpit Unit & Integration Tests', () => {
  const pw = 'CockpitTest!2026';
  const suffix = Date.now();
  let companyId = '';
  let hrId = '';
  let cand1Id = '';
  let cand2Id = '';
  let candRateId = '';
  let pubJobId = '';
  let draftJobId = '';
  let app2Id = '';

  const hrEmail = `cockpit-hr-${suffix}@example.com`;
  const cand1Email = `cockpit-c1-${suffix}@example.com`;
  const cand2Email = `cockpit-c2-${suffix}@example.com`;
  const candRateEmail = `cockpit-rate-${suffix}@example.com`;

  beforeAll(async () => {
    for (const r of [
      { code: 'ADMIN', label: 'Administrator' },
      { code: 'HR', label: 'HR Recruiter' },
      { code: 'CANDIDATE', label: 'Candidate' },
    ]) {
      await prisma.role.upsert({ where: { code: r.code }, update: {}, create: r });
    }

    const passwordHash = await argon2.hash(pw, { type: argon2.argon2id });
    const company = await prisma.company.create({
      data: {
        name: `Cockpit Test Labs ${suffix}`,
        slug: `cockpit-test-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    companyId = company.id;

    const [hr, c1, c2, cRate] = await Promise.all([
      prisma.user.create({
        data: {
          email: hrEmail,
          passwordHash,
          fullName: 'HR Cockpit Tester',
          roleCode: 'HR',
          companyId,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: cand1Email,
          passwordHash,
          fullName: 'Meera Cockpit',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Backend Developer',
              yearsExperience: 2,
              skills: ['TypeScript', 'Node.js', 'SQL', 'Git', 'Testing'],
              githubUrl: 'https://github.com/example-meera',
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: cand2Email,
          passwordHash,
          fullName: 'Vikram Other',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: candRateEmail,
          passwordHash,
          fullName: 'Rate Limit Checker',
          roleCode: 'CANDIDATE',
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    hrId = hr.id;
    cand1Id = c1.id;
    cand2Id = c2.id;
    candRateId = cRate.id;

    const [pubJob, draftJob] = await Promise.all([
      prisma.job.create({
        data: {
          companyId,
          createdBy: hrId,
          slug: `cockpit-pub-${suffix}`,
          title: `API Engineer ${suffix}`,
          department: `Engineering ${suffix}`,
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Docker', 'System Design'],
          minExperienceYears: 2,
          salaryMin: 1400000,
          salaryMax: 2200000,
          salaryCurrency: 'INR',
          description: 'Build reliable backend APIs and maintain PostgreSQL migrations.',
          requirements: 'Node.js, PostgreSQL, Docker.',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
          closingAt: new Date(Date.now() + 10 * 86_400_000),
        },
      }),
      prisma.job.create({
        data: {
          companyId,
          createdBy: hrId,
          slug: `cockpit-draft-${suffix}`,
          title: `Secret Draft Role ${suffix}`,
          department: `Engineering ${suffix}`,
          location: 'Pune',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          skills: ['Go'],
          description: 'Unpublished draft posting.',
          requirements: 'Go',
          status: 'DRAFT',
          approvalStatus: 'APPROVED',
        },
      }),
    ]);
    pubJobId = pubJob.id;
    draftJobId = draftJob.id;

    const resume2 = await prisma.resume.create({
      data: {
        candidateId: cand2Id,
        originalName: 'vikram-cv.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        storageKey: `test-cockpit-${suffix}.pdf`,
        sha256: 'abc123',
        isDefault: true,
      },
    });

    const app2 = await prisma.application.create({
      data: {
        jobId: pubJobId,
        candidateId: cand2Id,
        resumeId: resume2.id,
        status: 'REJECTED',
        rejectionReasonCode: 'SKILLS_MISMATCH',
        history: {
          create: {
            fromStatus: 'APPLIED',
            toStatus: 'REJECTED',
            changedBy: hrId,
            reason: 'Internal HR-only rejection note',
          },
        },
      },
    });
    app2Id = app2.id;
  });

  afterAll(async () => {
    const userIds = [hrId, cand1Id, cand2Id, candRateId].filter(Boolean);
    await prisma.assistantMessage.deleteMany({ where: { userId: { in: userIds } } });
    if (app2Id) {
      await prisma.applicationStatusHistory.deleteMany({ where: { applicationId: app2Id } });
      await prisma.application.deleteMany({ where: { id: app2Id } });
    }
    await prisma.resume.deleteMany({ where: { candidateId: { in: userIds } } });
    await prisma.job.deleteMany({ where: { id: { in: [pubJobId, draftJobId].filter(Boolean) } } });
    await prisma.candidateProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    if (companyId) await prisma.company.deleteMany({ where: { id: companyId } });
    await pgPool.end();
  });

  describe('Pure Rule Helpers (Honesty, Today Focus, Roadmap, Achievements, Practice, Whitelist)', () => {
    it('enforces change-figure >=5 gating and zero-sparkline hiding', () => {
      expect(isTrendDeltaVisible(0)).toBe(false);
      expect(isTrendDeltaVisible(4)).toBe(false);
      expect(isTrendDeltaVisible(5)).toBe(true);
      expect(hasNonZeroSparklineSeries([0, 0, 0, 0, 0, 0, 0])).toBe(false);
      expect(hasNonZeroSparklineSeries(null)).toBe(false);
      expect(hasNonZeroSparklineSeries([0, 0, 1, 0, 0, 0, 0])).toBe(true);
    });

    it('orders Today focus deterministically with at most 3 items and caught-up fallback', () => {
      const items = computeTodaysFocus({
        now: new Date('2026-12-06T00:00:00Z'),
        missingCoreItems: ['City'],
        missingOptionalItems: ['Profile photo'],
        hasSkills: true,
        resumeCount: 0,
        pendingOffers: [{ id: 'o1', jobTitle: 'Role A', companyName: 'Co' }],
        upcomingInterviews: [
          {
            id: 'iv1',
            jobId: 'j1',
            jobTitle: 'Role B',
            companyName: 'Co',
            startsAt: '2026-12-08T10:00:00Z',
          },
        ],
        pendingOnboardingTasks: 2,
        savedJobsClosingSoon: [{ id: 'j2', slug: 's', title: 'Role C', companyName: 'Co' }],
        strongUnappliedMatches: [{ slug: 's2', title: 'Role D', companyName: 'Co', score: 85 }],
      });
      expect(items).toHaveLength(3);
      expect(items.map((i) => i.kind)).toEqual(['offer', 'interview', 'profile']);

      const empty = computeTodaysFocus({
        missingCoreItems: [],
        missingOptionalItems: [],
        hasSkills: true,
        resumeCount: 1,
        pendingOffers: [],
        upcomingInterviews: [],
        pendingOnboardingTasks: 0,
        savedJobsClosingSoon: [],
        strongUnappliedMatches: [],
      });
      expect(empty).toEqual([]);
    });

    it('orders Career roadmap missing skills by live job demand without external links', () => {
      const roadmap = buildCareerRoadmap({
        roleKey: 'software-engineering:2',
        candidateSkills: ['TypeScript'],
        jobSkillDemand: {
          'System Design': 4,
          PostgreSQL: 9,
          Testing: 2,
        },
      });
      expect(roadmap.progressPercent).toBeGreaterThan(0);
      expect(roadmap.steps[0]?.owned).toBe(false);
      expect(roadmap.steps[0]?.skill).toBe('PostgreSQL');
      for (const st of roadmap.steps) {
        expect(st.searchPhrase).toMatch(/^Search: /);
        expect(st.searchPhrase).not.toMatch(/https?:\/\//i);
      }
    });

    it('computes all 10 achievement badges and practice report disclaimer', () => {
      const res = computeCandidateAchievements({
        profileCompletedCount: 6,
        profileTotalCount: 8,
        resumeCount: 1,
        hasPhoto: false,
        linksCount: 1,
        skillsCount: 5,
        applicationsCount: 1,
        interviewsCount: 0,
        acceptedOffersCount: 0,
        onboardingCompletedTasks: 0,
        onboardingTotalTasks: 0,
        practiceSessionsCount: 1,
      });
      expect(res.totalCount).toBe(10);
      expect(res.earnedCount).toBe(5);
      expect(res.levelTitle).toBe('Explorer');
      expect(res.badges.find((b) => b.id === 'FIRST_PRACTICE')?.earned).toBe(true);
      expect(res.badges.find((b) => b.id === 'PROFILE_COMPLETE')?.progressPercent).toBe(75);

      const report = buildPracticeChecklistReport({
        noteText: 'Situation: Latency issue. Action: I built caching reducing latency 35%.',
        checkedIndices: [0],
        durationSeconds: 95,
      });
      expect(report.disclaimer).toBe('Practice checklist, not an assessment');
      expect(report.metCount).toBeGreaterThanOrEqual(3);
    });

    it('strictly whitelists internal candidate assistant action routes', () => {
      expect(isWhitelistedCandidateRoute('/jobs/api-engineer-123')).toBe(true);
      expect(isWhitelistedCandidateRoute('/candidate/career?tab=roadmap')).toBe(true);
      expect(isWhitelistedCandidateRoute('/hr/pipeline')).toBe(false);
      expect(isWhitelistedCandidateRoute('https://evil.example')).toBe(false);
      expect(isWhitelistedCandidateRoute('//evil.example')).toBe(false);

      const sanitized = sanitizeAssistantActions([
        { label: 'Evil', to: 'https://evil.example' },
        { label: 'HR', to: '/hr/jobs' },
        { label: 'Safe', to: '/candidate/profile' },
      ]);
      expect(sanitized).toEqual([{ label: 'Safe', to: '/candidate/profile' }]);
    });
  });

  describe('API Integration: Overview, Roadmap, Achievements, Practice Counter & Persisted Assistant', () => {
    it('serves cockpit overview, roadmap, achievements, and increments practice counter', async () => {
      const { agent, csrf } = await loginAs(cand1Email, pw);

      const ovRes = await agent.get('/api/me/overview');
      expect(ovRes.status).toBe(200);
      expect(Array.isArray(ovRes.body.todaysFocus)).toBe(true);
      expect(ovRes.body.profileChecklistGroups).toHaveLength(5);
      expect(ovRes.body.yourWeek).toBeDefined();
      expect(typeof ovRes.body.heroContextLine).toBe('string');

      const roadRes = await agent.get('/api/me/career-roadmap?roleKey=software-engineering:2');
      expect(roadRes.status).toBe(200);
      expect(roadRes.body.selectedRoleKey).toBe('software-engineering:2');
      expect(roadRes.body.steps.length).toBeGreaterThan(0);

      const achBefore = await agent.get('/api/me/achievements');
      expect(achBefore.status).toBe(200);
      const beforeBadge = achBefore.body.badges.find(
        (b: { id: string }) => b.id === 'FIRST_PRACTICE',
      );
      expect(beforeBadge.earned).toBe(false);

      const incRes = await agent.post('/api/me/practice-sessions').set('x-csrf-token', csrf).send({});
      expect(incRes.status).toBe(201);
      expect(incRes.body.practiceSessionsCount).toBe(1);

      const achAfter = await agent.get('/api/me/achievements');
      expect(achAfter.status).toBe(200);
      const afterBadge = achAfter.body.badges.find(
        (b: { id: string }) => b.id === 'FIRST_PRACTICE',
      );
      expect(afterBadge.earned).toBe(true);
    });

    it('isolates Career assistant per user, returns 404 for foreign records, forbids staff, validates strict schemas, and persists/deletes cleanly', async () => {
      const c1 = await loginAs(cand1Email, pw);
      const c2 = await loginAs(cand2Email, pw);
      const hr = await loginAs(hrEmail, pw);

      // Staff cannot access candidate assistant or career endpoints (403)
      const hrAssistant = await hr.agent.get('/api/me/assistant/messages');
      expect(hrAssistant.status).toBe(403);
      const hrRoadmap = await hr.agent.get('/api/me/career-roadmap');
      expect(hrRoadmap.status).toBe(403);

      // Unknown field rejected (strict Zod)
      const unknownFieldRes = await c1.agent
        .post('/api/me/assistant/messages')
        .set('x-csrf-token', c1.csrf)
        .send({ content: 'Hello', extraInjected: true });
      expect(unknownFieldRes.status).toBe(400);

      // Foreign applicationId or unpublished draft jobId returns 404
      const foreignAppRes = await c1.agent
        .post('/api/me/assistant/messages')
        .set('x-csrf-token', c1.csrf)
        .send({ content: 'Status?', applicationId: app2Id });
      expect(foreignAppRes.status).toBe(404);

      const draftJobRes = await c1.agent
        .post('/api/me/assistant/messages')
        .set('x-csrf-token', c1.csrf)
        .send({ content: 'Summarize job', jobId: draftJobId });
      expect(draftJobRes.status).toBe(404);

      // Send real prompt as cand1 and confirm persistence & whitelisted links
      const postRes = await c1.agent
        .post('/api/me/assistant/messages')
        .set('x-csrf-token', c1.csrf)
        .send({ content: 'What skills am I missing?' });
      expect(postRes.status).toBe(201);
      expect(postRes.body.userMessage.role).toBe('USER');
      expect(postRes.body.assistantMessage.role).toBe('ASSISTANT');
      expect(postRes.body.assistantMessage.content).not.toMatch(/\bAI\b/);
      for (const act of postRes.body.assistantMessage.actions) {
        expect(isWhitelistedCandidateRoute(act.to)).toBe(true);
      }

      // cand2 cannot see cand1 messages
      const c2List = await c2.agent.get('/api/me/assistant/messages');
      expect(c2List.status).toBe(200);
      expect(c2List.body.data).toHaveLength(0);

      // Read-only test: asking to apply must not create an application row
      await c1.agent
        .post('/api/me/assistant/messages')
        .set('x-csrf-token', c1.csrf)
        .send({ content: 'apply for me to API Engineer' });
      const appsCount = await prisma.application.count({ where: { candidateId: cand1Id } });
      expect(appsCount).toBe(0);

      // cand1 history contains 4 rows (2 prompts + 2 replies)
      const c1List = await c1.agent.get('/api/me/assistant/messages');
      expect(c1List.status).toBe(200);
      expect(c1List.body.data).toHaveLength(4);

      // Delete all clears cand1 messages
      const delRes = await c1.agent.delete('/api/me/assistant/messages').set('x-csrf-token', c1.csrf);
      expect(delRes.status).toBe(200);
      expect(delRes.body.deletedCount).toBe(4);

      const c1AfterDel = await c1.agent.get('/api/me/assistant/messages');
      expect(c1AfterDel.body.data).toHaveLength(0);
    });

    it('enforces Career assistant rate limit cleanly', async () => {
      const rateUser = await loginAs(candRateEmail, pw);
      let got429 = false;
      const first = await rateUser.agent
        .post('/api/me/assistant/messages')
        .set('x-csrf-token', rateUser.csrf)
        .send({ content: 'Ping 0' });
      expect(first.status).toBe(201);

      for (let batch = 0; batch < 5 && !got429; batch += 1) {
        const responses = await Promise.all(
          Array.from({ length: 5 }, (_, idx) =>
            rateUser.agent
              .post('/api/me/assistant/messages')
              .set('x-csrf-token', rateUser.csrf)
              .send({ content: `Ping ${batch * 5 + idx + 1}` }),
          ),
        );
        for (const res of responses) {
          if (res.status === 429) {
            got429 = true;
            expect(res.body.error.code).toBe('RATE_LIMITED');
            break;
          }
          expect(res.status).toBe(201);
        }
      }
      expect(got429).toBe(true);
    });
  });
});

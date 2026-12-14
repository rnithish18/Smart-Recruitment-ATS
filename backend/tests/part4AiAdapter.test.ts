process.env.NODE_ENV = 'test';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AI_GENERATED_NOTICE } from '@ats/shared';
import { createApp } from '../src/app.js';
import {
  setAiAdapterOverrideForTest,
  type AiCompletionRequest,
  type AiTextModelAdapter,
} from '../src/assistant/aiAdapter.js';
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

describe('Part 4 Level 4 Stage 3 AI Adapter & Consent-Gated Features', () => {
  const pw = 'Part4AiTest!2026';
  const suffix = Date.now();
  let companyId = '';
  let hrId = '';
  let candId = '';
  let pubJobId = '';
  let draftJobId = '';
  const capturedPrompts: AiCompletionRequest[] = [];

  const hrEmail = `p4-hr-${suffix}@example.com`;
  const candEmail = `p4-cand-${suffix}@example.com`;

  const fakeOpenAiAdapter: AiTextModelAdapter = {
    provider: 'openai',
    async generateText(input) {
      capturedPrompts.push(input);
      if (input.systemPrompt.includes('resume improvement')) {
        return {
          provider: 'openai',
          model: 'fake-gpt',
          text: JSON.stringify({
            summary: 'Highlight measurable API latency and PostgreSQL query improvements.',
            suggestions: [
              'Lead with TypeScript and PostgreSQL projects.',
              'Quantify test coverage improvements.',
            ],
          }),
        };
      }
      if (input.systemPrompt.includes('cover letter')) {
        return {
          provider: 'openai',
          model: 'fake-gpt',
          text: 'Dear Hiring Team, I bring hands-on TypeScript and PostgreSQL experience.',
        };
      }
      if (input.systemPrompt.includes('structured interview practice')) {
        return {
          provider: 'openai',
          model: 'fake-gpt',
          text: JSON.stringify({
            questions: [
              { question: 'How did you structure database migrations?', focus: 'Data safety' },
              { question: 'Describe an API authorization bug you prevented.', focus: 'Security' },
            ],
          }),
        };
      }
      if (input.systemPrompt.includes('Draft a clear, inclusive job description')) {
        return {
          provider: 'openai',
          model: 'fake-gpt',
          text: JSON.stringify({
            descriptionDraft: 'Build reliable backend APIs with TypeScript and PostgreSQL.',
            requirementsDraft: '3+ years of Node.js, TypeScript, and relational database design.',
            suggestedSkills: ['TypeScript', 'PostgreSQL'],
          }),
        };
      }
      return {
        provider: 'openai',
        model: 'fake-gpt',
        text: 'Based on your workspace, focus on matching Backend Engineer roles.',
      };
    },
  };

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
        name: `Part4 AI Labs ${suffix}`,
        slug: `part4-ai-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
        verificationStatus: 'VERIFIED',
      },
    });
    companyId = company.id;

    const hr = await prisma.user.create({
      data: {
        email: hrEmail,
        passwordHash,
        fullName: 'Part4 HR',
        roleCode: 'HR',
        companyId,
        emailVerifiedAt: new Date(),
      },
    });
    hrId = hr.id;

    const cand = await prisma.user.create({
      data: {
        email: candEmail,
        passwordHash,
        fullName: 'Part4 Candidate',
        roleCode: 'CANDIDATE',
        companyId: null,
        emailVerifiedAt: new Date(),
        candidateProfile: {
          create: {
            phone: '+91-9876543210',
            city: 'Bengaluru',
            headline: 'Backend Developer',
            yearsExperience: 3,
            skills: ['TypeScript', 'Node.js', 'PostgreSQL'],
          },
        },
      },
    });
    candId = cand.id;

    const pubJob = await prisma.job.create({
      data: {
        companyId,
        slug: `p4-pub-${suffix}`,
        title: 'Backend Platform Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Build core backend APIs.',
        requirements: 'TypeScript and PostgreSQL.',
        skills: ['TypeScript', 'PostgreSQL'],
        status: 'PUBLISHED',
        approvalStatus: 'APPROVED',
        publishedAt: new Date(),
        createdBy: hrId,
      },
    });
    pubJobId = pubJob.id;

    const draftJob = await prisma.job.create({
      data: {
        companyId,
        slug: `p4-draft-${suffix}`,
        title: 'Internal Draft Role',
        department: 'Engineering',
        location: 'Remote',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        description: 'Draft only.',
        requirements: 'Internal.',
        status: 'DRAFT',
        createdBy: hrId,
      },
    });
    draftJobId = draftJob.id;
  });

  afterEach(() => {
    setAiAdapterOverrideForTest(null);
    capturedPrompts.length = 0;
  });

  afterAll(async () => {
    setAiAdapterOverrideForTest(null);
    await prisma.assistantMessage.deleteMany({ where: { userId: candId } });
    await prisma.job.deleteMany({ where: { companyId } });
    await prisma.user.deleteMany({ where: { id: { in: [hrId, candId] } } });
    await prisma.company.deleteMany({ where: { id: companyId } });
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('keeps offline rule-based Career assistant active and blocks all AI endpoints while AI_PROVIDER=none', async () => {
    const cfgRes = await request(app).get('/api/public/config');
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.aiProvider).toBe('none');
    expect(cfgRes.body.aiEnabled).toBe(false);
    expect(JSON.stringify(cfgRes.body)).not.toContain('AI_API_KEY');

    const { agent: candAgent, csrf: candCsrf } = await loginAs(candEmail, pw);
    const { agent: hrAgent, csrf: hrCsrf } = await loginAs(hrEmail, pw);

    // Offline rule-based assistant continues working
    const ruleRes = await candAgent
      .post('/api/me/assistant/messages')
      .set('x-csrf-token', candCsrf)
      .send({ content: 'Which jobs match my skills best?' });
    expect(ruleRes.status).toBe(201);
    expect(ruleRes.body.assistantMessage.isAiGenerated).toBe(false);
    expect(ruleRes.body.assistantMessage.aiDisclaimer).toBeNull();

    // AI endpoints must be forbidden while AI_PROVIDER=none
    const aiChatBlocked = await candAgent
      .post('/api/me/assistant/messages')
      .set('x-csrf-token', candCsrf)
      .send({ content: 'Summarise my profile', useAi: true, aiConsent: true });
    expect(aiChatBlocked.status).toBe(403);

    const resumeBlocked = await candAgent
      .post('/api/me/ai/resume-suggestions')
      .set('x-csrf-token', candCsrf)
      .send({ targetRole: 'Backend Engineer', aiConsent: true });
    expect(resumeBlocked.status).toBe(403);

    const coverBlocked = await candAgent
      .post('/api/me/ai/cover-letter-draft')
      .set('x-csrf-token', candCsrf)
      .send({ targetTitle: 'Backend Engineer', aiConsent: true });
    expect(coverBlocked.status).toBe(403);

    const mockBlocked = await candAgent
      .post('/api/me/ai/mock-interview-questions')
      .set('x-csrf-token', candCsrf)
      .send({ targetRole: 'Backend Engineer', aiConsent: true });
    expect(mockBlocked.status).toBe(403);

    const jdBlocked = await hrAgent
      .post('/api/jobs/ai-draft')
      .set('x-csrf-token', hrCsrf)
      .send({
        title: 'Backend Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        aiConsent: true,
      });
    expect(jdBlocked.status).toBe(403);
  });

  it('serves consent-gated Career assistant, resume suggestions, cover letter, and mock interview via fake provider without leaking PII', async () => {
    setAiAdapterOverrideForTest({ provider: 'openai', adapter: fakeOpenAiAdapter });

    const cfgRes = await request(app).get('/api/public/config');
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.aiProvider).toBe('openai');
    expect(cfgRes.body.aiEnabled).toBe(true);

    const { agent: candAgent, csrf: candCsrf } = await loginAs(candEmail, pw);

    // Missing consent rejected
    const missingConsent = await candAgent
      .post('/api/me/assistant/messages')
      .set('x-csrf-token', candCsrf)
      .send({ content: 'Help me prep', useAi: true, aiConsent: false });
    expect(missingConsent.status).toBe(400);

    // Extended Career assistant chat with AI + explicit consent
    const aiChat = await candAgent
      .post('/api/me/assistant/messages')
      .set('x-csrf-token', candCsrf)
      .send({ content: 'Which roles fit my skills?', useAi: true, aiConsent: true });
    expect(aiChat.status).toBe(201);
    expect(aiChat.body.assistantMessage.isAiGenerated).toBe(true);
    expect(aiChat.body.assistantMessage.aiDisclaimer).toBe(AI_GENERATED_NOTICE);

    // Resume suggestions
    const resumeRes = await candAgent
      .post('/api/me/ai/resume-suggestions')
      .set('x-csrf-token', candCsrf)
      .send({ targetRole: 'Backend Engineer', targetJobId: pubJobId, aiConsent: true });
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.label).toBe('AI');
    expect(resumeRes.body.isAiGenerated).toBe(true);
    expect(resumeRes.body.disclaimer).toBe(AI_GENERATED_NOTICE);
    expect(resumeRes.body.suggestions.length).toBeGreaterThan(0);

    // Draft job returns 404
    const draftJobLookup = await candAgent
      .post('/api/me/ai/resume-suggestions')
      .set('x-csrf-token', candCsrf)
      .send({ targetRole: 'Secret', targetJobId: draftJobId, aiConsent: true });
    expect(draftJobLookup.status).toBe(404);

    // Cover letter draft
    const coverRes = await candAgent
      .post('/api/me/ai/cover-letter-draft')
      .set('x-csrf-token', candCsrf)
      .send({ jobId: pubJobId, tone: 'concise', aiConsent: true });
    expect(coverRes.status).toBe(200);
    expect(coverRes.body.label).toBe('AI');
    expect(coverRes.body.disclaimer).toBe(AI_GENERATED_NOTICE);
    expect(coverRes.body.draft).toContain('TypeScript');

    // Mock interview questions
    const mockRes = await candAgent
      .post('/api/me/ai/mock-interview-questions')
      .set('x-csrf-token', candCsrf)
      .send({ jobId: pubJobId, count: 2, aiConsent: true });
    expect(mockRes.status).toBe(200);
    expect(mockRes.body.label).toBe('AI');
    expect(mockRes.body.questions).toHaveLength(2);

    // Verify phone/email PII never sent to model adapter
    const allPromptText = capturedPrompts.map((p) => `${p.systemPrompt} ${p.userPrompt}`).join(' ');
    expect(allPromptText).not.toContain(candEmail);
    expect(allPromptText).not.toContain('9876543210');

    // Candidate cannot access HR JD draft endpoint
    const candForbidden = await candAgent
      .post('/api/jobs/ai-draft')
      .set('x-csrf-token', candCsrf)
      .send({
        title: 'Backend Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        aiConsent: true,
      });
    expect(candForbidden.status).toBe(403);
  });

  it('allows HR job description drafting without candidate data and isolates candidate AI routes from HR', async () => {
    setAiAdapterOverrideForTest({ provider: 'openai', adapter: fakeOpenAiAdapter });
    const { agent: hrAgent, csrf: hrCsrf } = await loginAs(hrEmail, pw);

    // HR cannot invoke candidate AI endpoints
    const hrResumeBlocked = await hrAgent
      .post('/api/me/ai/resume-suggestions')
      .set('x-csrf-token', hrCsrf)
      .send({ targetRole: 'Backend', aiConsent: true });
    expect(hrResumeBlocked.status).toBe(403);

    // Rejects unknown candidate fields on HR JD draft
    const withCandField = await hrAgent
      .post('/api/jobs/ai-draft')
      .set('x-csrf-token', hrCsrf)
      .send({
        title: 'Backend Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        candidateId: candId,
        aiConsent: true,
      });
    expect(withCandField.status).toBe(400);

    // Valid HR JD draft
    const jdRes = await hrAgent
      .post('/api/jobs/ai-draft')
      .set('x-csrf-token', hrCsrf)
      .send({
        title: 'Backend Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        skills: ['TypeScript', 'PostgreSQL'],
        aiConsent: true,
      });
    expect(jdRes.status).toBe(200);
    expect(jdRes.body.label).toBe('AI');
    expect(jdRes.body.isAiGenerated).toBe(true);
    expect(jdRes.body.disclaimer).toBe(AI_GENERATED_NOTICE);
    expect(jdRes.body.descriptionDraft).toContain('TypeScript');
    expect(jdRes.body.requirementsDraft).toContain('Node.js, TypeScript');
  });
});

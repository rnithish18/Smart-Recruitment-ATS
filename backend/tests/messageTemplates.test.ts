process.env.NODE_ENV = 'test';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_MESSAGE_TEMPLATES_PER_COMPANY } from '@ats/shared';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';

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

describe('HR Message Templates API & Security', () => {
  const password = 'MsgTplPass!2026';
  const suffix = Date.now();

  let companyAId = '';
  let companyBId = '';
  let adminAId = '';
  let hrAId = '';
  let hrBId = '';
  let candXssId = '';
  let candNoIvId = '';
  let jobAId = '';
  let jobBId = '';
  let appXssId = '';
  let appNoIvId = '';

  const emails = {
    adminA: `mt-admin-a-${suffix}@example.com`,
    hrA: `mt-hr-a-${suffix}@example.com`,
    hrB: `mt-hr-b-${suffix}@example.com`,
    candXss: `mt-cand-xss-${suffix}@example.com`,
    candNoIv: `mt-cand-noiv-${suffix}@example.com`,
  };

  beforeAll(async () => {
    const hash = await argon2.hash(password, { type: argon2.argon2id });

    const cA = await prisma.company.create({
      data: {
        name: 'Kaveri Cloud Labs',
        slug: `kaveri-mt-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
    const cB = await prisma.company.create({
      data: {
        name: 'Deccan Freight Corp',
        slug: `deccan-mt-${suffix}`,
        timeZone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
    companyAId = cA.id;
    companyBId = cB.id;

    const adminA = await prisma.user.create({
      data: {
        email: emails.adminA,
        passwordHash: hash,
        fullName: 'Meenakshi Rao',
        roleCode: 'ADMIN',
        companyId: companyAId,
        emailVerifiedAt: new Date(),
      },
    });
    const hrA = await prisma.user.create({
      data: {
        email: emails.hrA,
        passwordHash: hash,
        fullName: 'Arvind Deshmukh',
        roleCode: 'HR',
        companyId: companyAId,
        emailVerifiedAt: new Date(),
      },
    });
    const hrB = await prisma.user.create({
      data: {
        email: emails.hrB,
        passwordHash: hash,
        fullName: 'Farah Khan',
        roleCode: 'HR',
        companyId: companyBId,
        emailVerifiedAt: new Date(),
      },
    });
    const candXss = await prisma.user.create({
      data: {
        email: emails.candXss,
        passwordHash: hash,
        fullName: 'Kavita <script>alert(1)</script> Nair',
        roleCode: 'CANDIDATE',
        emailVerifiedAt: new Date(),
      },
    });
    const candNoIv = await prisma.user.create({
      data: {
        email: emails.candNoIv,
        passwordHash: hash,
        fullName: 'Devendra Kulkarni',
        roleCode: 'CANDIDATE',
        emailVerifiedAt: new Date(),
      },
    });
    adminAId = adminA.id;
    hrAId = hrA.id;
    hrBId = hrB.id;
    candXssId = candXss.id;
    candNoIvId = candNoIv.id;

    const [res1, res2] = await Promise.all([
      prisma.resume.create({
        data: {
          candidateId: candXssId,
          storageKey: `mt-r1-${suffix}.pdf`,
          originalName: 'cv1.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: `a${suffix}`.padEnd(64, '0').slice(0, 64),
        },
      }),
      prisma.resume.create({
        data: {
          candidateId: candNoIvId,
          storageKey: `mt-r2-${suffix}.pdf`,
          originalName: 'cv2.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: `b${suffix}`.padEnd(64, '0').slice(0, 64),
        },
      }),
    ]);

    const jobA = await prisma.job.create({
      data: {
        companyId: companyAId,
        createdBy: hrAId,
        slug: `mt-job-a-${suffix}`,
        title: 'Backend Engineer',
        department: 'Platform',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Design resilient APIs and SQL schemas cleanly.',
        requirements: 'TypeScript, PostgreSQL, Vitest.',
        status: 'PUBLISHED',
        approvalStatus: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    const jobB = await prisma.job.create({
      data: {
        companyId: companyBId,
        createdBy: hrBId,
        slug: `mt-job-b-${suffix}`,
        title: 'Operations Coordinator',
        department: 'Logistics',
        location: 'Pune',
        workMode: 'ONSITE',
        employmentType: 'FULL_TIME',
        description: 'Coordinate warehouse dispatch workflows accurately.',
        requirements: 'SQL and route scheduling.',
        status: 'PUBLISHED',
        approvalStatus: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    jobAId = jobA.id;
    jobBId = jobB.id;

    const appXss = await prisma.application.create({
      data: {
        jobId: jobAId,
        candidateId: candXssId,
        resumeId: res1.id,
        status: 'INTERVIEW',
        version: 1,
        history: {
          create: [{ toStatus: 'INTERVIEW', actor: { connect: { id: hrAId } } }],
        },
      },
    });
    const appNoIv = await prisma.application.create({
      data: {
        jobId: jobAId,
        candidateId: candNoIvId,
        resumeId: res2.id,
        status: 'SCREENING',
        version: 1,
        history: {
          create: [{ toStatus: 'SCREENING', actor: { connect: { id: hrAId } } }],
        },
      },
    });
    appXssId = appXss.id;
    appNoIvId = appNoIv.id;

    const startsAt = new Date('2026-12-28T05:30:00.000Z');
    const endsAt = new Date('2026-12-28T06:15:00.000Z');
    await prisma.interview.create({
      data: {
        applicationId: appXssId,
        createdBy: hrAId,
        title: 'Technical architecture round',
        type: 'VIDEO',
        startsAt,
        endsAt,
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/mt-round',
        status: 'SCHEDULED',
        participants: { create: [{ userId: hrAId }] },
      },
    });
  });

  afterAll(async () => {
    await prisma.activityLog.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.notification.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.inAppNotification.deleteMany({
      where: { userId: { in: [adminAId, hrAId, hrBId, candXssId, candNoIvId] } },
    });
    await prisma.messageTemplate.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.application.deleteMany({ where: { jobId: { in: [jobAId, jobBId] } } });
    await prisma.resume.deleteMany({ where: { candidateId: { in: [candXssId, candNoIvId] } } });
    await prisma.job.deleteMany({ where: { companyId: { in: [companyAId, companyBId] } } });
    await prisma.user.deleteMany({
      where: { id: { in: [adminAId, hrAId, hrBId, candXssId, candNoIvId] } },
    });
    await prisma.company.deleteMany({ where: { id: { in: [companyAId, companyBId] } } });
  });

  it('seeds starter templates idempotently, blocks candidates (403), and isolates companies (404)', async () => {
    const candClient = await loginAs(emails.candNoIv, password);
    const hrAClient = await loginAs(emails.hrA, password);
    const hrBClient = await loginAs(emails.hrB, password);

    // Candidate cannot read, create, update, delete, or preview templates
    const candList = await candClient.agent.get('/api/message-templates');
    expect(candList.status).toBe(403);

    const candCreate = await candClient.agent
      .post('/api/message-templates')
      .set('x-csrf-token', candClient.csrf)
      .send({
        category: 'GENERAL',
        name: 'Forbidden',
        subject: 'Nope',
        body: 'Should fail cleanly.',
      });
    expect(candCreate.status).toBe(403);

    const candPreview = await candClient.agent
      .post(`/api/applications/${appXssId}/message-templates/preview`)
      .set('x-csrf-token', candClient.csrf)
      .send({ subject: 'Hi', body: 'Hello {candidate_name}' });
    expect(candPreview.status).toBe(403);

    // First HR A list call seeds 4 starter templates idempotently
    const list1 = await hrAClient.agent.get('/api/message-templates');
    expect(list1.status).toBe(200);
    expect(list1.body.data).toHaveLength(4);
    expect(list1.body.meta.totalCount).toBe(4);
    expect(list1.body.meta.maxTemplates).toBe(MAX_MESSAGE_TEMPLATES_PER_COMPANY);

    // Starter rejection template stays respectful with zero scores/ranking/AI wording
    const politeRejection = (
      list1.body.data as Array<{
        id: string;
        category: string;
        name: string;
        subject: string;
        body: string;
      }>
    ).find((t) => t.category === 'POLITE_REJECTION');
    expect(politeRejection).toBeDefined();
    expect(`${politeRejection!.subject} ${politeRejection!.body}`).not.toMatch(/\b(AI|score|rank)\b/i);

    // Second list call does not duplicate starter templates
    const list2 = await hrAClient.agent.get('/api/message-templates');
    expect(list2.status).toBe(200);
    expect(list2.body.data).toHaveLength(4);

    // Cross-company isolation: Company B cannot update, delete, or preview Company A template/app (404)
    const targetId = list1.body.data[0].id as string;
    const wrongPatch = await hrBClient.agent
      .patch(`/api/message-templates/${targetId}`)
      .set('x-csrf-token', hrBClient.csrf)
      .send({ name: 'Cross tenant steal' });
    expect(wrongPatch.status).toBe(404);

    const wrongDelete = await hrBClient.agent
      .delete(`/api/message-templates/${targetId}`)
      .set('x-csrf-token', hrBClient.csrf);
    expect(wrongDelete.status).toBe(404);

    const wrongAppPreview = await hrBClient.agent
      .post(`/api/applications/${appXssId}/message-templates/preview`)
      .set('x-csrf-token', hrBClient.csrf)
      .send({ subject: 'Sub', body: 'Hello {candidate_name}' });
    expect(wrongAppPreview.status).toBe(404);

    const foreignTemplatePreview = await hrBClient.agent
      .post(`/api/applications/${appXssId}/message-templates/preview`)
      .set('x-csrf-token', hrBClient.csrf)
      .send({ templateId: targetId });
    expect(foreignTemplatePreview.status).toBe(404);
  });

  it('escapes candidate markup, warns without raw braces, never auto-sends on preview, and preserves sent messages on delete', async () => {
    const adminAClient = await loginAs(emails.adminA, password);

    const createRes = await adminAClient.agent
      .post('/api/message-templates')
      .set('x-csrf-token', adminAClient.csrf)
      .send({
        category: 'INTERVIEW_INVITATION',
        name: 'Custom slot invite',
        subject: 'Update for {job_title} ({company_name})',
        body: 'Hi {candidate_name}, join us at {interview_time}. Ref {unknown_tag}.',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.warnings).toHaveLength(1);
    expect(createRes.body.warnings[0].code).toBe('UNKNOWN_PLACEHOLDER');
    const tplId = createRes.body.template.id as string;

    const msgCountBefore = await prisma.applicationMessage.count({
      where: { applicationId: appXssId },
    });
    const histCountBefore = await prisma.applicationStatusHistory.count({
      where: { applicationId: appXssId },
    });
    const notifCountBefore = await prisma.notification.count({
      where: { companyId: companyAId },
    });

    // Preview against app WITH scheduled interview and XSS candidate name
    const previewRes = await adminAClient.agent
      .post(`/api/applications/${appXssId}/message-templates/preview`)
      .set('x-csrf-token', adminAClient.csrf)
      .send({ templateId: tplId });
    expect(previewRes.status).toBe(200);
    const rendered = previewRes.body.rendered as {
      renderedSubject: string;
      renderedBody: string;
      chatDraft: string;
      stageNoteDraft: string;
      unknownPlaceholders: string[];
      missingPlaceholders: string[];
      warnings: Array<{ code: string; placeholder?: string }>;
    };
    expect(rendered.renderedBody).not.toContain('<script>');
    expect(rendered.renderedBody).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(rendered.renderedBody).toContain('Asia/Kolkata');
    expect(rendered.unknownPlaceholders).toEqual(['unknown_tag']);
    expect(rendered.missingPlaceholders).toEqual([]);
    expect(rendered.chatDraft).not.toContain('{');
    expect(rendered.chatDraft).not.toContain('}');
    expect(rendered.stageNoteDraft).not.toContain('{');
    expect(rendered.stageNoteDraft).not.toContain('}');

    // Confirm nothing was sent automatically without explicit HR confirmation
    expect(await prisma.applicationMessage.count({ where: { applicationId: appXssId } })).toBe(
      msgCountBefore,
    );
    expect(
      await prisma.applicationStatusHistory.count({ where: { applicationId: appXssId } }),
    ).toBe(histCountBefore);
    expect(await prisma.notification.count({ where: { companyId: companyAId } })).toBe(
      notifCountBefore,
    );

    // Preview against app WITHOUT scheduled interview -> missing {interview_time} warning, no raw braces
    const missingPreviewRes = await adminAClient.agent
      .post(`/api/applications/${appNoIvId}/message-templates/preview`)
      .set('x-csrf-token', adminAClient.csrf)
      .send({ templateId: tplId });
    expect(missingPreviewRes.status).toBe(200);
    expect(missingPreviewRes.body.rendered.missingPlaceholders).toEqual(['interview_time']);
    expect(missingPreviewRes.body.rendered.unknownPlaceholders).toEqual(['unknown_tag']);
    expect(missingPreviewRes.body.rendered.chatDraft).not.toContain('{');
    expect(missingPreviewRes.body.rendered.chatDraft).not.toContain('}');

    // HR edits and explicitly sends a message and stage-change note using rendered draft
    const confirmedChatBody = `${rendered.chatDraft} Confirmed by HR.`;
    const sendChatRes = await adminAClient.agent
      .post(`/api/applications/${appXssId}/messages`)
      .set('x-csrf-token', adminAClient.csrf)
      .send({ body: confirmedChatBody });
    expect(sendChatRes.status).toBe(201);

    const confirmedStageNote = `${rendered.stageNoteDraft} Ready for selection.`.slice(0, 950);
    const stageRes = await adminAClient.agent
      .post(`/api/applications/${appNoIvId}/transitions`)
      .set('x-csrf-token', adminAClient.csrf)
      .send({
        toStatus: 'INTERVIEW',
        version: 1,
        reason: confirmedStageNote,
      });
    expect(stageRes.status).toBe(200);

    // Deleting the template does NOT change sent messages or status history notes
    const delRes = await adminAClient.agent
      .delete(`/api/message-templates/${tplId}`)
      .set('x-csrf-token', adminAClient.csrf);
    expect(delRes.status).toBe(200);

    const storedMsg = await prisma.applicationMessage.findFirst({
      where: { applicationId: appXssId, body: confirmedChatBody },
    });
    expect(storedMsg).not.toBeNull();
    expect(storedMsg?.body).toBe(confirmedChatBody);

    const storedHist = await prisma.applicationStatusHistory.findFirst({
      where: { applicationId: appNoIvId, toStatus: 'INTERVIEW' },
      orderBy: { createdAt: 'desc' },
    });
    expect(storedHist?.reason).toBe(confirmedStageNote);
  });

  it('enforces length limits, duplicate name conflict, and max company template count limit cleanly', async () => {
    const hrBClient = await loginAs(emails.hrB, password);

    // Reject oversized subject / unknown fields (400)
    const badLen = await hrBClient.agent
      .post('/api/message-templates')
      .set('x-csrf-token', hrBClient.csrf)
      .send({
        category: 'GENERAL',
        name: 'Too long subject',
        subject: 's'.repeat(101),
        body: 'Valid message body here.',
      });
    expect(badLen.status).toBe(400);

    const extraField = await hrBClient.agent
      .post('/api/message-templates')
      .set('x-csrf-token', hrBClient.csrf)
      .send({
        category: 'GENERAL',
        name: 'Extra field attempt',
        subject: 'Valid subject',
        body: 'Valid message body here.',
        companyId: companyAId,
      });
    expect(extraField.status).toBe(400);

    // Duplicate starter name rejected (409)
    const listB = await hrBClient.agent.get('/api/message-templates');
    expect(listB.status).toBe(200);
    const dupRes = await hrBClient.agent
      .post('/api/message-templates')
      .set('x-csrf-token', hrBClient.csrf)
      .send({
        category: 'GENERAL',
        name: 'interview invitation',
        subject: 'Another subject',
        body: 'Duplicate name should return conflict.',
      });
    expect(dupRes.status).toBe(409);

    // Fill up to MAX_MESSAGE_TEMPLATES_PER_COMPANY (25) cleanly and reject #26 with 409
    const existingCount = listB.body.data.length as number;
    for (let i = existingCount; i < MAX_MESSAGE_TEMPLATES_PER_COMPANY; i++) {
      const r = await hrBClient.agent
        .post('/api/message-templates')
        .set('x-csrf-token', hrBClient.csrf)
        .send({
          category: 'GENERAL',
          name: `Limit test template ${i + 1}`,
          subject: `Subject line ${i + 1}`,
          body: `Body text for limit template ${i + 1}.`,
        });
      expect(r.status).toBe(201);
    }

    const overCap = await hrBClient.agent
      .post('/api/message-templates')
      .set('x-csrf-token', hrBClient.csrf)
      .send({
        category: 'GENERAL',
        name: 'Template 26 overflow',
        subject: 'Should be rejected',
        body: 'Exceeds company maximum template cap cleanly.',
      });
    expect(overCap.status).toBe(409);

    // Delete all templates in Company B and verify starter templates do NOT come back on reload
    const allB = await hrBClient.agent.get('/api/message-templates');
    for (const row of allB.body.data as Array<{ id: string }>) {
      const del = await hrBClient.agent
        .delete(`/api/message-templates/${row.id}`)
        .set('x-csrf-token', hrBClient.csrf);
      expect(del.status).toBe(200);
    }
    const emptyB = await hrBClient.agent.get('/api/message-templates');
    expect(emptyB.status).toBe(200);
    expect(emptyB.body.data).toHaveLength(0);
  });
});

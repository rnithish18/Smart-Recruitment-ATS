process.env.NODE_ENV = 'test';
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (err: Error | null, body: Buffer) => void,
) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
  res.on('error', (err) => callback(err, Buffer.alloc(0)));
}

function buildValidDocx(text: string): Buffer {
  const zip = new AdmZip();
  zip.addFile(
    '[Content_Types].xml',
    Buffer.from(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
    ),
  );
  zip.addFile(
    'word/document.xml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
    ),
  );
  return zip.toBuffer();
}

describe('Roadmap Complete Features (Parts 1–9)', () => {
  const pw = 'RoadmapTest!2026';
  const suffix = Date.now();

  let companyAId = '';
  let companyBId = '';
  let hrAId = '';
  let hrBId = '';
  let cand1Id = '';
  let cand2Id = '';
  let pubJobId = '';
  let pubSimilarJobId = '';
  let draftJobId = '';
  let pubJobSlug = '';
  let draftJobSlug = '';
  let app1Id = '';
  let app2Id = '';
  let interview1Id = '';
  let pdfResumeId = '';
  let docxResumeId = '';
  let eduId = '';
  let expId = '';
  let projId = '';
  let certId = '';
  let idDocId = '';
  let eduDocId = '';
  const createdFiles: string[] = [];
  let clients: {
    hrA: { agent: ReturnType<typeof request.agent>; csrf: string };
    hrB: { agent: ReturnType<typeof request.agent>; csrf: string };
    cand1: { agent: ReturnType<typeof request.agent>; csrf: string };
    cand2: { agent: ReturnType<typeof request.agent>; csrf: string };
  };

  beforeAll(async () => {
    for (const r of [
      { code: 'ADMIN' as const, label: 'Administrator' },
      { code: 'HR' as const, label: 'HR Recruiter' },
      { code: 'CANDIDATE' as const, label: 'Candidate' },
    ]) {
      await prisma.role.upsert({ where: { code: r.code }, update: {}, create: r });
    }

    const [cA, cB] = await Promise.all([
      prisma.company.create({
        data: { name: `RM Co A ${suffix}`, slug: `rm-a-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
      prisma.company.create({
        data: { name: `RM Co B ${suffix}`, slug: `rm-b-${suffix}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
      }),
    ]);
    companyAId = cA.id;
    companyBId = cB.id;

    const hash = await argon2.hash(pw, { type: argon2.argon2id });
    const [hrA, hrB, cand1, cand2] = await Promise.all([
      prisma.user.create({
        data: { email: `rm-hra-${suffix}@example.com`, passwordHash: hash, fullName: 'RM HR A', roleCode: 'HR', companyId: companyAId },
      }),
      prisma.user.create({
        data: { email: `rm-hrb-${suffix}@example.com`, passwordHash: hash, fullName: 'RM HR B', roleCode: 'HR', companyId: companyBId },
      }),
      prisma.user.create({
        data: {
          email: `rm-c1-${suffix}@example.com`,
          passwordHash: hash,
          fullName: 'RM Candidate One',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Full Stack Engineer',
              yearsExperience: 4,
              skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'React'],
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: `rm-c2-${suffix}@example.com`,
          passwordHash: hash,
          fullName: 'RM Candidate Two',
          roleCode: 'CANDIDATE',
          companyId: null,
          candidateProfile: {
            create: {
              city: 'Pune',
              headline: 'QA Engineer',
              yearsExperience: 2,
              skills: ['Playwright', 'SQL'],
            },
          },
        },
      }),
    ]);
    hrAId = hrA.id;
    hrBId = hrB.id;
    cand1Id = cand1.id;
    cand2Id = cand2.id;

    pubJobSlug = `rm-pub-${suffix}`;
    draftJobSlug = `rm-draft-${suffix}`;

    const [pubJob, simJob, draftJob] = await Promise.all([
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrAId,
          slug: pubJobSlug,
          title: `Platform Engineer ${suffix}`,
          department: `Platform Engineering ${suffix}`,
          location: 'Bengaluru',
          workMode: 'REMOTE',
          employmentType: 'FULL_TIME',
          skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Docker'],
          minExperienceYears: 3,
          salaryMin: 1800000,
          salaryMax: 2600000,
          salaryCurrency: 'INR',
          description: 'Build distributed services and database migrations.',
          requirements: 'Three years with Node.js and PostgreSQL.',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
          closingAt: new Date(Date.now() + 14 * 86_400_000),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrAId,
          slug: `rm-sim-${suffix}`,
          title: `API Reliability Engineer ${suffix}`,
          department: `Platform Engineering ${suffix}`,
          location: 'Hyderabad',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Docker'],
          minExperienceYears: 2,
          salaryMin: 1500000,
          salaryMax: 2100000,
          salaryCurrency: 'INR',
          description: 'Own API SLAs and PostgreSQL query performance.',
          requirements: 'Experience with TypeScript services.',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
          closingAt: new Date(Date.now() + 5 * 86_400_000),
        },
      }),
      prisma.job.create({
        data: {
          companyId: companyAId,
          createdBy: hrAId,
          slug: draftJobSlug,
          title: `Hidden Draft Role ${suffix}`,
          department: 'Security',
          location: 'Mumbai',
          workMode: 'ONSITE',
          employmentType: 'FULL_TIME',
          skills: ['Security'],
          description: 'Unpublished draft role.',
          requirements: 'Security experience.',
          status: 'DRAFT',
        },
      }),
    ]);

    pubJobId = pubJob.id;
    pubSimilarJobId = simJob.id;
    draftJobId = draftJob.id;

    const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
    const resDir = path.join(uploadRoot, 'resumes');
    fs.mkdirSync(resDir, { recursive: true });

    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
    const pdfKey = `resumes/rm-test-${suffix}.pdf`;
    fs.writeFileSync(path.join(uploadRoot, pdfKey), pdfBuf);
    createdFiles.push(path.join(uploadRoot, pdfKey));
    const pdfResume = await prisma.resume.create({
      data: {
        candidateId: cand1Id,
        storageKey: pdfKey,
        originalName: 'rm-resume.pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdfBuf.length,
        sha256: `rm-pdf-${suffix}`,
        isDefault: true,
      },
    });
    pdfResumeId = pdfResume.id;

    const docxBuf = buildValidDocx('RM Candidate One TypeScript PostgreSQL');
    const docxKey = `resumes/rm-test-${suffix}.docx`;
    fs.writeFileSync(path.join(uploadRoot, docxKey), docxBuf);
    createdFiles.push(path.join(uploadRoot, docxKey));
    const docxResume = await prisma.resume.create({
      data: {
        candidateId: cand1Id,
        storageKey: docxKey,
        originalName: 'rm-resume.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: docxBuf.length,
        sha256: `rm-docx-${suffix}`,
      },
    });
    docxResumeId = docxResume.id;

    const cand2Resume = await prisma.resume.create({
      data: {
        candidateId: cand2Id,
        storageKey: `resumes/rm-test-c2-${suffix}.pdf`,
        originalName: 'rm-c2-resume.pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdfBuf.length,
        sha256: `rm-c2-pdf-${suffix}`,
        isDefault: true,
      },
    });

    const templateA = await prisma.offerTemplate.create({
      data: {
        companyId: companyAId,
        name: `RM Offer Template ${suffix}`,
        body: 'Offer for {{candidate_name}} — {{job_title}}.',
        status: 'APPROVED',
        createdBy: hrAId,
        approvedBy: hrAId,
        approvedAt: new Date(),
      },
    });

    const [a1, a2] = await Promise.all([
      prisma.application.create({
        data: {
          job: { connect: { id: pubJobId } },
          candidate: { connect: { id: cand1Id } },
          resume: { connect: { id: pdfResumeId } },
          status: 'HIRED',
          history: {
            create: [
              { fromStatus: null, toStatus: 'APPLIED', changedBy: cand1Id },
              {
                fromStatus: 'APPLIED',
                toStatus: 'INTERVIEW',
                changedBy: hrAId,
                reason: 'CONFIDENTIAL_INTERNAL_HR_NOTE_DO_NOT_LEAK',
              },
              { fromStatus: 'INTERVIEW', toStatus: 'HIRED', changedBy: hrAId },
            ],
          },
          offer: {
            create: {
              templateId: templateA.id,
              issuedBy: hrAId,
              status: 'ACCEPTED',
              salary: 2400000,
              currency: 'INR',
              startDate: new Date(Date.now() + 21 * 86_400_000),
              letterSnapshot: 'Accepted offer snapshot for RM Candidate One.',
              issuedAt: new Date(Date.now() - 86_400_000),
              respondedAt: new Date(),
            },
          },
        },
      }),
      prisma.application.create({
        data: {
          job: { connect: { id: pubJobId } },
          candidate: { connect: { id: cand2Id } },
          resume: { connect: { id: cand2Resume.id } },
          status: 'INTERVIEW',
          history: { create: { fromStatus: null, toStatus: 'APPLIED', changedBy: cand2Id } },
        },
      }),
    ]);
    app1Id = a1.id;
    app2Id = a2.id;

    const iv1 = await prisma.interview.create({
      data: {
        applicationId: app1Id,
        createdBy: hrAId,
        title: 'System Design Round',
        type: 'VIDEO',
        startsAt: new Date(Date.now() + 2 * 3_600_000),
        endsAt: new Date(Date.now() + 3 * 3_600_000),
        timeZone: 'Asia/Kolkata',
        locationOrLink: 'https://meet.example.com/rm-round-1',
        status: 'COMPLETED',
        participants: { create: { userId: hrAId } },
        feedback: {
          create: {
            authorId: hrAId,
            rating: 5,
            recommendation: 'STRONG_YES',
            notes: 'INTERNAL_PANELIST_SCORE_5_NOTES_PRIVATE',
          },
        },
      },
    });
    interview1Id = iv1.id;

    clients = {
      hrA: await loginAs(`rm-hra-${suffix}@example.com`, pw),
      hrB: await loginAs(`rm-hrb-${suffix}@example.com`, pw),
      cand1: await loginAs(`rm-c1-${suffix}@example.com`, pw),
      cand2: await loginAs(`rm-c2-${suffix}@example.com`, pw),
    };
  }, 45_000);

  afterAll(async () => {
    for (const filePath of createdFiles) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    if (app1Id) {
      const onboardingDocs = await prisma.onboardingDocument.findMany({
        where: { applicationId: app1Id },
        select: { storageKey: true },
      });
      const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
      for (const d of onboardingDocs) {
        const fullPath = path.join(uploadRoot, d.storageKey);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }
    }

    const companyIds = [companyAId, companyBId].filter(Boolean);
    const jobIds = [pubJobId, pubSimilarJobId, draftJobId].filter(Boolean);
    const userIds = [hrAId, hrBId, cand1Id, cand2Id].filter(Boolean);
    if (companyIds.length > 0) {
      await prisma.notification.deleteMany({ where: { companyId: { in: companyIds } } });
      await prisma.activityLog.deleteMany({ where: { companyId: { in: companyIds } } });
    }
    if (jobIds.length > 0) {
      await prisma.application.deleteMany({ where: { jobId: { in: jobIds } } });
      await prisma.job.deleteMany({ where: { id: { in: jobIds } } });
    }
    if (companyIds.length > 0) {
      await prisma.offerTemplate.deleteMany({ where: { companyId: { in: companyIds } } });
    }
    if (userIds.length > 0) {
      await prisma.inAppNotification.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.resume.deleteMany({ where: { candidateId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (companyIds.length > 0) {
      await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
    }
    await prisma.$disconnect();
    await pgPool.end();
  });

  it('persists sidebar collapsed preference per user and validates strict input', async () => {
    const unauth = await request(app).patch('/api/me/sidebar').send({ collapsed: true });
    expect(unauth.status).toBe(403); // CSRF check first, then auth

    const cand1 = clients.cand1;
    const badRes = await cand1.agent
      .patch('/api/me/sidebar')
      .set('x-csrf-token', cand1.csrf)
      .send({ collapsed: true, extraField: 'hack' });
    expect(badRes.status).toBe(400);

    const okRes = await cand1.agent
      .patch('/api/me/sidebar')
      .set('x-csrf-token', cand1.csrf)
      .send({ collapsed: true });
    expect(okRes.status).toBe(200);
    expect(okRes.body.sidebarCollapsed).toBe(true);

    const meRes = await cand1.agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.sidebarCollapsed).toBe(true);
  });

  it('enforces honest trend gating and serves candidate insights + public job filters + similar jobs', async () => {
    const cand1 = clients.cand1;
    const dashRes = await cand1.agent.get('/api/me/overview');
    expect(dashRes.status).toBe(200);
    // Less than 5 prior 7-day data points -> changePercent must be null, never invented
    expect(dashRes.body.trends?.applications?.changePercent ?? null).toBeNull();
    expect(dashRes.body.careerInsights).toBeDefined();

    const filteredRes = await request(app).get(
      `/api/public/jobs?salaryMin=1700000&expLevel=MID&sort=closingSoon&q=${encodeURIComponent(String(suffix))}`,
    );
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data.some((j: { id: string }) => j.id === pubJobId)).toBe(true);
    expect(filteredRes.body.data.some((j: { id: string }) => j.id === draftJobId)).toBe(false);

    const detailRes = await request(app).get(`/api/public/jobs/${pubJobSlug}`);
    expect(detailRes.status).toBe(200);
    expect(
      detailRes.body.job.similarJobs.some((s: { id: string }) => s.id === pubSimilarJobId),
    ).toBe(true);
  });

  it('serves application PDF summary cleanly without leaking internal notes and enforces 404 ownership', async () => {
    const cand1 = clients.cand1;
    const cand2 = clients.cand2;

    const crossPdf = await cand2.agent.get(`/api/me/applications/${app1Id}/pdf`);
    expect(crossPdf.status).toBe(404);
    expect(app2Id).toBeTruthy();

    const ownPdf = await cand1.agent
      .get(`/api/me/applications/${app1Id}/pdf`)
      .buffer(true)
      .parse(binaryParser);
    expect(ownPdf.status).toBe(200);
    expect(ownPdf.headers['content-type']).toContain('application/pdf');
    expect((ownPdf.body as Buffer).subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect((ownPdf.body as Buffer).toString('latin1')).not.toContain(
      'CONFIDENTIAL_INTERNAL_HR_NOTE_DO_NOT_LEAK',
    );
  });

  it('persists interview prep checklists and gates shared candidate summary strictly without leaking ratings or panel notes', async () => {
    const cand1 = clients.cand1;
    const cand2 = clients.cand2;
    const hrA = clients.hrA;
    const hrB = clients.hrB;

    // Cross-candidate checklist blocked with 404
    const crossChecklist = await cand2.agent
      .put(`/api/me/interviews/${interview1Id}/checklist`)
      .set('x-csrf-token', cand2.csrf)
      .send({ reviewJobDescription: true });
    expect(crossChecklist.status).toBe(404);

    const checkRes = await cand1.agent
      .put(`/api/me/interviews/${interview1Id}/checklist`)
      .set('x-csrf-token', cand1.csrf)
      .send({ reviewJobDescription: true, practisedQuestions: true });
    expect(checkRes.status).toBe(200);
    expect(checkRes.body.checklist.reviewJobDescription).toBe(true);

    // Before HR opt-in: candidate sees zero feedback or shared summary
    const beforeList = await cand1.agent.get('/api/me/interviews');
    expect(beforeList.status).toBe(200);
    const ivBefore = beforeList.body.data.find((i: { id: string }) => i.id === interview1Id);
    expect(ivBefore.sharedSummary).toBeNull();
    expect(JSON.stringify(beforeList.body)).not.toContain('INTERNAL_PANELIST_SCORE_5_NOTES_PRIVATE');
    expect(JSON.stringify(beforeList.body)).not.toContain('STRONG_YES');

    // Other company HR gets 404
    const crossShare = await hrB.agent
      .patch(`/api/interviews/${interview1Id}/shared-summary`)
      .set('x-csrf-token', hrB.csrf)
      .send({ shareWithCandidate: true, summary: 'Cross company test' });
    expect(crossShare.status).toBe(404);

    // Owning HR opts in
    const shareRes = await hrA.agent
      .patch(`/api/interviews/${interview1Id}/shared-summary`)
      .set('x-csrf-token', hrA.csrf)
      .send({ shareWithCandidate: true, summary: 'Clear API design thinking and concise tradeoffs.' });
    expect(shareRes.status).toBe(200);

    // Candidate now sees ONLY the shared summary text, never numeric rating or panel notes
    const afterList = await cand1.agent.get('/api/me/interviews');
    const ivAfter = afterList.body.data.find((i: { id: string }) => i.id === interview1Id);
    expect(ivAfter.sharedSummary).toBe('Clear API design thinking and concise tradeoffs.');
    expect(ivAfter.feedbackAvailable).toBe(true);
    expect(ivAfter.feedback).toBeUndefined();
    expect(JSON.stringify(afterList.body)).not.toContain('INTERNAL_PANELIST_SCORE_5_NOTES_PRIVATE');
    expect(JSON.stringify(afterList.body)).not.toContain('STRONG_YES');
  });

  it('enforces onboarding doc signature checks, 404 isolation, re-upload flow, strict forms (no bank fields), and completion certificate gate', async () => {
    const cand1 = clients.cand1;
    const cand2 = clients.cand2;
    const hrA = clients.hrA;
    const hrB = clients.hrB;

    // Certificate before completion -> 409
    const earlyCert = await cand1.agent.get(`/api/me/onboarding/${app1Id}/certificate.pdf`);
    expect(earlyCert.status).toBe(409);

    // Fake file claiming PDF extension rejected by file-signature check
    const forgedUpload = await cand1.agent
      .post(`/api/me/onboarding/${app1Id}/documents/ID_PROOF`)
      .set('x-csrf-token', cand1.csrf)
      .attach('file', Buffer.from('NOT_A_REAL_PDF_OR_IMAGE'), {
        filename: 'fake-id.pdf',
        contentType: 'application/pdf',
      });
    expect(forgedUpload.status).toBe(415);

    // Valid PDF signature accepted for ID_PROOF & EDUCATION_CERTIFICATE
    const idUp = await cand1.agent
      .post(`/api/me/onboarding/${app1Id}/documents/ID_PROOF`)
      .set('x-csrf-token', cand1.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%ID-PROOF\n%%EOF'), {
        filename: 'id-proof.pdf',
        contentType: 'application/pdf',
      });
    expect(idUp.status).toBe(201);
    idDocId = idUp.body.document.id;

    const eduUp = await cand1.agent
      .post(`/api/me/onboarding/${app1Id}/documents/EDUCATION_CERTIFICATE`)
      .set('x-csrf-token', cand1.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%DEGREE\n%%EOF'), {
        filename: 'degree.pdf',
        contentType: 'application/pdf',
      });
    expect(eduUp.status).toBe(201);
    eduDocId = eduUp.body.document.id;

    // Cross-candidate & cross-company downloads return 404
    expect((await cand2.agent.get(`/api/me/onboarding/documents/${idDocId}/file`)).status).toBe(404);
    expect((await hrB.agent.get(`/api/onboarding/documents/${idDocId}/file`)).status).toBe(404);

    // Owning HR can download securely
    const hrDownload = await hrA.agent.get(`/api/onboarding/documents/${idDocId}/file`);
    expect(hrDownload.status).toBe(200);
    expect(hrDownload.headers['x-content-type-options']).toBe('nosniff');

    // HR requests re-upload on ID proof, candidate re-uploads, HR verifies both
    const reuploadReq = await hrA.agent
      .post(`/api/onboarding/documents/${idDocId}/review`)
      .set('x-csrf-token', hrA.csrf)
      .send({ action: 'REQUEST_REUPLOAD', note: 'Photo edge cut off, please upload clearer scan.' });
    expect(reuploadReq.status).toBe(200);

    const idReup = await cand1.agent
      .post(`/api/me/onboarding/${app1Id}/documents/ID_PROOF`)
      .set('x-csrf-token', cand1.csrf)
      .attach('file', Buffer.from('%PDF-1.4\n%CLEAR-ID\n%%EOF'), {
        filename: 'clear-id.pdf',
        contentType: 'application/pdf',
      });
    expect(idReup.status).toBe(201);

    expect(
      (
        await hrA.agent
          .post(`/api/onboarding/documents/${idReup.body.document.id}/review`)
          .set('x-csrf-token', hrA.csrf)
          .send({ action: 'VERIFY' })
      ).status,
    ).toBe(200);
    expect(
      (
        await hrA.agent
          .post(`/api/onboarding/documents/${eduDocId}/review`)
          .set('x-csrf-token', hrA.csrf)
          .send({ action: 'VERIFY' })
      ).status,
    ).toBe(200);

    // Reject unknown/bank fields on Employee Info form
    const badForm = await cand1.agent
      .put(`/api/me/onboarding/${app1Id}/form`)
      .set('x-csrf-token', cand1.csrf)
      .send({
        fullLegalName: 'RM Candidate One',
        phone: '+91-9800000011',
        address: '42 Outer Ring Road, Bengaluru',
        city: 'Bengaluru',
        emergencyContactName: 'Guardian One',
        emergencyContactRelation: 'Parent',
        emergencyContactPhone: '+91-9800000022',
        bankAccountNumber: 'SHOULD_BE_REJECTED',
      });
    expect(badForm.status).toBe(400);

    const okForm = await cand1.agent
      .put(`/api/me/onboarding/${app1Id}/form`)
      .set('x-csrf-token', cand1.csrf)
      .send({
        fullLegalName: 'RM Candidate One',
        phone: '+91-9800000011',
        address: '42 Outer Ring Road, Bengaluru',
        city: 'Bengaluru',
        emergencyContactName: 'Guardian One',
        emergencyContactRelation: 'Parent',
        emergencyContactPhone: '+91-9800000022',
      });
    expect(okForm.status).toBe(200);

    expect(
      (
        await hrA.agent
          .post(`/api/onboarding/forms/${app1Id}/review`)
          .set('x-csrf-token', hrA.csrf)
          .send({ action: 'APPROVE' })
      ).status,
    ).toBe(200);

    // Certificate PDF now unlocks with 200 %PDF
    const certRes = await cand1.agent
      .get(`/api/me/onboarding/${app1Id}/certificate.pdf`)
      .buffer(true)
      .parse(binaryParser);
    expect(certRes.status).toBe(200);
    expect(certRes.headers['content-type']).toContain('application/pdf');
    expect((certRes.body as Buffer).subarray(0, 5).toString('utf8')).toBe('%PDF-');
  }, 30_000);

  it('supports profile structured sections CRUD with 404 ownership and inline PDF vs DOCX attachment headers', async () => {
    const cand1 = clients.cand1;
    const cand2 = clients.cand2;

    const eduRes = await cand1.agent
      .post('/api/me/educations')
      .set('x-csrf-token', cand1.csrf)
      .send({
        institution: 'National Institute of Engineering',
        degree: 'B.Tech',
        fieldOfStudy: 'Computer Science',
        startYear: 2018,
        endYear: 2022,
      });
    expect(eduRes.status).toBe(201);
    eduId = eduRes.body.education.id;

    const expRes = await cand1.agent
      .post('/api/me/experiences')
      .set('x-csrf-token', cand1.csrf)
      .send({
        company: 'Harbor Systems',
        roleTitle: 'Backend Developer',
        startDate: '2022-07',
        isCurrent: true,
        description: 'Built TypeScript APIs and PostgreSQL queries.',
      });
    expect(expRes.status).toBe(201);
    expId = expRes.body.experience.id;

    const projRes = await cand1.agent
      .post('/api/me/projects')
      .set('x-csrf-token', cand1.csrf)
      .send({
        title: 'Task Queue Telemetry',
        url: 'https://github.com/example/task-telemetry',
        highlights: 'Reduced worker queue latency with batch inserts.',
        skills: ['TypeScript', 'PostgreSQL'],
      });
    expect(projRes.status).toBe(201);
    projId = projRes.body.project.id;

    const certRes = await cand1.agent
      .post('/api/me/certifications')
      .set('x-csrf-token', cand1.csrf)
      .send({
        name: 'PostgreSQL Associate',
        issuer: 'DB Training Board',
        issuedYear: 2024,
      });
    expect(certRes.status).toBe(201);
    certId = certRes.body.certification.id;

    // Cross-candidate edit/delete returns 404
    expect(
      (
        await cand2.agent
          .patch(`/api/me/educations/${eduId}`)
          .set('x-csrf-token', cand2.csrf)
          .send({ institution: 'Tampered', degree: 'B.Tech', startYear: 2018 })
      ).status,
    ).toBe(404);
    expect(
      (await cand2.agent.delete(`/api/me/experiences/${expId}`).set('x-csrf-token', cand2.csrf))
        .status,
    ).toBe(404);
    expect(
      (await cand2.agent.delete(`/api/me/projects/${projId}`).set('x-csrf-token', cand2.csrf))
        .status,
    ).toBe(404);
    expect(
      (await cand2.agent.delete(`/api/me/certifications/${certId}`).set('x-csrf-token', cand2.csrf))
        .status,
    ).toBe(404);

    // Career readiness and structured sections appear in profile & export
    const profileRes = await cand1.agent.get('/api/me/profile');
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.profile.educations.some((e: { id: string }) => e.id === eduId)).toBe(true);
    expect(profileRes.body.profile.careerReadiness).toBeDefined();

    // PDF inline preview sets inline disposition & SAMEORIGIN CSP; DOCX always forces attachment
    const pdfInline = await cand1.agent.get(`/api/me/resumes/${pdfResumeId}/file?inline=1`);
    expect(pdfInline.status).toBe(200);
    expect(pdfInline.headers['content-disposition']).toContain('inline');
    expect(pdfInline.headers['content-security-policy']).toContain("frame-ancestors 'self'");

    const docxInlineAttempt = await cand1.agent.get(`/api/me/resumes/${docxResumeId}/file?inline=1`);
    expect(docxInlineAttempt.status).toBe(200);
    expect(docxInlineAttempt.headers['content-disposition']).toContain('attachment');
  });

  it('serves career market insights, skill gaps (no URLs/AI), practice context, and clean sitemap/robots', async () => {
    const cand1 = clients.cand1;

    const marketRes = await cand1.agent.get('/api/me/market-insights');
    expect(marketRes.status).toBe(200);
    expect(marketRes.body.totalOpenJobs).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(marketRes.body)).not.toMatch(/\bAI\b/);

    const gapsRes = await cand1.agent.get('/api/me/skill-gaps');
    expect(gapsRes.status).toBe(200);
    const dockerGap = gapsRes.body.gaps.find((g: { skill: string }) => g.skill === 'Docker');
    expect(dockerGap).toBeDefined();
    expect(dockerGap.searchPhrase).toMatch(/^Search:/);
    expect(dockerGap.searchPhrase).not.toMatch(/https?:\/\//i);

    const practiceRes = await cand1.agent.get('/api/me/practice-context');
    expect(practiceRes.status).toBe(200);
    expect(Array.isArray(practiceRes.body.skills)).toBe(true);
    expect(Array.isArray(practiceRes.body.resumeGaps)).toBe(true);

    const robotsRes = await request(app).get('/robots.txt');
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.headers['content-type']).toContain('text/plain');
    expect(robotsRes.text).toContain('Disallow: /admin');
    expect(robotsRes.text).toContain('Disallow: /hr');
    expect(robotsRes.text).toContain('Disallow: /candidate');
    expect(robotsRes.text).toContain('Sitemap:');

    const sitemapRes = await request(app).get('/sitemap.xml');
    expect(sitemapRes.status).toBe(200);
    expect(sitemapRes.headers['content-type']).toContain('application/xml');
    expect(sitemapRes.text).toContain(`/jobs/${pubJobSlug}`);
    expect(sitemapRes.text).not.toContain(draftJobSlug);
    expect(sitemapRes.text).not.toContain('/admin');
    expect(sitemapRes.text).not.toContain('/candidate');
    expect(sitemapRes.text).not.toContain('@example.com');
  });
});

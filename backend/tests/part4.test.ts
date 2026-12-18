process.env.NODE_ENV = 'test';
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import argon2 from 'argon2';
import PDFDocument from 'pdfkit';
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

async function buildValidPdf(lines: string[]): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    for (const line of lines) {
      doc.text(line);
    }
    doc.end();
  });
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

describe('Part 4 candidate assistance and redesigned analytics', () => {
  const pw = 'TestPass!2026';
  const s = Date.now();
  let companyId = '';
  let hrId = '';
  let adminId = '';
  let cand1Id = '';
  let cand2Id = '';
  let pubJobHighId = '';
  let pubJobLowId = '';
  let draftJobId = '';
  let cand1PdfResumeId = '';
  let cand1DocxResumeId = '';
  let appId = '';
  const createdFiles: string[] = [];

  beforeAll(async () => {
    for (const r of [
      { code: 'ADMIN' as const, label: 'Administrator' },
      { code: 'HR' as const, label: 'HR Recruiter' },
      { code: 'CANDIDATE' as const, label: 'Candidate' },
    ]) {
      await prisma.role.upsert({ where: { code: r.code }, update: {}, create: r });
    }

    const company = await prisma.company.create({
      data: { name: `Part4 Co ${s}`, slug: `part4-co-${s}`, timeZone: 'Asia/Kolkata', currency: 'INR' },
    });
    companyId = company.id;

    const hash = await argon2.hash(pw, { type: argon2.argon2id });
    const hr = await prisma.user.create({
      data: { email: `p4-hr-${s}@example.com`, passwordHash: hash, fullName: 'HR User', roleCode: 'HR', companyId },
    });
    const admin = await prisma.user.create({
      data: { email: `p4-adm-${s}@example.com`, passwordHash: hash, fullName: 'Admin User', roleCode: 'ADMIN', companyId },
    });
    const cand1 = await prisma.user.create({
      data: {
        email: `p4-c1-${s}@example.com`,
        passwordHash: hash,
        fullName: 'Asha Tester',
        roleCode: 'CANDIDATE',
        candidateProfile: {
          create: {
            city: 'Bengaluru',
            headline: 'Backend Developer',
            yearsExperience: 4,
            skills: ['Node.js', 'TypeScript', 'PostgreSQL'],
          },
        },
      },
    });
    const cand2 = await prisma.user.create({
      data: { email: `p4-c2-${s}@example.com`, passwordHash: hash, fullName: 'Other Candidate', roleCode: 'CANDIDATE' },
    });
    hrId = hr.id;
    adminId = admin.id;
    cand1Id = cand1.id;
    cand2Id = cand2.id;

    const pubHigh = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `p4-backend-${s}`,
        title: 'Backend Platform Engineer',
        department: 'Engineering',
        location: 'Bengaluru',
        workMode: 'HYBRID',
        employmentType: 'FULL_TIME',
        description: 'Build reliable backend APIs with PostgreSQL.',
        requirements: 'Node.js, TypeScript, PostgreSQL experience.',
        skills: ['Node.js', 'TypeScript', 'PostgreSQL', 'Docker'],
        minExperienceYears: 4,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    const pubLow = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `p4-design-${s}`,
        title: 'Visual Designer',
        department: 'Design',
        location: 'Mumbai',
        workMode: 'ONSITE',
        employmentType: 'FULL_TIME',
        description: 'Design product layouts and components.',
        requirements: 'Figma and design system fundamentals.',
        skills: ['Figma', 'User Research'],
        minExperienceYears: 5,
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    const draftJob = await prisma.job.create({
      data: {
        companyId,
        createdBy: hrId,
        slug: `p4-draft-${s}`,
        title: 'Draft Security Role',
        department: 'Security',
        location: 'Bengaluru',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        description: 'Internal security testing draft role.',
        requirements: 'AppSec experience required.',
        skills: ['AppSec'],
        minExperienceYears: 2,
        status: 'DRAFT',
      },
    });
    pubJobHighId = pubHigh.id;
    pubJobLowId = pubLow.id;
    draftJobId = draftJob.id;

    const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
    const resDir = path.join(uploadRoot, 'resumes');
    fs.mkdirSync(resDir, { recursive: true });

    const filler = Array.from({ length: 130 }, (_, i) => `item${i}`).join(' ');
    const pdfBuf = await buildValidPdf([
      'Asha Tester - Backend Engineer',
      'Email: asha.tester@example.com | Phone: +91-9800000010',
      'EXPERIENCE',
      '- Built services using Node.js and PostgreSQL',
      `- ${filler}`,
      'EDUCATION',
      'Bachelor of Technology in Computer Science',
      'SKILLS',
      'Node.js, TypeScript, PostgreSQL',
    ]);
    const pdfKey = `resumes/test-p4-${s}.pdf`;
    fs.writeFileSync(path.join(uploadRoot, pdfKey), pdfBuf);
    createdFiles.push(path.join(uploadRoot, pdfKey));
    const pdfResume = await prisma.resume.create({
      data: {
        candidateId: cand1Id,
        storageKey: pdfKey,
        originalName: 'asha-resume.pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdfBuf.length,
        sha256: 'test-pdf-hash',
      },
    });
    cand1PdfResumeId = pdfResume.id;

    const docxBuf = buildValidDocx(
      `Asha Tester asha@example.com +91-9811111111 EXPERIENCE - Node.js APIs EDUCATION Bachelor SKILLS Node.js TypeScript ${filler}`,
    );
    const docxKey = `resumes/test-p4-${s}.docx`;
    fs.writeFileSync(path.join(uploadRoot, docxKey), docxBuf);
    createdFiles.push(path.join(uploadRoot, docxKey));
    const docxResume = await prisma.resume.create({
      data: {
        candidateId: cand1Id,
        storageKey: docxKey,
        originalName: 'asha-resume.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: docxBuf.length,
        sha256: 'test-docx-hash',
      },
    });
    cand1DocxResumeId = docxResume.id;

    const appRec = await prisma.application.create({
      data: {
        jobId: pubJobHighId,
        candidateId: cand1Id,
        resumeId: cand1PdfResumeId,
        status: 'APPLIED',
        history: { create: { fromStatus: null, toStatus: 'APPLIED', changedBy: cand1Id } },
      },
    });
    appId = appRec.id;
  });

  afterAll(async () => {
    for (const f of createdFiles) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    await prisma.applicationStatusHistory.deleteMany({ where: { applicationId: appId } });
    await prisma.application.deleteMany({ where: { id: appId } });
    await prisma.resume.deleteMany({ where: { candidateId: { in: [cand1Id, cand2Id] } } });
    await prisma.job.deleteMany({ where: { id: { in: [pubJobHighId, pubJobLowId, draftJobId] } } });
    await prisma.candidateProfile.deleteMany({ where: { userId: { in: [cand1Id, cand2Id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [hrId, adminId, cand1Id, cand2Id] } } });
    await prisma.company.deleteMany({ where: { id: companyId } });
    await pgPool.end();
  });

  it('rejects unauthenticated visitors (401) and staff roles (403) on candidate assistance endpoints', async () => {
    const anonCsrf = await request(app).get('/api/auth/csrf');
    expect((await request(app).get('/api/me/recommended-jobs')).status).toBe(401);
    expect((await request(app).get(`/api/me/jobs/${pubJobHighId}/match`)).status).toBe(401);
    expect(
      (
        await request(app)
          .post(`/api/me/resumes/${cand1PdfResumeId}/analysis`)
          .set('Cookie', anonCsrf.headers['set-cookie'] ?? [])
          .set('x-csrf-token', anonCsrf.body.csrfToken)
          .send({})
      ).status,
    ).toBe(401);

    const hr = await loginAs(`p4-hr-${s}@example.com`, pw);
    expect((await hr.agent.get('/api/me/recommended-jobs')).status).toBe(403);
    expect((await hr.agent.get(`/api/me/jobs/${pubJobHighId}/match`)).status).toBe(403);
    expect(
      (
        await hr.agent
          .post(`/api/me/resumes/${cand1PdfResumeId}/analysis`)
          .set('x-csrf-token', hr.csrf)
          .send({})
      ).status,
    ).toBe(403);

    const admin = await loginAs(`p4-adm-${s}@example.com`, pw);
    expect((await admin.agent.get('/api/me/recommended-jobs')).status).toBe(403);
    expect((await admin.agent.get(`/api/me/jobs/${pubJobHighId}/match`)).status).toBe(403);
    expect(
      (
        await admin.agent
          .post(`/api/me/resumes/${cand1PdfResumeId}/analysis`)
          .set('x-csrf-token', admin.csrf)
          .send({})
      ).status,
    ).toBe(403);

    // Ensure staff endpoints never expose smart match scores
    const hrAppDetail = await hr.agent.get(`/api/applications/${appId}`);
    expect(hrAppDetail.status).toBe(200);
    expect(JSON.stringify(hrAppDetail.body)).not.toContain('smartMatch');
    expect(JSON.stringify(hrAppDetail.body)).not.toContain('matchScore');
  });

  it('returns 404 when another candidate analyzes a resume or requests a draft job match', async () => {
    const cand2 = await loginAs(`p4-c2-${s}@example.com`, pw);
    const crossResume = await cand2.agent
      .post(`/api/me/resumes/${cand1PdfResumeId}/analysis`)
      .set('x-csrf-token', cand2.csrf)
      .send({});
    expect(crossResume.status).toBe(404);

    const draftMatch = await cand2.agent.get(`/api/me/jobs/${draftJobId}/match`);
    expect(draftMatch.status).toBe(404);
  });

  it('computes Smart Match, recommended jobs order, and PDF/DOCX resume checklist cleanly', async () => {
    const cand1 = await loginAs(`p4-c1-${s}@example.com`, pw);

    const recRes = await cand1.agent.get('/api/me/recommended-jobs');
    expect(recRes.status).toBe(200);
    const backendRec = recRes.body.data.find((d: { job: { id: string } }) => d.job.id === pubJobHighId);
    const designRec = recRes.body.data.find((d: { job: { id: string } }) => d.job.id === pubJobLowId);
    expect(backendRec).toBeDefined();
    expect(designRec).toBeDefined();
    expect(backendRec.match.score).toBe(80);
    expect(backendRec.match.missingSkills).toEqual(['Docker']);
    expect(backendRec.match.summaryText).toBe('Matches 3 of 4 skills');
    expect(backendRec.match.score).toBeGreaterThan(designRec.match.score);

    const matchDetail = await cand1.agent.get(`/api/me/jobs/${pubJobHighId}/match`);
    expect(matchDetail.status).toBe(200);
    expect(matchDetail.body.match.score).toBe(80);
    expect(matchDetail.body.match.skillSuggestions[0].suggestion).toMatch(/^Practise:/);

    const pdfCheck = await cand1.agent
      .post(`/api/me/resumes/${cand1PdfResumeId}/analysis`)
      .set('x-csrf-token', cand1.csrf)
      .send({ jobId: pubJobHighId });
    expect(pdfCheck.status).toBe(200);
    expect(pdfCheck.body.analysis.disclaimer).toBe('Automated checklist, not a hiring decision');
    expect(pdfCheck.body.analysis.matchedJobSkills).toContain('Node.js');
    expect(pdfCheck.body.analysis.missingJobSkills).toContain('Docker');
    expect(JSON.stringify(pdfCheck.body)).not.toMatch(/\bAI\b/);

    const docxCheck = await cand1.agent
      .post(`/api/me/resumes/${cand1DocxResumeId}/analysis`)
      .set('x-csrf-token', cand1.csrf)
      .send({});
    expect(docxCheck.status).toBe(200);
    expect(docxCheck.body.analysis.checks.find((c: { id: string }) => c.id === 'readable-text')?.passed).toBe(true);
    expect(docxCheck.body.analysis.checks.find((c: { id: string }) => c.id === 'contact-email')?.passed).toBe(true);

    // Reject synthetic zip-bomb and traversal DOCX uploads at the HTTP boundary (415)
    const bombZip = new AdmZip();
    bombZip.addFile(
      '[Content_Types].xml',
      Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'),
    );
    bombZip.addFile('word/document.xml', Buffer.from('<w:document><w:body><w:p><w:r><w:t>Ok</w:t></w:r></w:p></w:body></w:document>'));
    bombZip.addFile('word/bomb.xml', Buffer.alloc(512 * 1024, 0x41));
    const bombUpload = await cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand1.csrf)
      .attach('file', bombZip.toBuffer(), {
        filename: 'bomb.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
    expect(bombUpload.status).toBe(415);

    const traversalZip = new AdmZip();
    traversalZip.addFile(
      '[Content_Types].xml',
      Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'),
    );
    traversalZip.addFile('word/document.xml', Buffer.from('<w:document><w:body><w:p><w:r><w:t>Ok</w:t></w:r></w:p></w:body></w:document>'));
    traversalZip.addFile('word/safe_placeholder.xml', Buffer.from('evil'));
    const traversalBuf = Buffer.from(traversalZip.toBuffer());
    const fromBytes = Buffer.from('word/safe_placeholder.xml', 'utf8');
    const toBytes = Buffer.from('word/../../../evil001.xml', 'utf8');
    let offset = 0;
    while (true) {
      const idx = traversalBuf.indexOf(fromBytes, offset);
      if (idx === -1) break;
      toBytes.copy(traversalBuf, idx);
      offset = idx + fromBytes.length;
    }
    const traversalUpload = await cand1.agent
      .post('/api/me/resumes')
      .set('x-csrf-token', cand1.csrf)
      .attach('file', traversalBuf, {
        filename: 'traversal.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
    expect(traversalUpload.status).toBe(415);
  });

  it('returns stageBreakdown, topSkills, interviewRatings, and period support on analytics', async () => {
    const hr = await loginAs(`p4-hr-${s}@example.com`, pw);
    const res = await hr.agent.get('/api/analytics/summary?period=last_30_days');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.stageBreakdown)).toBe(true);
    expect(Array.isArray(res.body.topSkills)).toBe(true);
    expect(res.body.interviewRatings).toEqual({ averageRating: null, ratingCount: 0 });
  });
});

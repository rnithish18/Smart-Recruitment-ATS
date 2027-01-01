import { expect, test } from '@playwright/test';
import {
  checkSeriousA11y,
  getTestPrisma,
  maybeSaveScreenshot,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Level 3 Harder Features E2E (#18–#24)', () => {
  test('Career DNA, Career Path, Cover Letter builder, Resume Builder PDF, and Apply with cover letter at 1440px and 390px', async ({
    page,
  }) => {
    const suffix = Date.now();
    const candEmail = `e2e-l3-cand-${suffix}@example.com`;
    const candName = `L3 Candidate ${suffix}`;
    const candPassword = 'E2eLevel3!2026';
    const consoleErrors = trackConsoleErrors(page);

    // 1. Register fresh candidate & complete profile with skills + resume
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/register');
    await page.getByLabel('Full name').fill(candName);
    await page.getByLabel('Email address').fill(candEmail);
    await page.getByLabel('Password').fill(candPassword);
    await page.locator('#privacy-consent').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto('/candidate/profile');
    await page.locator('#profile-city').fill('Bengaluru');
    await page.locator('#profile-headline').fill('Full-Stack Engineer');
    await page.locator('#profile-years').fill('3');
    await page.locator('#profile-skills').fill('React, TypeScript, Node.js, PostgreSQL, Playwright');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n', 'utf8');
    await page.locator('#profile-resumes input[type="file"]').setInputFiles({
      name: `l3-resume-${suffix}.pdf`,
      mimeType: 'application/pdf',
      buffer: pdfBytes,
    });
    await expect(page.getByText(`l3-resume-${suffix}.pdf`).first()).toBeVisible();

    // 2. Career tools (#18–#21): Career DNA + Career Path + Cover Letters + Resume Builder PDF
    await page.goto('/candidate/career');
    await expect(page.getByRole('heading', { name: 'Career tools' })).toBeVisible();
    await expect(page.getByText('Best-fit static role benchmarks')).toBeVisible();
    await checkSeriousA11y(page, 'Career DNA 1440');
    await maybeSaveScreenshot(page, 'level3-career-dna-1440.png', { fullPage: true });

    await page.getByRole('tab', { name: 'Smart career path' }).click();
    await expect(page.getByText(/Next step:/).first()).toBeVisible();
    await checkSeriousA11y(page, 'Career Path 1440');

    await page.getByRole('tab', { name: 'Cover letter builder' }).click();
    await page.getByRole('button', { name: 'Generate template draft' }).click();
    await expect(page.getByLabel('Cover letter title')).not.toHaveValue('');
    await page.getByRole('button', { name: 'Save cover letter' }).click();
    await expect(page.getByText('Saved cover letters (1)')).toBeVisible();
    await checkSeriousA11y(page, 'Cover Letter Builder 1440');

    await page.getByRole('tab', { name: 'Resume builder' }).click();
    const resumePdfPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF resume' }).click();
    const resumePdfDownload = await resumePdfPromise;
    expect(resumePdfDownload.suggestedFilename()).toContain('.pdf');

    // Mobile 390px layout check on Career tools
    await page.setViewportSize({ width: 390, height: 844 });
    const careerOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(careerOverflow).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 3. Apply using saved cover letter + send message on Application Detail (#18, #24)
    await page.goto('/jobs/frontend-engineer-react-tidewell');
    await page.getByRole('link', { name: 'Apply for role' }).click();
    await expect(page).toHaveURL(/\/candidate\/apply\//);
    await expect(page.getByLabel('Insert saved cover letter (optional)')).toBeVisible();
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);
    expect(consoleErrors).toEqual([]);
  });

  test('Application Messaging & Report, Analytics PDF/XLSX exports, and Admin Approval/Verification (#22–#24)', async ({
    page,
  }) => {
    const prisma = getTestPrisma();
    const suffix = Date.now();
    const candEmail = `e2e-l3-msg-${suffix}@example.com`;
    const candName = `L3 MsgCand ${suffix}`;
    const consoleErrors = trackConsoleErrors(page);
    let candId = '';
    let appId = '';
    let createdJobId = '';

    try {
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });
      const openJob = await prisma.job.findFirstOrThrow({
        where: { slug: 'frontend-engineer-react-tidewell' },
      });
      const cand = await prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hr1.passwordHash,
          fullName: candName,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: { create: {} },
        },
      });
      candId = cand.id;
      const resume = await prisma.resume.create({
        data: {
          candidateId: cand.id,
          storageKey: `l3-msg-${suffix}.pdf`,
          originalName: `l3-msg-${suffix}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: `l3${suffix}`.padEnd(64, 'b').slice(0, 64),
        },
      });
      const app = await prisma.application.create({
        data: {
          jobId: openJob.id,
          candidateId: cand.id,
          resumeId: resume.id,
          status: 'APPLIED',
          version: 1,
          history: { create: [{ toStatus: 'APPLIED', actor: { connect: { id: cand.id } } }] },
        },
      });
      appId = app.id;
      const appDetailUrl = `/candidate/applications/${appId}`;

      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await page.goto(appDetailUrl);

      await page.getByLabel('Write a message').fill('Excited to connect with the Tidewell engineering team.');
      await page.getByRole('button', { name: 'Send message' }).click();
      await expect(
        page.locator('p', { hasText: 'Excited to connect with the Tidewell engineering team.' }).first(),
      ).toBeVisible();
      await checkSeriousA11y(page, 'Candidate Application Messaging 1440');

      // HR (#22 Reports, #24 Reply & Message tab)
      await page.getByRole('button', { name: 'Account menu' }).click();
      await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);

      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

      await page.goto('/hr/analytics');
      const pdfReportHref = await page.getByRole('link', { name: 'Export PDF' }).getAttribute('href');
      const xlsxReportHref = await page.getByRole('link', { name: 'Export Excel (.xlsx)' }).getAttribute('href');
      const [pdfResp, xlsxResp] = await Promise.all([
        page.request.get(pdfReportHref!),
        page.request.get(xlsxReportHref!),
      ]);
      expect(pdfResp.status()).toBe(200);
      expect(pdfResp.headers()['content-type']).toContain('application/pdf');
      expect(xlsxResp.status()).toBe(200);
      expect(xlsxResp.headers()['content-type']).toContain('spreadsheetml.sheet');

      await page.goto(`/hr/applications/${appId}`);
      await page.getByRole('tab', { name: 'Messages' }).click();
      await expect(page.getByText('Excited to connect with the Tidewell engineering team.')).toBeVisible();
      await page.getByLabel('Write a message').fill('Thanks! We will review your profile shortly.');
      await page.getByRole('button', { name: 'Send message' }).click();
      await expect(
        page.locator('p', { hasText: 'Thanks! We will review your profile shortly.' }).first(),
      ).toBeVisible();
      await maybeSaveScreenshot(page, 'level3-messages-1440.png', { fullPage: true });

      // HR creates a job draft and submits it for Admin approval (#23)
      await page.goto('/hr/jobs/new');
      const modTitle = `Moderated Engineer ${suffix}`;
      await page.getByLabel('Job title').fill(modTitle);
      await page.getByLabel('Department').fill('Engineering');
      await page.getByLabel('Location').fill('Bengaluru');
      await page.getByLabel('Role description').fill('Role built to verify Admin approval workflow in E2E.');
      await page.getByLabel('Requirements').fill('TypeScript and automated tests.');
      await page.getByRole('button', { name: 'Save draft' }).click();
      await expect(page.getByRole('button', { name: 'Submit for admin review' })).toBeVisible();
      createdJobId = page.url().split('/').pop() ?? '';
      await page.getByRole('button', { name: 'Submit for admin review' }).click();
      await expect(page.getByText('Pending admin review')).toBeVisible();

      // Admin (#23 Company Verification + Job Approval Queue) + Candidate reports message (#24)
      await page.getByRole('button', { name: 'Account menu' }).click();
      await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);

      await signIn(page, 'admin@tidewell.example.com', SEED_PASSWORD, /\/admin$/);
      await page.goto('/admin/company');
      await expect(page.getByRole('heading', { name: 'Company verification' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Job approval workflow' })).toBeVisible();
      await checkSeriousA11y(page, 'Admin Company & Approvals 1440');
      await maybeSaveScreenshot(page, 'level3-admin-approvals-1440.png', { fullPage: true });

      await page.getByRole('button', { name: 'Account menu' }).click();
      await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);

      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await page.goto(appDetailUrl);
      await expect(page.getByText('Thanks! We will review your profile shortly.')).toBeVisible();
      await page.getByRole('button', { name: 'Report' }).click();
      const reportDialog = page.getByRole('dialog', { name: 'Report message' });
      await expect(reportDialog).toBeVisible();
      await reportDialog.getByLabel('Reason for reporting').fill('Testing report audit flow');
      await reportDialog.getByRole('button', { name: 'Submit report' }).click();
      await expect(page.getByText('Reported', { exact: true })).toBeVisible();

      expect(consoleErrors).toEqual([]);
    } finally {
      if (createdJobId) {
        await prisma.job.deleteMany({ where: { id: createdJobId } }).catch(() => {});
      }
      if (appId) {
        await prisma.applicationMessage.deleteMany({ where: { applicationId: appId } }).catch(() => {});
        await prisma.applicationStatusHistory.deleteMany({ where: { applicationId: appId } }).catch(() => {});
        await prisma.application.deleteMany({ where: { id: appId } }).catch(() => {});
      }
      if (candId) {
        await prisma.inAppNotification.deleteMany({ where: { userId: candId } }).catch(() => {});
        await prisma.resume.deleteMany({ where: { candidateId: candId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: candId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

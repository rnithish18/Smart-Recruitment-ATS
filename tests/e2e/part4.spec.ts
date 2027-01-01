import { expect, test } from '@playwright/test';
import {
  checkSeriousA11y,
  getTestPrisma,
  maybeSaveScreenshot,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Part 3 & Part 4 Redesign + Candidate Assistance E2E', () => {
  test('verifies public redesign, Candidate Cockpit read-only, Smart Match, Practice, HR Dashboard/Analytics & Admin Overview at 1440px & 390px', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);

    // 1. Public Home & Intro Band (never writes "AI")
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByText('Hire smarter. Grow faster.')).toBeVisible();
    await expect(page.getByText('Smart match (rule-based)')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Smart Recruitment ATS' })).toBeVisible();
    const homeText = await page.locator('body').innerText();
    expect(homeText).not.toMatch(/\bAI\b/);
    await checkSeriousA11y(page, 'Public Home Redesign');
    await maybeSaveScreenshot(page, 'part4-home-1440.png', { fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    const overflowHome = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowHome).toBe(false);
    await maybeSaveScreenshot(page, 'part4-home-390.png', { fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 2. Sign in as Candidate 1 (Asha Nair) read-only checks
    await page.goto('/login');
    await expect(page.getByText('Hire smarter. Grow faster.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Smart Recruitment ATS' })).toBeVisible();
    await checkSeriousA11y(page, 'Login Page Redesign');
    await maybeSaveScreenshot(page, 'part4-login-1440.png', { fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await maybeSaveScreenshot(page, 'part4-login-390.png', { fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    const overviewResponse = page.waitForResponse(
      (res) => res.url().includes('/api/me/overview') && res.status() === 200,
    );
    await signIn(page, 'candidate1@example.com', SEED_PASSWORD, /\/candidate$/);
    await overviewResponse;
    await expect(page.getByText('Welcome back, Asha')).toBeVisible();
    await expect(page.getByText('6 of 8 profile items complete (75%)')).toBeVisible();
    await expect(page.getByText('Next best step')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Open jobs' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Profile overview' })).toBeVisible();
    await expect(page.getByText('Schedule interview')).toHaveCount(0);
    await checkSeriousA11y(page, 'Candidate Dashboard 1440');
    await maybeSaveScreenshot(page, 'part4-candidate-dashboard-1440.png', { fullPage: true });

    // Quick search (Ctrl+K) dialog keyboard flow
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Quick search' })).toBeVisible();
    await page.getByLabel('Search pages and open jobs').fill('Saved jobs');
    await maybeSaveScreenshot(page, 'part4-quick-search-1440.png', { fullPage: true });
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/candidate\/saved-jobs$/);
    await expect(page.getByRole('heading', { name: 'Saved jobs' })).toBeVisible();
    await checkSeriousA11y(page, 'Candidate Saved Jobs 1440');
    await maybeSaveScreenshot(page, 'part4-saved-jobs-1440.png', { fullPage: true });
    await page.goto('/candidate');

    // Check notification bell real items
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByRole('region', { name: 'Notifications list' })).toBeVisible();
    await page.getByRole('button', { name: 'Notifications' }).click();

    // Mobile 390px check on Candidate dashboard & saved jobs
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
    await maybeSaveScreenshot(page, 'part4-candidate-dashboard-390.png', { fullPage: true });
    await page.goto('/candidate/saved-jobs');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);

    // 3. Job discovery (/jobs inside Candidate shell): chips, match badge, Skill gap
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/jobs');
    await expect(page.getByRole('button', { name: 'Engineering' })).toBeVisible();
    await expect(page.getByText(/% match/).first()).toBeVisible();
    await checkSeriousA11y(page, 'Candidate Jobs 1440');
    await maybeSaveScreenshot(page, 'part4-jobs-smart-match-1440.png', { fullPage: true });

    await page.getByRole('button', { name: 'Engineering' }).click();
    await page.getByRole('link', { name: 'Senior Backend Engineer' }).first().click();
    await expect(page.getByText('Smart match & skill gap (rule-based)')).toBeVisible();
    await expect(page.getByText(/Matches \d+ of \d+ skills/)).toBeVisible();
    await checkSeriousA11y(page, 'Candidate Job Detail Match');
    await maybeSaveScreenshot(page, 'part4-job-detail-skill-gap-1440.png', { fullPage: true });

    // Interview practice & navigation checks
    await page.goto('/candidate/practice');
    await expect(page.getByText('Self-guided question bank & STAR notes')).toBeVisible();
    await page.getByLabel('Your practice notes (browser only)').first().fill('Structured STAR note');
    await checkSeriousA11y(page, 'Candidate Interview Practice');
    await maybeSaveScreenshot(page, 'part4-practice-1440.png', { fullPage: true });
    await page.goto('/candidate/applications');
    await expect(page.getByRole('tab', { name: /All/ })).toBeVisible();
    await page.goto('/candidate/interviews');
    const prepareLink = page.getByRole('link', { name: 'Prepare' }).first();
    if ((await prepareLink.count()) > 0) {
      await expect(prepareLink).toHaveAttribute('href', /\/candidate\/practice\?jobId=/);
    }
    await page.goto('/candidate/onboarding');

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 4. HR Dashboard & Analytics + Admin Overview
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
    await expect(page.getByText('Welcome back, Raghav')).toBeVisible();
    await expect(page.getByText('Quick actions')).toBeVisible();
    await checkSeriousA11y(page, 'HR Dashboard 1440');
    await maybeSaveScreenshot(page, 'part4-hr-dashboard-1440.png', { fullPage: true });

    await page.goto('/hr/analytics');
    await expect(page.getByText('Applications by stage')).toBeVisible();
    await expect(page.getByText('Top applicant skills')).toBeVisible();
    await expect(page.getByText('Average interview rating')).toBeVisible();
    await checkSeriousA11y(page, 'HR Analytics 1440');
    await maybeSaveScreenshot(page, 'part4-hr-analytics-1440.png', { fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hr');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await signIn(page, 'admin@tidewell.example.com', SEED_PASSWORD, /\/admin$/);
    await expect(page.getByText('Welcome back, Nandini')).toBeVisible();
    await checkSeriousA11y(page, 'Admin Dashboard 1440');
    await maybeSaveScreenshot(page, 'part4-admin-dashboard-1440.png', { fullPage: true });

    expect(consoleErrors).toEqual([]);
  });

  test('verifies photo upload, validated profile links, 8-item strength, Resume check, 1-click apply, and HR hidden photo using isolated candidate', async ({
    page,
  }) => {
    const prisma = getTestPrisma();
    const runTag = `${Date.now()}`;
    const candEmail = `part4-iso-${runTag}@example.com`;
    const candName = `Part4 Isolated ${runTag.slice(-4)}`;
    const consoleErrors = trackConsoleErrors(page);
    let candId = '';

    try {
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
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
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Backend Developer',
              skills: ['TypeScript', 'Node.js', 'PostgreSQL'],
              yearsExperience: 4,
            },
          },
        },
      });
      candId = cand.id;
      const pdfBytes = Buffer.from(
        '%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R >>endobj\nBT /F1 12 Tf 72 720 Td (Experience Skills Education Projects TypeScript Node.js) Tj ET\n%%EOF\n',
        'utf8',
      );

      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);

      await page.goto('/candidate/profile');
      await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible();
      await expect(page.getByText('5 of 8 items complete')).toBeVisible();

      await page.locator('#profile-resumes input[type="file"]').setInputFiles({
        name: `part4-iso-${runTag}.pdf`,
        mimeType: 'application/pdf',
        buffer: pdfBytes,
      });
      await expect(page.getByText(`part4-iso-${runTag}.pdf`).first()).toBeVisible();
      await expect(page.getByText('6 of 8 items complete')).toBeVisible();

      await page.goto('/jobs?department=Engineering');
      const applyBtn = page.getByRole('button', { name: 'Apply with saved profile' }).first();
      await applyBtn.click();
      await expect(page.getByText(/Resume attached:/)).toBeVisible();
      await page.getByRole('button', { name: 'Confirm & apply' }).click();
      await expect(page).toHaveURL(/\/candidate\/applications\//);

      await page.goto('/candidate/profile');
      await expect(page.getByText('6 of 8 items complete')).toBeVisible();

      const samplePng = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      );
      await page.getByTestId('photo-file-input').setInputFiles({
        name: 'part4-avatar.png',
        mimeType: 'image/png',
        buffer: samplePng,
      });
      await expect(page.getByText('Profile photo updated')).toBeVisible();
      await expect(page.getByText('7 of 8 items complete')).toBeVisible();

      await page.getByLabel('GitHub').fill('https://github.com/part4-isolated');
      await page.getByRole('button', { name: 'Save profile' }).click();
      await expect(page.getByText('Profile saved')).toBeVisible();
      await expect(page.getByText('8 of 8 items complete')).toBeVisible();

      await page.getByRole('button', { name: 'Preview as recruiter' }).click();
      await expect(page.getByText(/Photo sharing is off/)).toBeVisible();
      await page.getByRole('button', { name: 'Close preview' }).click();

      await checkSeriousA11y(page, 'Candidate Profile 1440');
      await maybeSaveScreenshot(page, 'part4-candidate-profile-1440.png', { fullPage: true });

      await page.getByRole('button', { name: 'Resume check' }).first().click();
      await expect(page.getByText(/Automated checklist, not a hiring decision/).first()).toBeVisible();
      await expect(page.getByText('Readable text extracted')).toBeVisible();
      await checkSeriousA11y(page, 'Candidate Resume Check Modal');
      await maybeSaveScreenshot(page, 'part4-resume-check-1440.png', { fullPage: true });
      await page.getByRole('button', { name: 'Close', exact: true }).click();

      await page.setViewportSize({ width: 390, height: 844 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
      await page.setViewportSize({ width: 1440, height: 900 });

      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);

      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto(`/hr/candidates?q=${encodeURIComponent(candName)}`);
      await expect(page.getByText(candName).first()).toBeVisible();
      await page.getByText(candName).first().click();
      await expect(page).toHaveURL(/\/hr\/applications\//);
      const ghLink = page.getByRole('link', { name: /GitHub/ });
      await expect(ghLink).toHaveAttribute('href', 'https://github.com/part4-isolated');
      await expect(ghLink).toHaveAttribute('rel', /noopener/);
      await expect(page.locator('img[src*="/photo"]')).toHaveCount(0);
      await checkSeriousA11y(page, 'HR Candidate Detail 1440');
      await maybeSaveScreenshot(page, 'part4-hr-candidate-detail-1440.png', { fullPage: true });

      expect(consoleErrors).toEqual([]);
    } finally {
      if (candId) {
        const apps = await prisma.application
          .findMany({ where: { candidateId: candId }, select: { id: true } })
          .catch(() => []);
        const appIds = apps.map((a) => a.id);
        if (appIds.length > 0) {
          await prisma.applicationStatusHistory
            .deleteMany({ where: { applicationId: { in: appIds } } })
            .catch(() => {});
          await prisma.application.deleteMany({ where: { id: { in: appIds } } }).catch(() => {});
        }
        await prisma.inAppNotification.deleteMany({ where: { userId: candId } }).catch(() => {});
        await prisma.resume.deleteMany({ where: { candidateId: candId } }).catch(() => {});
        await prisma.candidateProfile.deleteMany({ where: { userId: candId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: candId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

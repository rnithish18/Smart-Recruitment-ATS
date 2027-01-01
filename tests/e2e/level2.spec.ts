import { expect, test } from '@playwright/test';
import {
  checkSeriousA11y,
  getTestPrisma,
  maybeSaveScreenshot,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Level 2 Medium Features E2E (#8–#17)', () => {
  test('forgot password, dark theme & preloader, notification prefs, job alerts, resume versions, JSON data export, and account deletion', async ({
    page,
  }) => {
    const suffix = Date.now();
    const candEmail = `e2e-l2-cand-${suffix}@example.com`;
    const candName = `L2 Candidate ${suffix}`;
    const candPassword = 'E2eLevel2!2026';
    const consoleErrors = trackConsoleErrors(page);

    // 1. Forgot password simulated flow on public route
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('heading', { name: 'Forgot password' })).toBeVisible();
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByRole('button', { name: 'Request password reset' }).click();
    await expect(page.getByText('Simulated, not sent').first()).toBeVisible();
    await checkSeriousA11y(page, 'Forgot Password 1440');

    // 2. Register fresh candidate -> verify Theme (#13), Notifications (#8/#9), Job Alerts (#14), Resume versions (#11), Export (#10), Apply
    await page.goto('/register');
    await page.getByLabel('Full name').fill(candName);
    await page.getByLabel('Email address').fill(candEmail);
    await page.getByLabel('Password').fill(candPassword);
    await page.locator('#privacy-consent').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    // Toggle dark theme, reload to verify persistence, check preloader stays dark & axe passes
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith('/api/me/theme') && r.request().method() === 'PATCH' && r.status() === 200,
      ),
      page.getByRole('button', { name: 'Switch to dark theme' }).click(),
    ]);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const preloaderBg = await page.evaluate(() => {
      const el = document.getElementById('ats-preloader');
      return el ? getComputedStyle(el).backgroundColor : 'none';
    });
    expect(preloaderBg).not.toBe('rgb(255, 255, 255)');
    await checkSeriousA11y(page, 'Candidate Dashboard Dark 1440');
    await maybeSaveScreenshot(page, 'level2-candidate-dark-1440.png', { fullPage: true });
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Notification centre (#8 + #9)
    await page.goto('/notifications');
    await expect(page.getByRole('heading', { name: 'Notification centre' })).toBeVisible();
    const prefSwitch = page.getByRole('switch', { name: 'Interview scheduled' });
    await expect(prefSwitch).toBeVisible();
    await prefSwitch.click();
    await expect(prefSwitch).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('button', { name: 'Send verification email' }).click();
    await expect(page.getByText(/Simulated, not sent/i).first()).toBeVisible();
    await checkSeriousA11y(page, 'Notification Centre 1440');
    await maybeSaveScreenshot(page, 'level2-notifications-1440.png', { fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    const overflowNotif = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowNotif).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Saved jobs -> Job alerts (#14)
    await page.goto('/candidate/saved-jobs');
    await page.getByLabel('Alert name').fill('Engineering alert');
    await page.getByLabel('Keywords').fill('Engineering');
    await page.getByRole('button', { name: 'Create job alert' }).click();
    await expect(page.getByText('Engineering alert')).toBeVisible();

    // Candidate profile -> complete profile + upload labeled resume + default + JSON export (#10, #11)
    await page.goto('/candidate/profile');
    await page.locator('#profile-city').fill('Bengaluru');
    await page.locator('#profile-headline').fill('Systems Developer');
    await page.locator('#profile-years').fill('4');
    await page.locator('#profile-skills').fill('TypeScript, PostgreSQL, Playwright');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n', 'utf8');
    await page.getByLabel('Version label (optional)').fill('Backend CV');
    await page.locator('#profile-resumes input[type="file"]').setInputFiles({
      name: `cv1-${suffix}.pdf`,
      mimeType: 'application/pdf',
      buffer: pdfBytes,
    });
    await expect(page.getByText('Backend CV')).toBeVisible();
    await expect(page.getByText('Default', { exact: true })).toBeVisible();

    const exportDownloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download JSON export' }).click();
    const exportDownload = await exportDownloadPromise;
    expect(exportDownload.suggestedFilename()).toContain('.json');

    // Submit application to Tidewell open job using default resume
    await page.goto('/jobs/frontend-engineer-react-tidewell');
    await page.getByRole('button', { name: 'Apply with saved profile' }).click();
    const quickDialog = page.getByRole('dialog', { name: /Apply to Frontend Engineer/ });
    await expect(quickDialog).toContainText('Backend CV');
    await quickDialog.getByRole('button', { name: 'Confirm & apply' }).click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);

    // Candidate deletes self-service account (#10)
    await page.goto('/candidate/profile');
    await page.getByRole('button', { name: 'Delete account' }).click();
    const deleteDialog = page.getByRole('dialog', { name: 'Delete your candidate account' });
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByLabel('Current password').fill(candPassword);
    await deleteDialog.getByLabel('Type DELETE MY ACCOUNT to confirm').fill('DELETE MY ACCOUNT');
    await deleteDialog.getByRole('button', { name: 'Delete my account permanently' }).click();
    await expect(page).toHaveURL(/\/login$/);

    expect(consoleErrors).toEqual([]);
  });

  test('HR comparison, fixed rejection reason category, and Admin audit filters using isolated synthetic application', async ({
    page,
  }) => {
    const prisma = getTestPrisma();
    const suffix = Date.now();
    const candEmail = `e2e-l2-hr-${suffix}@example.com`;
    const candName = `L2 HrCandidate ${suffix}`;
    const consoleErrors = trackConsoleErrors(page);
    let candId = '';
    let appId = '';

    try {
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });
      const job = await prisma.job.findFirstOrThrow({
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
          storageKey: `l2-e2e-${suffix}.pdf`,
          originalName: `l2-e2e-${suffix}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: `l2${suffix}`.padEnd(64, 'a').slice(0, 64),
        },
      });
      const app = await prisma.application.create({
        data: {
          jobId: job.id,
          candidateId: cand.id,
          resumeId: resume.id,
          status: 'APPLIED',
          version: 1,
          history: { create: [{ toStatus: 'APPLIED', actor: { connect: { id: cand.id } } }] },
        },
      });
      appId = app.id;

      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

      await page.goto('/hr/pipeline');
      await expect(page.getByRole('heading', { name: 'Pipeline' })).toBeVisible();
      const compareCheckboxes = page.locator('input[aria-label*="to compare"]');
      await expect(compareCheckboxes.nth(1)).toBeVisible();
      await compareCheckboxes.nth(0).check();
      await compareCheckboxes.nth(1).check();
      await page.getByRole('button', { name: 'Compare selected (2/3)' }).click();
      const compareDialog = page.getByRole('dialog', { name: 'Compare applications' });
      await expect(compareDialog).toBeVisible();
      await expect(compareDialog.getByText(/\d+%\s*match/i)).toHaveCount(0);
      await expect(compareDialog.getByText(/\bRank\b/i)).toHaveCount(0);
      await checkSeriousA11y(page, 'HR Compare Dialog 1440');
      await maybeSaveScreenshot(page, 'level2-hr-compare-1440.png', { fullPage: true });
      await compareDialog.getByRole('button', { name: 'Close', exact: true }).click();

      const stageSelect = page.getByLabel(`Move ${candName} to stage`);
      await expect(stageSelect).toBeVisible();
      await stageSelect.selectOption('REJECTED');
      const rejectDialog = page.getByRole('dialog', { name: `Reject ${candName}` });
      await expect(rejectDialog).toBeVisible();
      await expect(rejectDialog.getByText('Reason category', { exact: true })).toBeVisible();
      await rejectDialog.getByRole('button', { name: 'Reject application' }).click();
      await expect(rejectDialog).toHaveCount(0);

      await page.getByRole('button', { name: 'Account menu' }).click();
      await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);

      await signIn(page, 'admin@tidewell.example.com', SEED_PASSWORD, /\/admin$/);
      await page.goto('/admin/activity');
      await expect(page.getByRole('heading', { name: 'Company activity log' })).toBeVisible();
      await expect(page.getByLabel('Actor')).toBeVisible();
      await expect(page.getByLabel('Action')).toBeVisible();
      await checkSeriousA11y(page, 'Admin Audit Filters 1440');

      expect(consoleErrors).toEqual([]);
    } finally {
      if (appId) {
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

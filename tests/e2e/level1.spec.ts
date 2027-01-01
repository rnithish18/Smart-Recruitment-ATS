import { expect, test } from '@playwright/test';
import {
  checkSeriousA11y,
  maybeSaveScreenshot,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Level 1 Easy Features E2E (#1-#7)', () => {
  test('shortcuts guide, job deadline, closing soon bell, .ics, CSV export, and copy link', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const consoleErrors = trackConsoleErrors(page);

    // 1. Public Jobs: "?" keyboard shortcuts dialog + Copy link + Closes in N days badge
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/jobs');
    await expect(page.getByRole('heading', { name: 'Open jobs' })).toBeVisible();

    const searchInput = page.getByLabel('Keyword search');
    await searchInput.click();
    await page.keyboard.type('?');
    await expect(searchInput).toHaveValue('?');
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toHaveCount(0);
    await searchInput.fill('');
    await expect(searchInput).toHaveValue('');
    await page.getByRole('heading', { name: 'Open jobs' }).click();

    await page.keyboard.press('?');
    const shortcutsDialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(shortcutsDialog).toBeVisible();
    await expect(shortcutsDialog.getByText('Open quick search (Cmd + K on macOS)')).toBeVisible();
    await checkSeriousA11y(page, 'Keyboard shortcuts dialog');
    await maybeSaveScreenshot(page, 'level1-shortcuts-1440.png');
    await page.keyboard.press('Escape');
    await expect(shortcutsDialog).toHaveCount(0);

    await expect(page.getByText(/Closes in \d+ day/).first()).toBeVisible();
    const copyBtn = page.getByRole('button', { name: /Copy link for/ }).first();
    await copyBtn.click();
    await expect(page.getByText('Job link copied')).toBeVisible();

    // 2. HR sign-in: Job Editor closing deadline field + CSV exports + .ics check
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

    await page.goto('/hr/jobs/new');
    await expect(page.getByLabel('Application deadline (optional)')).toBeVisible();

    await page.goto('/hr/pipeline');
    const appsCsvHref = await page.getByRole('link', { name: 'Export CSV' }).getAttribute('href');
    expect(appsCsvHref).toContain('/api/applications/export.csv');
    const appsCsvRes = await page.request.get(appsCsvHref!);
    expect(appsCsvRes.status()).toBe(200);
    expect(appsCsvRes.headers()['content-type']).toContain('text/csv');

    await page.goto('/hr/candidates');
    const candCsvHref = await page.getByRole('link', { name: 'Export CSV' }).getAttribute('href');
    expect(candCsvHref).toBe('/api/candidates/export.csv');
    const candCsvRes = await page.request.get(candCsvHref!);
    expect(candCsvRes.status()).toBe(200);
    expect(candCsvRes.headers()['content-type']).toContain('text/csv');

    await page.goto('/hr/interviews');
    await page.getByRole('button', { name: 'List' }).click();
    const staffIcsLink = page.getByRole('link', { name: /Download \.ics/ }).first();
    if ((await staffIcsLink.count()) > 0) {
      const href = await staffIcsLink.getAttribute('href');
      const icsRes = await page.request.get(href!);
      expect(icsRes.status()).toBe(200);
      expect(icsRes.headers()['content-type']).toContain('text/calendar');
    }

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 3. Seeded Candidate 1 (read-only checks): closing soon bell notification
    await signIn(page, 'candidate1@example.com', SEED_PASSWORD, /\/candidate$/);

    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText(/Closing soon: Frontend Engineer/)).toBeVisible();
    await page.keyboard.press('Escape');

    expect(consoleErrors).toEqual([]);
  });

  test('duplicate resume warning, quick apply, withdrawal confirmation, and 390px job detail', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);
    const suffix = Date.now();

    // Fresh Candidate account: duplicate resume hash warning, quick apply & withdrawal confirmation
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/register');
    await page.getByLabel('Full name').fill(`Level1 Cand ${suffix}`);
    await page.getByLabel('Email address').fill(`l1-cand-${suffix}@example.com`);
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.locator('#privacy-consent').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto('/candidate/profile');
    await page.getByLabel('City').fill('Bengaluru');
    await page.getByLabel('Headline').fill('Backend Engineer');
    await page.getByLabel('Years of experience').fill('4');
    await page.getByLabel('Skills (comma-separated)').fill('React, TypeScript, Node.js');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    const identicalPdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n', 'utf8');
    const resumeFileInput = page.locator('#profile-resumes input[type="file"]');
    await resumeFileInput.setInputFiles({
      name: 'level1-dup-test.pdf',
      mimeType: 'application/pdf',
      buffer: identicalPdf,
    });
    await expect(page.getByText('level1-dup-test.pdf')).toBeVisible();

    await resumeFileInput.setInputFiles({
      name: 'level1-dup-copy.pdf',
      mimeType: 'application/pdf',
      buffer: identicalPdf,
    });
    await expect(page.getByText('Duplicate file warning')).toBeVisible();
    await expect(page.getByText('level1-dup-copy.pdf')).toBeVisible();
    await maybeSaveScreenshot(page, 'level1-duplicate-warning-1440.png');

    // Apply to Frontend Engineer (React) then withdraw via job-named confirmation dialog
    await page.goto('/jobs/frontend-engineer-react-tidewell');
    await expect(page.getByRole('button', { name: /Copy link/ })).toBeVisible();
    await expect(page.getByText(/Closes in \d+ day/)).toBeVisible();

    await page.getByRole('button', { name: 'Apply with saved profile' }).click();
    const quickDialog = page.getByRole('dialog', { name: /Apply to Frontend Engineer/ });
    await expect(quickDialog).toBeVisible();
    await quickDialog.getByRole('button', { name: 'Confirm & apply' }).click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);

    await page.getByRole('button', { name: 'Withdraw application' }).click();
    const withdrawDialog = page.getByRole('dialog', {
      name: /Withdraw application for Frontend Engineer \(React\)/,
    });
    await expect(withdrawDialog).toBeVisible();
    await maybeSaveScreenshot(page, 'level1-withdraw-1440.png');
    await withdrawDialog.getByRole('button', { name: 'Withdraw application' }).click();
    await expect(page.getByText('You withdrew this application.')).toBeVisible();

    // 5. Check 390px mobile width across job detail without horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/jobs/frontend-engineer-react-tidewell');
    await expect(page.getByRole('button', { name: /Copy link/ })).toBeVisible();
    const overflow390 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow390).toBe(false);
    await checkSeriousA11y(page, 'Job detail 390px');

    expect(consoleErrors).toEqual([]);
  });
});

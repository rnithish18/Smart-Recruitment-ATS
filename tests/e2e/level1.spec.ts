import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

async function checkSeriousA11y(page: import('@playwright/test').Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    criticalOrSerious,
    `${label} serious/critical axe violations: ${JSON.stringify(criticalOrSerious.map((v) => ({ id: v.id, nodes: v.nodes.length })))}`,
  ).toEqual([]);
}

test.describe('Level 1 Easy Features E2E (#1-#7)', () => {
  test('shortcuts guide, job deadline, closing soon bell, duplicate warning, .ics, CSV export, copy link, and withdrawal at 1440px and 390px', async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    const suffix = Date.now();
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('status of 401') && !text.includes('status of 403')) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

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
    await page.screenshot({ path: path.join(screenshotsDir, 'level1-shortcuts-1440.png') });
    await page.keyboard.press('Escape');
    await expect(shortcutsDialog).toHaveCount(0);

    await expect(page.getByText(/Closes in \d+ day/).first()).toBeVisible();
    const copyBtn = page.getByRole('button', { name: /Copy link for/ }).first();
    await copyBtn.click();
    await expect(page.getByText('Job link copied')).toBeVisible();

    // 2. HR sign-in: Job Editor closing deadline field + CSV exports + .ics check
    await page.goto('/login');
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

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
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText(/Closing soon: Frontend Engineer/)).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 4. Fresh Candidate account: duplicate resume hash warning, quick apply & withdrawal confirmation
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
    await page.screenshot({ path: path.join(screenshotsDir, 'level1-duplicate-warning-1440.png') });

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
    await page.screenshot({ path: path.join(screenshotsDir, 'level1-withdraw-1440.png') });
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

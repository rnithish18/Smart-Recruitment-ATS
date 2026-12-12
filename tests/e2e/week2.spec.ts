import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

test.describe('Week 2 Browser Verification', () => {
  test('public jobs, candidate apply, HR pipeline board/table, and candidate search', async ({
    page,
  }) => {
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

    // 1. Public job board & search
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Open positions at hiring companies' })).toBeVisible();
    await page.goto('/jobs');
    await expect(page.getByRole('heading', { name: 'Open jobs' })).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week2-jobs-1440.png'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(screenshotsDir, 'week2-jobs-390.png'), fullPage: true });
    const overflowJobs = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflowJobs).toBe(false);

    // 2. Register fresh candidate, complete profile, upload PDF, apply to job
    await page.setViewportSize({ width: 1440, height: 900 });
    const email = `e2e-cand-${Date.now()}@example.com`;
    await page.goto('/register');
    await page.getByLabel('Full name').fill('E2E Test Candidate');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.locator('#privacy-consent').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto('/candidate/profile');
    await page.getByLabel('City').fill('Bengaluru');
    await page.getByLabel('Headline').fill('Full-Stack TypeScript Engineer');
    await page.getByLabel('Years of experience').fill('4');
    await page.getByLabel('Skills (comma-separated)').fill('TypeScript, React, PostgreSQL');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    // Upload valid PDF resume
    const fileInput = page.locator('#profile-resumes input[type="file"]');
    await fileInput.setInputFiles({
      name: 'e2e-resume.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF', 'utf8'),
    });
    await expect(page.getByText('e2e-resume.pdf')).toBeVisible();

    // Browse jobs and apply to first published job
    await page.goto('/jobs');
    await page.getByRole('link', { name: 'View details' }).first().click();
    await page.getByRole('link', { name: 'Apply for role' }).click();
    await expect(page).toHaveURL(/\/candidate\/apply\//);
    await page.getByLabel('Cover note (optional)').fill('Excited to apply for this role.');
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);
    await expect(page.getByRole('heading', { name: 'Stage history' })).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week2-candidate-app-1440.png'), fullPage: true });

    // Sign out
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 3. HR Pipeline (board + table), Candidate Search, and Application Detail
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    await page.goto('/hr/pipeline');
    await expect(page.getByRole('heading', { name: 'Applied' })).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week2-pipeline-1440.png'), fullPage: true });

    await page.getByRole('button', { name: 'Table' }).click();
    await expect(page.locator('table')).toBeVisible();

    await page.goto('/hr/candidates');
    await expect(page.locator('table')).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hr/pipeline');
    await page.screenshot({ path: path.join(screenshotsDir, 'week2-pipeline-390.png'), fullPage: true });

    expect(consoleErrors).toEqual([]);
  });
});

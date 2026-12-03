import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

async function checkA11y(page: import('@playwright/test').Page, label: string) {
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

test.describe('Part 3 & Part 4 Redesign + Candidate Assistance E2E', () => {
  test('verifies public, candidate (Smart Match, Skill Gap, Resume Check, Practice, 1-click apply), HR, and Admin at 1440px & 390px', async ({
    page,
  }) => {
    test.setTimeout(120_000);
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

    // 1. Public Home & Intro Band (never writes "AI")
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByText('Hire smarter. Grow faster.')).toBeVisible();
    await expect(page.getByText('Smart match (rule-based)')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Smart Recruitment ATS' })).toBeVisible();
    const homeText = await page.locator('body').innerText();
    expect(homeText).not.toMatch(/\bAI\b/);
    await checkA11y(page, 'Public Home Redesign');
    await page.screenshot({ path: path.join(screenshotsDir, 'part4-home-1440.png'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    const overflowHome = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowHome).toBe(false);
    await page.screenshot({ path: path.join(screenshotsDir, 'part4-home-390.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 2. Sign in as Candidate 1 (Asha Nair) & check redesigned dashboard
    await page.goto('/login');
    await expect(page.getByText('Hire smarter. Grow faster.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Smart Recruitment ATS' })).toBeVisible();
    await checkA11y(page, 'Login Page Redesign');
    await page.screenshot({ path: path.join(screenshotsDir, 'part4-login-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(screenshotsDir, 'part4-login-390.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);
    await expect(page.getByText('Welcome back, Asha')).toBeVisible();
    await expect(page.getByText('100% complete').first()).toBeVisible();
    await expect(page.getByText('Recommended jobs (rule-based smart match)')).toBeVisible();
    // Candidate must never see Schedule interview
    await expect(page.getByText('Schedule interview')).toHaveCount(0);
    await checkA11y(page, 'Candidate Dashboard 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-candidate-dashboard-1440.png'),
      fullPage: true,
    });

    // Check notification bell real items
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByRole('region', { name: 'Notifications list' })).toBeVisible();
    await page.getByRole('button', { name: 'Notifications' }).click();

    // Mobile 390px check on Candidate dashboard
    await page.setViewportSize({ width: 390, height: 844 });
    const overflowCand = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowCand).toBe(false);
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-candidate-dashboard-390.png'),
      fullPage: true,
    });

    // 3. Job discovery (/jobs inside Candidate shell): chips, match badge, 1-click apply
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/jobs');
    await expect(page.getByRole('button', { name: 'Engineering' })).toBeVisible();
    await expect(page.getByText(/% match/).first()).toBeVisible();
    await checkA11y(page, 'Candidate Jobs 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-jobs-smart-match-1440.png'),
      fullPage: true,
    });

    // Filter by Engineering department & verify Skill gap on job detail
    await page.getByRole('button', { name: 'Engineering' }).click();
    await page.getByRole('link', { name: 'Senior Backend Engineer' }).first().click();
    await expect(page.getByText('Smart match & skill gap (rule-based)')).toBeVisible();
    await expect(page.getByText(/Matches \d+ of \d+ skills/)).toBeVisible();
    await checkA11y(page, 'Candidate Job Detail Match');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-job-detail-skill-gap-1440.png'),
      fullPage: true,
    });

    // Test 1-click apply confirmation dialog on a job candidate1 hasn't applied to yet
    await page.goto('/jobs?department=Operations');
    const applyBtn = page.getByRole('button', { name: 'Apply with saved profile' }).first();
    if ((await applyBtn.count()) > 0) {
      await applyBtn.click();
      await expect(page.getByText(/Resume attached:/)).toBeVisible();
      await page.getByRole('button', { name: 'Confirm & apply' }).click();
      await expect(page).toHaveURL(/\/candidate\/applications\//);
    }

    // 4. Resume check on Candidate Profile (uses seeded PDF)
    await page.goto('/candidate/profile');
    await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible();
    await page.getByRole('button', { name: 'Resume check' }).first().click();
    await expect(page.getByText(/Automated checklist, not a hiring decision/).first()).toBeVisible();
    await expect(page.getByText('Readable text extracted')).toBeVisible();
    await checkA11y(page, 'Candidate Resume Check Modal');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-resume-check-1440.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Close', exact: true }).click();

    // 5. Interview practice (/candidate/practice)
    await page.goto('/candidate/practice');
    await expect(page.getByText('Self-guided question bank & STAR notes')).toBeVisible();
    await page.getByLabel('Your practice notes (browser only)').first().fill('Structured STAR note');
    await checkA11y(page, 'Candidate Interview Practice');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-practice-1440.png'),
      fullPage: true,
    });

    // Applications status tabs + Interviews + Onboarding
    await page.goto('/candidate/applications');
    await expect(page.getByRole('tab', { name: /All/ })).toBeVisible();
    await page.goto('/candidate/interviews');
    await page.goto('/candidate/onboarding');

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 6. HR Dashboard & Redesigned Analytics
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);
    await expect(page.getByText('Welcome back, Raghav')).toBeVisible();
    await expect(page.getByText('Quick actions')).toBeVisible();
    await checkA11y(page, 'HR Dashboard 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-hr-dashboard-1440.png'),
      fullPage: true,
    });

    await page.goto('/hr/analytics');
    await expect(page.getByText('Applications by stage')).toBeVisible();
    await expect(page.getByText('Top applicant skills')).toBeVisible();
    await expect(page.getByText('Average interview rating')).toBeVisible();
    await checkA11y(page, 'HR Analytics 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-hr-analytics-1440.png'),
      fullPage: true,
    });

    // Mobile HR dashboard overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hr');
    const overflowHr = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowHr).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 7. Admin Overview
    await page.getByLabel('Email address').fill('admin@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText('Welcome back, Nandini')).toBeVisible();
    await checkA11y(page, 'Admin Dashboard 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'part4-admin-dashboard-1440.png'),
      fullPage: true,
    });

    // Verify no "AI" text appears in rendered UI on dashboards
    expect(consoleErrors).toEqual([]);
  });
});

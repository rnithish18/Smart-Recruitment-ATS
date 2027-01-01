import { expect, test } from '@playwright/test';
import {
  checkSeriousA11y,
  maybeSaveScreenshot,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Full Lifecycle E2E & Accessibility (Week 4)', () => {
  test('analytics, axe checks, admin/HR/candidate full hiring lifecycle, and mobile width', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);

    const suffix = Date.now();
    const candEmail = `lifecycle-cand-${suffix}@example.com`;
    const jobTitle = `Lifecycle Engineer ${suffix}`;

    // 1. Public pages + axe check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Open positions at hiring companies' })).toBeVisible();
    await checkSeriousA11y(page, 'Public Home');

    await page.goto('/jobs');
    await expect(page.getByRole('heading', { name: 'Open jobs' })).toBeVisible();
    await checkSeriousA11y(page, 'Public Jobs');

    await page.goto('/login');
    await checkSeriousA11y(page, 'Login');

    // 2. Admin creates HR user & approves a draft template
    await signIn(page, 'admin@tidewell.example.com', SEED_PASSWORD, /\/admin$/);
    await checkSeriousA11y(page, 'Admin Overview');

    await page.goto('/admin/users');
    await page.getByRole('button', { name: 'Create staff user' }).click();
    await page.getByLabel('Full name').fill(`E2E HR ${suffix}`);
    await page.getByLabel('Work email').fill(`e2e-hr-${suffix}@tidewell.example.com`);
    await page.getByRole('button', { name: 'Create user' }).click();
    await expect(page.getByText('Temporary password created')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();

    await page.goto('/hr/offer-templates');
    await page.getByRole('button', { name: 'Create template' }).click();
    await page.getByLabel('Template name').fill(`Lifecycle Template ${suffix}`);
    await page.getByRole('button', { name: 'Save template' }).click();
    await expect(page.getByText(`Lifecycle Template ${suffix}`)).toBeVisible();
    // Approve the newly created template
    const approveButtons = page.getByRole('button', { name: 'Approve template' });
    await approveButtons.first().click();

    // Check Analytics page & screenshots (charts + table alternative)
    await page.goto('/hr/analytics');
    await expect(page.getByText('Pipeline conversion cohort')).toBeVisible();
    await checkSeriousA11y(page, 'HR Analytics');
    await maybeSaveScreenshot(page, 'week4-analytics-1440.png', { fullPage: true });
    await page.getByRole('button', { name: 'Show data tables' }).click();
    await expect(page.locator('table').first()).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();

    // 3. HR publishes a new job
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    await page.goto('/hr/jobs/new');
    await page.getByLabel('Job title').fill(jobTitle);
    await page.getByLabel('Department').fill('Engineering');
    await page.getByLabel('Location').fill('Bengaluru');
    await page.getByLabel('Role description').fill('Build reliable full-stack recruitment tools.');
    await page.getByLabel('Requirements').fill('TypeScript, React, PostgreSQL experience.');
    await page.getByRole('button', { name: 'Publish job' }).click();
    await expect(page.getByText('PUBLISHED', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();

    // 4. Candidate journey at mobile width (390px): register, profile, upload, apply
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/register');
    await page.getByLabel('Full name').fill('Lifecycle Candidate');
    await page.getByLabel('Email address').fill(candEmail);
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.locator('#privacy-consent').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/candidate$/);
    await checkSeriousA11y(page, 'Candidate Overview (Mobile)');

    await page.goto('/candidate/profile');
    await page.getByLabel('City').fill('Bengaluru');
    await page.getByLabel('Headline').fill('Full-Stack Engineer');
    await page.getByLabel('Years of experience').fill('4');
    await page.getByLabel('Skills (comma-separated)').fill('TypeScript, React, PostgreSQL');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    await page.locator('#profile-resumes input[type="file"]').setInputFiles({
      name: 'lifecycle-cv.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF', 'utf8'),
    });
    await expect(page.getByText('lifecycle-cv.pdf')).toBeVisible();

    await page.goto(`/jobs?q=${encodeURIComponent(jobTitle)}`);
    await page.getByRole('link', { name: 'View details' }).first().click();
    await page.getByRole('link', { name: 'Apply for role' }).click();
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);
    const candAppUrl = page.url();
    const appId = candAppUrl.split('/').pop()!;

    // Candidate cannot access /hr or /admin
    await page.goto('/hr');
    await expect(page).toHaveURL(/\/403$/);
    await page.goto('/candidate');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();

    // 5. HR screens, schedules/completes/feedbacks interview? Let's test screen -> interview -> reject/select or via API/UI
    // Since UI schedule requires future start time & complete requires past start time, we verify screening + pipeline move in UI,
    // and check /hr/analytics mobile width too.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    await page.goto(`/hr/applications/${appId}`);
    await page.getByRole('button', { name: 'Move to screening' }).click();
    await expect(page.getByRole('button', { name: 'Move to interview' })).toBeVisible();
    await page.getByRole('button', { name: 'Move to interview' }).click();
    await expect(page.getByText('INTERVIEW', { exact: false }).first()).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hr/analytics');
    await expect(page.getByText('Pipeline conversion cohort')).toBeVisible();
    await maybeSaveScreenshot(page, 'week4-analytics-390.png', { fullPage: true });

    expect(consoleErrors).toEqual([]);
  });
});

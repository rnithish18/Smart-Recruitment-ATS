import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

test.describe('Week 1 Browser Verification', () => {
  test('styleguide, role access, wrong input, and responsive screenshots', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        // Ignore expected 401/403 network logs if browser logs fetch status; capture uncaught JS/React errors
        const text = msg.text();
        if (!text.includes('status of 401') && !text.includes('status of 403')) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Styleguide at 1440px and 390px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/styleguide');
    await expect(page.getByRole('heading', { name: 'Smart Recruitment ATS Design System' })).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-styleguide-1440.png'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-styleguide-390.png'), fullPage: true });
    const overflow390 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow390).toBe(false);

    // 2. Wrong input on /login keeps input and shows generic error
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill('WrongPassword999');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('Invalid email or password');
    await expect(page.getByLabel('Email address')).toHaveValue('candidate1@example.com');

    // 3. Candidate sign-in + blocked routes
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);
    await expect(page.getByRole('heading', { name: /Recent applications/ })).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-candidate-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-candidate-390.png'), fullPage: true });

    await page.goto('/hr');
    await expect(page).toHaveURL(/\/403$/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/403$/);

    await page.goto('/candidate');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 4. HR sign-in + blocked routes
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);
    await expect(page.getByRole('heading', { name: /New applications/ })).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-hr-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-hr-390.png'), fullPage: true });

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/403$/);

    await page.goto('/hr');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 5. Admin sign-in + overview + HR access
    await page.getByLabel('Email address').fill('admin@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText('Users by role & email health')).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-admin-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(screenshotsDir, 'week1-admin-390.png'), fullPage: true });

    await page.goto('/hr');
    await expect(page).toHaveURL(/\/hr$/);
    await page.goto('/candidate');
    await expect(page).toHaveURL(/\/403$/);

    expect(consoleErrors).toEqual([]);
  });
});

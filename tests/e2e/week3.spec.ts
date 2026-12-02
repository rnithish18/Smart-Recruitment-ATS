import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

test.describe('Week 3 Browser Verification', () => {
  test('interviews calendar, offer templates/offers, onboarding, and admin screens', async ({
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

    // 1. HR views
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    await page.goto('/hr/interviews');
    await expect(page.getByRole('heading', { name: 'Interviews' })).toBeVisible();
    await page.getByRole('button', { name: 'Week' }).click();
    await page.screenshot({ path: path.join(screenshotsDir, 'week3-interviews-week-1440.png'), fullPage: true });
    await page.getByRole('button', { name: 'Month' }).click();
    await page.getByRole('button', { name: 'List' }).click();

    await page.goto('/hr/offer-templates');
    await expect(page.getByText('Standard Engineering Offer')).toBeVisible();
    // Approve button must NOT be visible for HR
    await expect(page.getByRole('button', { name: 'Approve template' })).toHaveCount(0);

    await page.goto('/hr/offers');
    await expect(page.getByRole('heading', { name: 'Offers' })).toBeVisible();
    await page.goto('/hr/onboarding');
    await expect(page.getByRole('heading', { name: 'Onboarding' })).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week3-onboarding-1440.png'), fullPage: true });

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 2. Admin views
    await page.getByLabel('Email address').fill('admin@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Users and roles' })).toBeVisible();
    await page.goto('/admin/company');
    await expect(page.getByLabel('Company name')).toHaveValue('Tidewell Labs');
    await page.goto('/admin/activity');
    await expect(page.getByRole('heading', { name: 'Company activity log' })).toBeVisible();

    await page.goto('/admin/notifications');
    await expect(page.getByText('Simulated, not sent').first()).toBeVisible();
    await page.screenshot({ path: path.join(screenshotsDir, 'week3-notifications-1440.png'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(screenshotsDir, 'week3-notifications-390.png'), fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 3. Candidate interviews & onboarding
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto('/candidate/interviews');
    await expect(page.getByRole('heading', { name: 'My interviews' })).toBeVisible();
    await page.goto('/candidate/onboarding');
    await expect(page.getByRole('heading', { name: 'Onboarding tasks' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});

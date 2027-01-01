import { expect, test } from '@playwright/test';
import { maybeSaveScreenshot, SEED_PASSWORD, signIn, trackConsoleErrors } from './helpers';

test.describe('Week 3 Browser Verification', () => {
  test('interviews calendar, offer templates/offers, onboarding, and admin screens', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);

    // 1. HR views
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

    await page.goto('/hr/interviews');
    await expect(page.getByRole('heading', { name: 'Interviews' })).toBeVisible();
    await page.getByRole('button', { name: 'Week' }).click();
    await maybeSaveScreenshot(page, 'week3-interviews-week-1440.png', { fullPage: true });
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
    await maybeSaveScreenshot(page, 'week3-onboarding-1440.png', { fullPage: true });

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
    await maybeSaveScreenshot(page, 'week3-notifications-1440.png', { fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await maybeSaveScreenshot(page, 'week3-notifications-390.png', { fullPage: true });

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

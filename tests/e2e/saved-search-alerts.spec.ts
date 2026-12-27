import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { expect, test, type Page } from '@playwright/test';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && !process.env.TEST_DATABASE_URL) {
  dotenv.config({ path: envPath });
}

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

function getTestPrisma(): PrismaClient {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is required for Playwright job alerts tests');
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

async function checkA11yAndOverflow(page: Page, label: string) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document.getAnimations().map((anim) => {
          const timing = anim.effect?.getComputedTiming();
          if ((timing && timing.iterations === Infinity) || anim.playState !== 'running') {
            return Promise.resolve();
          }
          return anim.finished.catch(() => undefined);
        }),
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 1000)),
    ]),
  );
  await page.waitForTimeout(100);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    severe,
    `${label} serious/critical axe issues: ${JSON.stringify(
      severe.map((v) => ({ id: v.id, nodes: v.nodes.length })),
    )}`,
  ).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, `${label} horizontal overflow`).toBe(false);
}

async function signIn(page: Page, email: string, password: string, expectedUrl: RegExp) {
  await page.goto('/login');
  await page.getByLabel(/Email address|ईमेल/i).fill(email);
  await page.getByLabel(/Password|पासवर्ड/i).fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(expectedUrl, { timeout: 25_000 });
}

test.describe('Saved Searches & Job Alerts (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('candidate saves job-board search filters as alert, pauses/resumes to gate in-app notifications, opens matching search, and deletes cleanly', async ({
    page,
  }) => {
    test.setTimeout(240_000);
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

    const prisma = getTestPrisma();
    const runTag = `${Date.now()}`;
    const candEmail = `alert-e2e-${runTag}@example.com`;
    const alertKeyword = `AlertPulse${runTag.slice(-6)}`;
    const alertLabel = `Remote ${alertKeyword}`;
    const pausedJobTitle = `${alertKeyword} Paused Role`;
    const activeJobTitle = `${alertKeyword} Active Role`;

    let candId = '';
    const createdJobIds: string[] = [];

    try {
      const hash = await argon2.hash(SEED_PASSWORD, { type: argon2.argon2id });
      const cand = await prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hash,
          fullName: 'Meera Kapoor Alerts',
          roleCode: 'CANDIDATE',
          companyId: null,
          isActive: true,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Platform Engineer',
              yearsExperience: 4,
              skills: ['TypeScript', 'PostgreSQL'],
            },
          },
        },
      });
      candId = cand.id;

      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);

      // 1. Save search directly from /jobs with keyword + location + work mode + work type
      await page.goto('/jobs');
      await page.getByLabel('Keyword search').fill(alertKeyword);
      await page.getByLabel('City or location').fill('Bengaluru');
      await page.getByRole('button', { name: 'Remote', exact: true }).click();
      await page.getByRole('button', { name: 'Full-time', exact: true }).click();

      await page.getByRole('button', { name: 'Save search as alert' }).click();
      const saveDlg = page.getByRole('dialog', { name: 'Save job-board search as alert' });
      await expect(saveDlg).toBeVisible();
      await saveDlg.getByLabel('Alert name').fill(alertLabel);
      await checkA11yAndOverflow(page, 'Save Search Dialog 1440 Light');
      await saveDlg.getByRole('button', { name: 'Create job alert' }).click();
      await expect(saveDlg).toBeHidden();

      // 2. Manage saved searches & alerts on /candidate/saved-jobs across Light/Dark & EN/HI & 390/1440
      await page.goto('/candidate/saved-jobs');
      await expect(page.getByRole('heading', { name: 'Saved searches and job alerts' })).toBeVisible();
      await expect(page.getByText(alertLabel)).toBeVisible();
      await expect(page.getByText('Active', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('1 / 10 alerts')).toBeVisible();

      const alertsSectionText = await page.locator('#saved-alerts').innerText();
      expect(alertsSectionText).not.toMatch(/\bAI\b/);
      expect(alertsSectionText).not.toMatch(/\b(score|rank|top \d+%)\b/i);

      await checkA11yAndOverflow(page, 'Saved Alerts 1440 Light');
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await checkA11yAndOverflow(page, 'Saved Alerts 1440 Dark');

      await page.setViewportSize({ width: 390, height: 844 });
      await checkA11yAndOverflow(page, 'Saved Alerts 390 Dark');
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
      await expect(page.getByRole('heading', { name: 'सहेजी गई खोजें और नौकरी अलर्ट' })).toBeVisible();
      await checkA11yAndOverflow(page, 'Saved Alerts 390 Dark HI');

      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await page.setViewportSize({ width: 1440, height: 900 });

      // 3. Pause alert -> HR publishes matching job -> zero notifications
      await page.getByRole('button', { name: 'Pause alert' }).click();
      await expect(page.getByText('Paused', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

      await page.goto('/hr/jobs/new');
      await page.getByLabel('Job title').fill(pausedJobTitle);
      await page.getByLabel('Department').fill('Engineering');
      await page.getByLabel('Location').fill('Bengaluru');
      await page.getByLabel('Work mode').click();
      await page.getByRole('option', { name: 'Remote' }).click();
      await page.getByLabel('Employment type').click();
      await page.getByRole('option', { name: 'Full-time' }).click();
      await page.getByLabel('Role description').fill('Role published while alert is paused.');
      await page.getByLabel('Requirements').fill('TypeScript and automated tests.');
      await page.getByRole('button', { name: 'Publish job' }).click();
      await expect(page.getByText('PUBLISHED', { exact: true }).first()).toBeVisible({
        timeout: 15_000,
      });
      const pausedJobRow = await prisma.job.findFirst({ where: { title: pausedJobTitle } });
      if (pausedJobRow) createdJobIds.push(pausedJobRow.id);

      // Candidate signs back in -> confirms paused job did not notify -> resumes alert
      await page.getByRole('button', { name: 'Sign out' }).click();
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await page.goto('/notifications');
      await expect(page.getByText(pausedJobTitle)).toHaveCount(0);

      await page.goto('/candidate/saved-jobs');
      await page.getByRole('button', { name: 'Resume alert' }).click();
      await expect(page.getByText('Active', { exact: true }).first()).toBeVisible();

      // HR publishes second matching job while alert is active
      await page.getByRole('button', { name: 'Sign out' }).click();
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

      await page.goto('/hr/jobs/new');
      await page.getByLabel('Job title').fill(activeJobTitle);
      await page.getByLabel('Department').fill('Engineering');
      await page.getByLabel('Location').fill('Bengaluru');
      await page.getByLabel('Work mode').click();
      await page.getByRole('option', { name: 'Remote' }).click();
      await page.getByLabel('Employment type').click();
      await page.getByRole('option', { name: 'Full-time' }).click();
      await page.getByLabel('Role description').fill('Role published while alert is active.');
      await page.getByLabel('Requirements').fill('TypeScript and automated tests.');
      await page.getByRole('button', { name: 'Publish job' }).click();
      await expect(page.getByText('PUBLISHED', { exact: true }).first()).toBeVisible({
        timeout: 15_000,
      });
      const activeJobRow = await prisma.job.findFirst({ where: { title: activeJobTitle } });
      if (activeJobRow) createdJobIds.push(activeJobRow.id);

      // Candidate receives in-app notification, jumps to matching jobs, and deletes alert via confirm dialog
      await page.getByRole('button', { name: 'Sign out' }).click();
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);

      await page.goto('/notifications');
      await expect(page.getByText(new RegExp(activeJobTitle))).toBeVisible();
      await expect(page.getByText(pausedJobTitle)).toHaveCount(0);

      await page.goto('/candidate/saved-jobs');
      await page.getByRole('link', { name: 'View matching jobs' }).click();
      await expect(page).toHaveURL(/\/jobs\?/);
      await expect(page.getByLabel('Keyword search')).toHaveValue(alertKeyword);
      await expect(page.getByRole('link', { name: activeJobTitle })).toBeVisible();

      await page.goto('/candidate/saved-jobs');
      await page.getByRole('button', { name: 'Delete alert' }).click();
      const delDlg = page.getByRole('dialog', {
        name: new RegExp(`Delete saved alert: "${alertLabel}"`),
      });
      await expect(delDlg).toBeVisible();
      await delDlg.getByRole('button', { name: 'Delete alert' }).click();
      await expect(page.getByText(alertLabel)).toHaveCount(0);

      expect(consoleErrors).toEqual([]);
    } finally {
      if (createdJobIds.length > 0) {
        await prisma.job.deleteMany({ where: { id: { in: createdJobIds } } }).catch(() => {});
      }
      if (candId) {
        await prisma.inAppNotification.deleteMany({ where: { userId: candId } }).catch(() => {});
        await prisma.jobAlert.deleteMany({ where: { userId: candId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: candId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

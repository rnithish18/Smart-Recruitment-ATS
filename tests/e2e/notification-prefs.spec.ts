import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { PrismaClient } from '@prisma/client';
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
    throw new Error('TEST_DATABASE_URL is required for Notification Preferences Playwright tests');
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

async function checkA11yAndOverflow(page: Page, label: string) {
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

test.describe('In-App Notification Preferences (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('toggles in-app preferences with persistence, keeps security notices locked on, suppresses muted categories, and passes axe in EN/HI light/dark', async ({
    page,
  }) => {
    test.setTimeout(180_000);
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
    const candEmail = `npref-cand-${runTag}@example.com`;
    let syntheticCandId = '';
    let syntheticJobId = '';
    let syntheticAppId = '';

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });

      const cand = await prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hr1.passwordHash,
          fullName: `Prefs Candidate ${runTag.slice(-4)}`,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: { create: {} },
        },
      });
      syntheticCandId = cand.id;

      const resume = await prisma.resume.create({
        data: {
          candidateId: cand.id,
          storageKey: `npref-${runTag}.pdf`,
          originalName: `npref-${runTag}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: runTag.padEnd(64, 'c').slice(0, 64),
        },
      });

      const job = await prisma.job.create({
        data: {
          companyId: tidewell.id,
          createdBy: hr1.id,
          slug: `npref-job-${runTag}`,
          title: `Notifications Systems Role ${runTag.slice(-5)}`,
          department: 'Platform',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Build reliable notification delivery.',
          requirements: 'TypeScript and PostgreSQL.',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
        },
      });
      syntheticJobId = job.id;

      const application = await prisma.application.create({
        data: {
          jobId: job.id,
          candidateId: cand.id,
          resumeId: resume.id,
          status: 'APPLIED',
          version: 1,
          history: {
            create: [{ toStatus: 'APPLIED', actor: { connect: { id: cand.id } } }],
          },
        },
      });
      syntheticAppId = application.id;

      // 1. Candidate signs in -> opens /notifications
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/me/in-app-notification-preferences') && r.status() === 200,
        ),
        page.goto('/notifications'),
      ]);
      await expect(page.getByRole('heading', { name: 'In-app notification preferences' })).toBeVisible();

      const secSwitch = page.getByRole('switch', { name: 'Security and account notices' });
      await expect(secSwitch).toBeVisible();
      await expect(secSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(secSwitch).toBeDisabled();
      await expect(page.getByText('Always on', { exact: true })).toBeVisible();

      // Axe + responsive check at 1440px light/dark & 390px HI dark
      await checkA11yAndOverflow(page, 'Notifications Prefs 1440 Light EN');
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await checkA11yAndOverflow(page, 'Notifications Prefs 1440 Dark EN');

      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
      await expect(
        page.getByRole('heading', { name: 'इन-ऐप सूचना प्राथमिकताएं' }),
      ).toBeVisible();
      await expect(page.getByText('हमेशा चालू')).toBeVisible();
      await checkA11yAndOverflow(page, 'Notifications Prefs 390 Dark HI');

      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await page.setViewportSize({ width: 1440, height: 900 });

      // 2. Toggle Messages and referrals OFF and verify persistence across reload
      const msgSwitch = page.getByRole('switch', { name: 'Messages and referrals' });
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/me/in-app-notification-preferences') &&
            r.request().method() === 'PUT' &&
            r.status() === 200,
        ),
        msgSwitch.click(),
      ]);
      await expect(msgSwitch).toHaveAttribute('aria-checked', 'false');
      await page.reload();
      await expect(page.getByRole('switch', { name: 'Messages and referrals' })).toHaveAttribute(
        'aria-checked',
        'false',
      );

      // 3. HR sends a message -> muted notification does NOT appear; then Candidate re-enables and next message arrives
      await page.getByRole('button', { name: 'Account menu' }).click();
      await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);

      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto(`/hr/applications/${syntheticAppId}?tab=messages`);
      await page.getByLabel('Write a message').fill('Muted message test');
      await page.getByRole('button', { name: 'Send message' }).click();
      await expect(page.getByText('Muted message test').first()).toBeVisible();

      await page.getByRole('button', { name: 'Sign out' }).click();
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await page.goto('/notifications');
      await expect(page.getByText(/Muted message test/)).toHaveCount(0);

      // Re-enable Messages and referrals
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/me/in-app-notification-preferences') &&
            r.request().method() === 'PUT' &&
            r.status() === 200,
        ),
        page.getByRole('switch', { name: 'Messages and referrals' }).click(),
      ]);
      await expect(page.getByRole('switch', { name: 'Messages and referrals' })).toHaveAttribute(
        'aria-checked',
        'true',
      );

      await page.getByRole('button', { name: 'Account menu' }).click();
      await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto(`/hr/applications/${syntheticAppId}?tab=messages`);
      await page.getByLabel('Write a message').fill('Delivered after re-enabling');
      await page.getByRole('button', { name: 'Send message' }).click();
      await expect(page.getByText('Delivered after re-enabling').first()).toBeVisible();

      await page.getByRole('button', { name: 'Sign out' }).click();
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await page.goto('/notifications');
      await expect(page.getByText(/Delivered after re-enabling/)).toBeVisible();

      expect(consoleErrors).toEqual([]);
    } finally {
      if (syntheticAppId) {
        await prisma.applicationMessage
          .deleteMany({ where: { applicationId: syntheticAppId } })
          .catch(() => {});
        await prisma.application.deleteMany({ where: { id: syntheticAppId } }).catch(() => {});
      }
      if (syntheticJobId) {
        await prisma.job.deleteMany({ where: { id: syntheticJobId } }).catch(() => {});
      }
      if (syntheticCandId) {
        await prisma.inAppNotification
          .deleteMany({ where: { userId: syntheticCandId } })
          .catch(() => {});
        await prisma.userNotificationPreference
          .deleteMany({ where: { userId: syntheticCandId } })
          .catch(() => {});
        await prisma.resume.deleteMany({ where: { candidateId: syntheticCandId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: syntheticCandId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

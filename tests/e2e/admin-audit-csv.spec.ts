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
    throw new Error('TEST_DATABASE_URL is required for Playwright audit CSV tests');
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
    `${label} serious/critical axe issues: ${JSON.stringify(severe.map((v) => v.id))}`,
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

test.describe('Admin Audit Log & Safe CSV Exports (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('admin filters audit log with date range and downloads formula-safe CSV; HR exports formula-safe applications CSV without scores or photos', async ({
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
    const syntheticId = `e2e-audit-${Date.now()}`;
    let insertedLogId = '';

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const adminUser = await prisma.user.findFirstOrThrow({
        where: { companyId: tidewell.id, roleCode: 'ADMIN' },
      });

      const logRow = await prisma.activityLog.create({
        data: {
          companyId: tidewell.id,
          actorId: adminUser.id,
          action: 'AUDIT_CSV_E2E_CHECK',
          entityType: 'job',
          entityId: adminUser.id,
          details: { tag: syntheticId, messageBody: 'HIDDEN_CHAT_BODY' },
          createdAt: new Date('2026-07-15T12:00:00.000Z'),
        },
      });
      insertedLogId = logRow.id;

      // 1. Admin views /admin/activity across 1440/390, Light/Dark, EN/HI with axe checks
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, 'admin@tidewell.example.com', SEED_PASSWORD, /\/admin$/);

      await page.goto('/admin/activity');
      await expect(page.getByRole('heading', { name: 'Company activity log' })).toBeVisible();

      await page.getByLabel('Action').click();
      await page.getByRole('option', { name: 'AUDIT_CSV_E2E_CHECK' }).click();
      await expect(page).toHaveURL(/action=AUDIT_CSV_E2E_CHECK/);
      await page.getByLabel('From date').fill('2026-07-01');
      await expect(page).toHaveURL(/action=AUDIT_CSV_E2E_CHECK/);
      await expect(page).toHaveURL(/dateFrom=2026-07-01/);
      await page.getByLabel('To date').fill('2026-07-31');
      await expect(page).toHaveURL(/action=AUDIT_CSV_E2E_CHECK/);
      await expect(page).toHaveURL(/dateFrom=2026-07-01/);
      await expect(page).toHaveURL(/dateTo=2026-07-31/);

      await expect(page.locator('tbody tr')).toHaveCount(1);
      await expect(page.getByRole('cell', { name: 'AUDIT_CSV_E2E_CHECK' })).toBeVisible();

      await checkA11yAndOverflow(page, 'Admin Activity 1440 Light');
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await checkA11yAndOverflow(page, 'Admin Activity 1440 Dark');

      await page.setViewportSize({ width: 390, height: 844 });
      await checkA11yAndOverflow(page, 'Admin Activity 390 Dark');
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
      await expect(page.getByRole('heading', { name: 'कंपनी गतिविधि लॉग' })).toBeVisible();
      await checkA11yAndOverflow(page, 'Admin Activity 390 Dark HI');

      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await page.setViewportSize({ width: 1440, height: 900 });

      const exportHref = await page
        .getByRole('link', { name: 'Export filtered CSV' })
        .getAttribute('href');
      expect(exportHref).toContain('/api/admin/activity/export.csv');
      expect(exportHref).toContain('action=AUDIT_CSV_E2E_CHECK');
      const auditCsvRes = await page.request.get(exportHref!);
      expect(auditCsvRes.status()).toBe(200);
      expect(auditCsvRes.headers()['content-type']).toContain('text/csv');
      const auditCsvText = await auditCsvRes.text();
      expect(auditCsvText).toContain('Log ID,Actor,Action,Entity Type,Record ID,Timestamp');
      expect(auditCsvText).toContain('AUDIT_CSV_E2E_CHECK');
      expect(auditCsvText).not.toContain('HIDDEN_CHAT_BODY');

      // 2. HR downloads applications CSV from /hr/pipeline without scores or photos
      await page.getByRole('button', { name: 'Sign out' }).click();
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

      await page.goto('/hr/pipeline');
      const hrCsvHref = await page
        .getByRole('link', { name: 'Export CSV' })
        .getAttribute('href');
      expect(hrCsvHref).toContain('/api/applications/export.csv');
      const appsCsvRes = await page.request.get(hrCsvHref!);
      expect(appsCsvRes.status()).toBe(200);
      const appsCsvText = await appsCsvRes.text();
      expect(appsCsvText).toContain(
        'Application ID,Candidate Name,Candidate Email,Job Title,Department,Stage,Submitted At,Last Updated',
      );
      expect(appsCsvText.toLowerCase()).not.toContain('match');
      expect(appsCsvText.toLowerCase()).not.toContain('photo');

      expect(consoleErrors).toEqual([]);
    } finally {
      if (insertedLogId) {
        await prisma.activityLog.deleteMany({ where: { id: insertedLogId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

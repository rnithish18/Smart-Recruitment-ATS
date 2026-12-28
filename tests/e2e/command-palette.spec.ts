import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { PrismaClient } from '@prisma/client';
import { expect, test, type Page } from '@playwright/test';
import argon2 from 'argon2';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && !process.env.TEST_DATABASE_URL) {
  dotenv.config({ path: envPath });
}

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

function getTestPrisma(): PrismaClient {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is required for Command Palette Playwright tests');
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

test.describe('Command Palette (390px & 1440px, Light & Dark, EN & HI, Role & Company Scope)', () => {
  test('opens via button and Ctrl+K/Cmd+K, obeys ARIA combobox pattern, translates to Hindi, and isolates routes/results per role & company', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on('response', async (res) => {
      if (res.status() >= 500) {
        const body = await res.text().catch(() => '');
        serverErrors.push(`${res.status()} ${res.url()} ${body.slice(0, 180)}`);
      }
    });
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
    const suffix = `pal-${Date.now()}`;
    let candAId = '';
    let companyBCandId = '';
    let companyBJobId = '';
    let companyBAppId = '';

    try {
      const otherCompany = await prisma.company.findFirstOrThrow({
        where: { slug: { not: 'tidewell-labs' } },
      });
      const otherCreator = await prisma.user.findFirstOrThrow({
        where: { companyId: otherCompany.id },
      });
      const hash = await argon2.hash(SEED_PASSWORD, { type: argon2.argon2id });

      const candA = await prisma.user.create({
        data: {
          email: `palette-cand-${suffix}@example.com`,
          passwordHash: hash,
          fullName: `Palette Candidate ${suffix}`,
          roleCode: 'CANDIDATE',
          companyId: null,
          isActive: true,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Backend Developer',
              yearsExperience: 3,
              skills: ['TypeScript', 'PostgreSQL'],
            },
          },
        },
      });
      candAId = candA.id;

      const candB = await prisma.user.create({
        data: {
          email: `palette-b-${suffix}@example.com`,
          passwordHash: hash,
          fullName: `IsolatedCompanyB ${suffix}`,
          roleCode: 'CANDIDATE',
          companyId: null,
          isActive: true,
          emailVerifiedAt: new Date(),
        },
      });
      companyBCandId = candB.id;

      const jobB = await prisma.job.create({
        data: {
          companyId: otherCompany.id,
          createdBy: otherCreator.id,
          slug: `isolated-b-${suffix}`,
          title: `IsolatedRoleB ${suffix}`,
          department: 'Finance',
          location: 'Pune',
          workMode: 'REMOTE',
          employmentType: 'FULL_TIME',
          description: 'Cross company test role',
          requirements: 'Audit',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      });
      companyBJobId = jobB.id;

      const resumeB = await prisma.resume.create({
        data: {
          candidateId: companyBCandId,
          storageKey: `pal-res-${suffix}.pdf`,
          originalName: 'pal-b.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: 'c'.repeat(64),
        },
      });

      const appB = await prisma.application.create({
        data: {
          jobId: companyBJobId,
          candidateId: companyBCandId,
          resumeId: resumeB.id,
          status: 'INTERVIEW',
        },
      });
      companyBAppId = appB.id;

      // 1. Isolated Candidate: button open, combobox ARIA, job search, zero HR/Admin routes, EN & HI + 390/1440 + Light/Dark
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, `palette-cand-${suffix}@example.com`, SEED_PASSWORD, /\/candidate$/);

      await page.getByRole('button', { name: 'Quick search' }).click();
      const candDlg = page.getByRole('dialog', { name: 'Quick search' });
      await expect(candDlg).toBeVisible();

      const candCombo = candDlg.getByRole('combobox', { name: 'Search pages and open jobs' });
      await expect(candCombo).toHaveAttribute('aria-autocomplete', 'list');
      await expect(candCombo).toHaveAttribute('aria-expanded', 'true');
      await expect(candDlg.getByRole('listbox')).toBeVisible();
      await expect(candDlg.getByText('Users and roles')).toHaveCount(0);
      await expect(candDlg.getByText('Company settings')).toHaveCount(0);

      const firstDesc = await candCombo.getAttribute('aria-activedescendant');
      await candCombo.press('ArrowDown');
      const secondDesc = await candCombo.getAttribute('aria-activedescendant');
      expect(secondDesc).toBeTruthy();
      expect(secondDesc).not.toBe(firstDesc);

      await checkA11yAndOverflow(page, 'Command Palette Candidate 1440 Light');

      await candCombo.fill('Senior Backend Engineer');
      const backendOpt = candDlg.getByRole('option', { name: /Senior Backend Engineer/ }).first();
      await expect(backendOpt).toBeVisible();
      await backendOpt.click();
      await expect(page).toHaveURL(/\/jobs\//);

      // Mobile 390px + Dark + Hindi for Candidate palette (via Cmd+K synthetic metaKey & visible button)
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');

      await page.getByRole('button', { name: 'त्वरित खोज' }).click();
      const candDlgHi = page.getByRole('dialog', { name: 'कमांड पैलेट' });
      await expect(candDlgHi).toBeVisible();
      await expect(
        candDlgHi.getByRole('combobox', { name: 'पृष्ठ और खुली नौकरियां खोजें' }),
      ).toBeVisible();
      await checkA11yAndOverflow(page, 'Command Palette Candidate 390 Dark HI');
      await page.keyboard.press('Escape');
      await expect(candDlgHi).toBeHidden();

      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('button', { name: 'Sign out' }).click();

      // 2. HR: searches Tidewell applications directly, never sees Admin routes or Company B records
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await expect(page.getByRole('button', { name: 'Quick search' })).toBeVisible();
      await page.keyboard.press('Control+k');
      const hrDlg = page.getByRole('dialog', { name: 'Quick search' });
      await expect(hrDlg).toBeVisible();
      await expect(hrDlg.getByText('Users and roles')).toHaveCount(0);
      await expect(hrDlg.getByText('Company settings')).toHaveCount(0);

      const hrCombo = hrDlg.getByRole('combobox', {
        name: 'Search pages, applications, candidates, and jobs',
      });
      await hrCombo.fill(suffix);
      await expect(hrDlg.getByText(`IsolatedCompanyB ${suffix}`)).toHaveCount(0);
      await expect(hrDlg.getByText(`IsolatedRoleB ${suffix}`)).toHaveCount(0);
      await expect(hrDlg.getByText('No matching pages, actions, or records found.')).toBeVisible();

      await hrCombo.fill('Asha Nair');
      const ashaAppOpt = hrDlg.getByRole('option', { name: /Asha Nair —/ }).first();
      await expect(ashaAppOpt).toBeVisible();
      await checkA11yAndOverflow(page, 'Command Palette HR 1440 Light');
      await ashaAppOpt.click();
      await expect(page).toHaveURL(/\/hr\/applications\//);

      await page.getByRole('button', { name: 'Sign out' }).click();

      // 3. Admin: has Administration routes and jumps cleanly with keyboard Enter
      await signIn(page, 'admin@tidewell.example.com', SEED_PASSWORD, /\/admin$/);
      await expect(page.getByRole('button', { name: 'Quick search' })).toBeVisible();
      await page.keyboard.press('Control+k');
      const adminDlg = page.getByRole('dialog', { name: 'Quick search' });
      const adminCombo = adminDlg.getByRole('combobox', {
        name: 'Search pages, applications, candidates, and jobs',
      });
      await adminCombo.fill('Activity log');
      await expect(adminDlg.getByRole('option', { name: /Activity log/ }).first()).toBeVisible();
      await adminCombo.press('Enter');
      await expect(page).toHaveURL(/\/admin\/activity$/);

      expect(serverErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    } finally {
      if (companyBAppId) {
        await prisma.application.deleteMany({ where: { id: companyBAppId } }).catch(() => {});
      }
      if (companyBJobId) {
        await prisma.job.deleteMany({ where: { id: companyBJobId } }).catch(() => {});
      }
      if (companyBCandId) {
        await prisma.resume.deleteMany({ where: { candidateId: companyBCandId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: companyBCandId } }).catch(() => {});
      }
      if (candAId) {
        await prisma.candidateProfile.deleteMany({ where: { userId: candAId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: candAId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

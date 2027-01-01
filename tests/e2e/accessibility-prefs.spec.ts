import { expect, test } from '@playwright/test';
import {
  checkA11yAndOverflow,
  getTestPrisma,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Accessibility Preferences (390px & 1440px, Light & Dark, EN & HI, Loader)', () => {
  test('stores text size, reduced motion, and high contrast per user, applies on loader and all pages, and passes axe in light/dark EN/HI', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);

    const prisma = getTestPrisma();
    const runTag = `${Date.now()}`;
    const candEmail = `a11y-e2e-${runTag}@example.com`;
    let syntheticCandId = '';

    try {
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });
      const cand = await prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hr1.passwordHash,
          fullName: `A11y Candidate ${runTag.slice(-4)}`,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: { create: {} },
        },
      });
      syntheticCandId = cand.id;

      // 1. Candidate opens /accessibility from Account menu (1440px Light EN)
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);

      const defaultBodyFont = await page.evaluate(() =>
        parseFloat(window.getComputedStyle(document.body).fontSize),
      );
      expect(defaultBodyFont).toBeCloseTo(14, 0);

      await page.getByRole('button', { name: 'Account menu' }).click();
      await page.getByRole('menu').getByRole('link', { name: 'Accessibility' }).click();
      await expect(page).toHaveURL(/\/accessibility$/);
      await expect(
        page.getByRole('heading', { name: 'Display and motion preferences' }),
      ).toBeVisible();

      // Enable Extra large text, Reduced motion, and High contrast
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/me/accessibility') &&
            r.request().method() === 'PATCH' &&
            r.status() === 200,
        ),
        page.getByLabel(/Extra large/i).click(),
      ]);
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/me/accessibility') &&
            r.request().method() === 'PATCH' &&
            r.status() === 200,
        ),
        page.getByRole('switch', { name: 'Reduced motion' }).click(),
      ]);
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/me/accessibility') &&
            r.request().method() === 'PATCH' &&
            r.status() === 200,
        ),
        page.getByRole('switch', { name: 'High contrast mode' }).click(),
      ]);

      await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'larger');
      await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
      await expect(page.locator('html')).toHaveAttribute('data-high-contrast', 'true');

      const scaledBodyFont = await page.evaluate(() =>
        parseFloat(window.getComputedStyle(document.body).fontSize),
      );
      expect(scaledBodyFont).toBeGreaterThanOrEqual(17.5);

      // Verify Light High Contrast + Larger Text passes axe & overflow at 1440px
      await checkA11yAndOverflow(page, 'Accessibility Prefs HC Light 1440 EN');

      // Switch to Dark theme -> verify Dark High Contrast passes axe at 1440px
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await checkA11yAndOverflow(page, 'Accessibility Prefs HC Dark 1440 EN');

      // Switch to Hindi at 390px mobile -> verify translated controls, zero overflow, & axe clean
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
      await expect(
        page.getByRole('heading', { name: 'प्रदर्शन और गति प्राथमिकताएं' }),
      ).toBeVisible();
      await checkA11yAndOverflow(page, 'Accessibility Prefs HC Dark 390 HI');

      // Verify settings also apply on /jobs and /candidate under High Contrast + Larger Text
      await page.goto('/jobs');
      await checkA11yAndOverflow(page, 'Jobs Page HC Dark 390 HI');

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to light theme' }).click();

      // 2. Verify startup loader (#ats-preloader) receives high contrast, reduced motion, and larger text BEFORE React boots!
      let releaseMain!: () => void;
      const mainHold = new Promise<void>((resolve) => {
        releaseMain = resolve;
      });
      await page.route('**/src/main.tsx*', async (route) => {
        await mainHold;
        await route.continue();
      });

      const navPromise = page.goto('/candidate');
      const preloader = page.locator('#ats-preloader');
      await expect(preloader).toBeAttached();
      const loaderState = await page.evaluate(() => {
        const root = document.documentElement;
        const el = document.getElementById('ats-preloader');
        const ring = el?.querySelector('.ats-ring-a');
        return {
          textScale: root.dataset.textScale,
          reducedMotion: root.dataset.reducedMotion,
          highContrast: root.dataset.highContrast,
          preloaderBg: el ? window.getComputedStyle(el).backgroundColor : '',
          ringAnim: ring ? window.getComputedStyle(ring).animationName : '',
        };
      });
      expect(loaderState.textScale).toBe('larger');
      expect(loaderState.reducedMotion).toBe('true');
      expect(loaderState.highContrast).toBe('true');
      expect(loaderState.preloaderBg).toBe('rgb(0, 0, 0)');
      expect(loaderState.ringAnim).toBe('none');

      releaseMain();
      await navPromise;
      await page.unroute('**/src/main.tsx*');
      await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

      // 3. Reset to defaults via /accessibility button and confirm DB persistence
      await page.goto('/accessibility');
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/me/accessibility') &&
            r.request().method() === 'PATCH' &&
            r.status() === 200,
        ),
        page.getByRole('button', { name: 'Reset to defaults' }).click(),
      ]);
      await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'standard');
      await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'false');
      await expect(page.locator('html')).toHaveAttribute('data-high-contrast', 'false');

      const dbRow = await prisma.user.findUniqueOrThrow({ where: { id: syntheticCandId } });
      expect(dbRow.textScale).toBe('standard');
      expect(dbRow.reducedMotion).toBe(false);
      expect(dbRow.highContrast).toBe(false);

      expect(consoleErrors).toEqual([]);
    } finally {
      if (syntheticCandId) {
        await prisma.candidateProfile
          .deleteMany({ where: { userId: syntheticCandId } })
          .catch(() => {});
        await prisma.user.deleteMany({ where: { id: syntheticCandId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

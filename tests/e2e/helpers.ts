import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { PrismaClient } from '@prisma/client';
import { expect, type Page } from '@playwright/test';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && !process.env.TEST_DATABASE_URL) {
  dotenv.config({ path: envPath });
}

export const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

export function getTestPrisma(): PrismaClient {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is required for Playwright E2E tests');
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

export async function waitForPaint(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.race([
      Promise.all(
        document.getAnimations().map((anim) => {
          const timing = anim.effect?.getComputedTiming();
          if ((timing && timing.iterations === Infinity) || anim.playState !== 'running') {
            return Promise.resolve();
          }
          return anim.finished.catch(() => undefined);
        }),
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 600)),
    ]);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

export async function checkSeriousA11y(page: Page, label: string): Promise<void> {
  await waitForPaint(page);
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
}

export async function checkA11yAndOverflow(page: Page, label: string): Promise<void> {
  await checkSeriousA11y(page, label);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, `${label} horizontal overflow`).toBe(false);
}

export async function signIn(
  page: Page,
  email: string,
  password: string,
  expectedUrl: RegExp,
): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/Email address|ईमेल/i).fill(email);
  await page.getByLabel(/Password|पासवर्ड/i).fill(password);
  await Promise.all([
    page.waitForResponse(
      (res) =>
        res.url().includes('/api/auth/login') &&
        res.request().method() === 'POST' &&
        res.status() === 200,
    ),
    page.locator('form button[type="submit"]').click(),
  ]);
  await expect(page).toHaveURL(expectedUrl);
}

export function trackConsoleErrors(page: Page): string[] {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (
        !text.includes('status of 400') &&
        !text.includes('status of 401') &&
        !text.includes('status of 403') &&
        !text.includes('WebSocket') &&
        !text.includes('ERR_FAILED')
      ) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  return consoleErrors;
}

export async function maybeSaveScreenshot(
  page: Page,
  fileName: string,
  options: { fullPage?: boolean } = {},
): Promise<void> {
  if (process.env.SAVE_E2E_SCREENSHOTS !== '1') {
    return;
  }
  const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
  fs.mkdirSync(screenshotsDir, { recursive: true });
  await page.screenshot({
    path: path.join(screenshotsDir, fileName),
    fullPage: options.fullPage ?? false,
  });
}

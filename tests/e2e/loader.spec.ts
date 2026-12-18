import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

async function checkSeriousA11y(page: import('@playwright/test').Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    criticalOrSerious,
    `${label} serious/critical axe violations: ${JSON.stringify(criticalOrSerious.map((v) => ({ id: v.id, nodes: v.nodes.length })))}`,
  ).toEqual([]);
}

test.describe('Part 1 & Part 2 Logo v2 & Startup Preloader E2E', () => {
  test('loader appears on slow boot, passes axe, hides on render, and never blocks keyboard focus', async ({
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

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Slow boot check: pause /src/main.tsx until we inspect #ats-preloader
    let releaseAppBundle: (() => void) | null = null;
    const bundlePaused = new Promise<void>((resolve) => {
      releaseAppBundle = resolve;
    });

    await page.route('**/src/main.tsx*', async (route) => {
      await bundlePaused;
      await route.continue();
    });

    const gotoPromise = page.goto('/', { waitUntil: 'domcontentloaded' });

    const preloader = page.locator('#ats-preloader');
    await expect(preloader).toHaveAttribute('role', 'status');
    await expect(preloader).toHaveAttribute('aria-label', 'Loading Smart Recruitment ATS');
    await expect(preloader).toBeVisible();

    // Wait past the 0.25s delay + 0.3s fade-in animation so it renders visibly
    await page.waitForTimeout(700);
    await expect(preloader).toHaveCSS('opacity', '1');

    // Verify logo-v2 is referenced as a file, not an inline data URI
    const preloaderLogo = preloader.locator('img');
    await expect(preloaderLogo).toHaveAttribute('src', '/brand/logo-v2.png');
    await expect
      .poll(() =>
        preloaderLogo.evaluate(async (img: HTMLImageElement) => {
          if (!img.complete) return false;
          await img.decode().catch(() => undefined);
          return img.naturalWidth > 0;
        }),
      )
      .toBe(true);

    // Check axe while preloader is visible, then save screenshot
    await checkSeriousA11y(page, 'Startup preloader active');
    await page.screenshot({ path: path.join(screenshotsDir, 'part2-preloader-1440.png') });

    // Release the app bundle and confirm preloader fades out and detaches
    releaseAppBundle?.();
    await gotoPromise;
    await page.unroute('**/src/main.tsx*');

    await expect(preloader).toHaveCount(0, { timeout: 5000 });
    await expect(page.getByRole('heading', { name: /Open positions/ })).toBeVisible();

    // Verify no serious axe violations after render and keyboard Tab moves cleanly inside the page
    await checkSeriousA11y(page, 'Public Home after preloader');
    await page.keyboard.press('Tab');
    const focusedTag = await page.evaluate(() => ({
      tag: document.activeElement?.tagName ?? '',
      insideRoot: Boolean(document.getElementById('root')?.contains(document.activeElement)),
    }));
    expect(focusedTag.insideRoot).toBe(true);
    expect(['A', 'BUTTON', 'INPUT']).toContain(focusedTag.tag);

    // 2. Normal fast load at 390px mobile width: preloader hides and logo-v2 tiles render cleanly
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(preloader).toHaveCount(0, { timeout: 5000 });
    await expect(page.getByText('Smart Recruitment ATS').first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});

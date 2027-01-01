import { expect, test } from '@playwright/test';
import { checkSeriousA11y, maybeSaveScreenshot, trackConsoleErrors } from './helpers';

test.describe('Part 1 & Part 2 Logo v2 & Startup Preloader E2E', () => {
  test('loader appears on slow boot, passes axe, hides on render, and never blocks keyboard focus', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);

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

    // Wait for fade-in animation to reach full visibility
    await expect(preloader).toHaveCSS('opacity', '1');

    // Verify logo-v2 is referenced as a file, not an inline data URI
    const preloaderLogo = preloader.locator('img');
    await expect(preloaderLogo).toHaveAttribute('src', '/brand/logo-v2.png');
    await expect
      .poll(
        () =>
          preloaderLogo.evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
          ),
        { timeout: 15_000 },
      )
      .toBe(true);

    // Check axe while preloader is visible, then save screenshot
    await checkSeriousA11y(page, 'Startup preloader active');
    await maybeSaveScreenshot(page, 'part2-preloader-1440.png');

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

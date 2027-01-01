import { expect, test } from '@playwright/test';
import { checkA11yAndOverflow, SEED_PASSWORD, signIn, trackConsoleErrors } from './helpers';

test.describe('HR Analytics Print View (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('triggers browser window.print(), applies clean print stylesheet even from dark mode, shows Not enough data when sparse, contains no candidate PII, and passes axe', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);

    await page.addInitScript(() => {
      (window as unknown as { __printCalls?: number }).__printCalls = 0;
      window.print = () => {
        (window as unknown as { __printCalls: number }).__printCalls += 1;
      };
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

    await page.goto('/hr/analytics');
    const printBtn = page.getByRole('button', { name: 'Print or save as PDF' });
    await expect(printBtn).toBeVisible();
    await expect(page.getByText('Applications by stage')).toBeVisible();

    // Ensure no candidate personal data is rendered on Analytics
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('candidate1@example.com');
    expect(bodyText).not.toContain('Asha Nair');

    await checkA11yAndOverflow(page, 'HR Analytics Print Screen 1440 Light EN');

    // Clicking Print invokes browser window.print()
    await printBtn.click();
    const printCount = await page.evaluate(
      () => (window as unknown as { __printCalls?: number }).__printCalls ?? 0,
    );
    expect(printCount).toBe(1);

    // Switch to dark theme + check print stylesheet forces white crisp paper and hides nav/filters
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await checkA11yAndOverflow(page, 'HR Analytics Print Screen 1440 Dark EN');

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('aside')).toBeHidden();
    await expect(page.locator('header')).toBeHidden();
    await expect(page.getByTestId('analytics-print-header')).toBeVisible();
    await expect(
      page.getByText(/Aggregate hiring metrics only\. Candidate names, emails/i),
    ).toBeVisible();

    const printBg = await page.evaluate(
      () => window.getComputedStyle(document.body).backgroundColor,
    );
    expect(printBg).toBe('rgb(255, 255, 255)');
    const printBodyText = await page.locator('body').innerText();
    expect(printBodyText).not.toContain('candidate1@example.com');
    expect(printBodyText).not.toContain('Asha Nair');

    // Restore screen media -> verify sparse date range shows "Not enough data" cleanly in EN & HI + 390px Dark
    await page.emulateMedia({ media: 'screen' });
    await page.getByLabel('Submitted from').fill('2099-01-01');
    await expect(page).toHaveURL(/dateFrom=2099-01-01/);
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/api/analytics/summary') &&
          r.url().includes('dateFrom=2099-01-01') &&
          r.url().includes('dateTo=2099-01-31') &&
          r.status() === 200,
      ),
      page.getByLabel('Submitted to').fill('2099-01-31'),
    ]);
    await expect(page.getByText('Not enough data').first()).toBeVisible();
    await expect(
      page.getByText('Not enough data: no applications submitted in the selected range.'),
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(
      page.getByRole('button', { name: 'प्रिंट करें या PDF के रूप में सहेजें' }),
    ).toBeVisible();
    await expect(page.getByText('पर्याप्त डेटा नहीं').first()).toBeVisible();
    await checkA11yAndOverflow(page, 'HR Analytics Sparse 390 Dark HI');

    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await page.setViewportSize({ width: 1440, height: 900 });

    expect(consoleErrors).toEqual([]);
  });
});

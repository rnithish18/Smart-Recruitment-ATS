import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

async function checkA11y(page: import('@playwright/test').Page, label: string) {
  await page.evaluate(() =>
    Promise.all(
      document.getAnimations().map((anim) => {
        const timing = anim.effect?.getComputedTiming();
        if (timing && timing.iterations === Infinity) {
          return Promise.resolve();
        }
        return anim.finished.catch(() => undefined);
      }),
    ),
  );
  await page.waitForTimeout(80);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    severe,
    `${label} serious/critical axe issues: ${JSON.stringify(severe.map((v) => ({ id: v.id, count: v.nodes.length })))}`,
  ).toEqual([]);
}

test.describe('Part 2 Level 4 Stage 1 E2E', () => {
  test('verifies Google button visibility, EN/HI switcher, real-time/polling chat, referrals, CSV import, public feeds & API keys at 1440px and 390px', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          !text.includes('status of 401') &&
          !text.includes('status of 403') &&
          !text.includes('WebSocket')
        ) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Login page hides Google sign-in button when env vars are missing
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByText('Continue with Google')).toHaveCount(0);

    // When runtime config advertises googleAuthEnabled=true, button renders cleanly
    await page.route('**/api/public/config', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({
        status: response.status(),
        contentType: 'application/json',
        body: JSON.stringify({ ...body, googleAuthEnabled: true }),
      });
    });
    await page.reload();
    await expect(page.getByRole('link', { name: /Continue with Google/i })).toBeVisible();
    await checkA11y(page, 'Login with Google option');
    await page.unroute('**/api/public/config');

    // 2. Public Jobs feeds links
    await page.goto('/jobs');
    await expect(page.getByRole('link', { name: 'JSON feed' })).toHaveAttribute(
      'href',
      '/api/public/feed.json',
    );
    await expect(page.getByRole('link', { name: 'RSS feed' })).toHaveAttribute(
      'href',
      '/api/public/feed.xml',
    );
    const feedJson = await request.get('/api/public/feed.json');
    expect(feedJson.status()).toBe(200);
    const feedRss = await request.get('/api/public/feed.xml');
    expect(feedRss.status()).toBe(200);

    // 3. Candidate signs in, switches language EN <-> HI, submits & withdraws referral, uses live/fallback chat
    await page.goto('/login');
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    // Switch to Hindi and confirm nav + reload persistence
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/me/language') &&
          res.request().method() === 'PATCH' &&
          res.status() === 200,
      ),
      page.getByRole('button', { name: 'हिन्दी', exact: true }).click(),
    ]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(
      page.getByTestId('sidebar-scroll-area').getByRole('link', { name: 'मेरे आवेदन' }),
    ).toBeVisible();

    await page.goto('/candidate/referrals');
    await expect(page.getByRole('heading', { name: 'उम्मीदवार रेफरल' })).toBeVisible();

    // Switch back to English cleanly
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/me/language') &&
          res.request().method() === 'PATCH' &&
          res.status() === 200,
      ),
      page.getByRole('button', { name: 'EN', exact: true }).click(),
    ]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { name: 'Candidate referrals' })).toBeVisible();
    await checkA11y(page, 'Candidate Referrals EN');

    // Mobile 390px layout check on CandidateReferralsPage
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    const contactEmail = `e2e-ref-${Date.now()}@example.org`;
    await page.getByLabel('Open position').click();
    await page.getByRole('option', { name: /Tidewell/i }).first().click();
    await page.getByLabel('Contact full name').fill('Meera Deshmukh');
    await page.getByLabel('Contact email address').fill(contactEmail);
    await page.getByRole('button', { name: 'Submit referral' }).click();
    await expect(page.getByText('Confirm candidate consent before submitting.')).toBeVisible();

    await page
      .getByRole('checkbox', {
        name: /I confirm this person agreed to be referred/i,
      })
      .click();
    await page.getByRole('button', { name: 'Submit referral' }).click();
    await expect(page.getByText('Referral submitted')).toBeVisible();
    await expect(page.getByText('Meera Deshmukh')).toBeVisible();

    // Open an existing candidate application to verify live Socket.IO chat works
    await page.goto('/candidate/applications');
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow).toBeVisible();
    await firstRow.click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);
    await expect(page.getByTestId('chat-transport-status')).toContainText(/Live updates active|Polling every 10s/);
    await page.getByLabel('Write a message').fill('Part 2 realtime socket verification ping');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText('Part 2 realtime socket verification ping').first()).toBeVisible();
    await checkA11y(page, 'Candidate Application Chat');

    // 4. HR signs in, sees Referrals tab without scores, imports draft jobs from CSV
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    await page.goto('/hr/candidates?tab=referrals');
    await expect(page.getByRole('heading', { name: 'Company referrals' })).toBeVisible();
    await expect(page.getByText('Meera Deshmukh')).toBeVisible();
    await checkA11y(page, 'HR Company Referrals');

    // CSV import with validation preview
    await page.goto('/hr/jobs');
    await page.getByRole('button', { name: 'Import CSV' }).click();
    const csvSample = [
      'title,department,location,workMode,employmentType,description,requirements,skills,minExperienceYears,salaryMin,salaryMax,salaryCurrency,openingsCount',
      '"E2E Imported Systems Engineer","Engineering","Bengaluru","HYBRID","FULL_TIME","Build resilient hiring services and workflow automation across our product stack.","4+ years working with TypeScript, React, and Postgres.","TypeScript;PostgreSQL",4,1500000,2100000,"INR",1',
    ].join('\n');
    await page.getByLabel('CSV rows').fill(csvSample);
    await page.getByRole('button', { name: 'Preview and validate' }).click();
    await expect(page.getByText('Valid rows: 1')).toBeVisible();
    await page.getByRole('button', { name: 'Import draft jobs' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByText('Draft jobs imported from CSV (1)')).toBeVisible();
    await expect(page.getByRole('cell', { name: /E2E Imported Systems Engineer/ })).toBeVisible();

    // 5. Admin signs in, creates and revokes a read-only public API key
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('admin@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto('/admin/company');
    await expect(page.getByRole('heading', { name: 'Read-only public API keys' })).toBeVisible();
    await page.getByLabel('Key label').fill('E2E Careers Sync Key');
    await page.getByRole('button', { name: 'Generate API key' }).click();
    await expect(page.getByTestId('generated-raw-api-key')).toBeVisible();
    await checkA11y(page, 'Admin Company API Keys');

    await page.getByRole('button', { name: 'Revoke key' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke key' }).click();
    await expect(page.getByText('API key revoked')).toBeVisible();

    // Clean up UI-created referral via candidate account so DB stays tidy
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.goto('/candidate/referrals');
    const withdrawBtn = page.getByRole('button', { name: 'Withdraw referral' }).first();
    if ((await withdrawBtn.count()) > 0) {
      await withdrawBtn.click();
      await page.getByRole('dialog').getByRole('button', { name: 'Withdraw referral' }).click();
      await expect(page.getByText('Referral withdrawn')).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
  });
});

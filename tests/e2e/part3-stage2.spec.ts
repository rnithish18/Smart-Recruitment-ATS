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

test.describe('Part 3 Level 4 Stage 2 E2E', () => {
  test('verifies talent pool opt-in & save, hiring forecast honesty, offer e-signature UI, MCQ assessments, reference link flow, and browser speech practice at 1440px and 390px', async ({
    page,
    browser,
  }) => {
    test.setTimeout(240_000);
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

    // 1. Candidate signs in -> Speech practice & Talent pool opt-in
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    // Speech practice (graceful built-in browser recognition notice, zero audio upload)
    await page.goto('/candidate/practice');
    await expect(page.getByText('Speech practice (browser only)').first()).toBeVisible();
    await expect(page.getByText(/no audio is uploaded or stored/i).first()).toBeVisible();
    await checkA11y(page, 'Candidate Speech Practice');

    // Candidate Talent pool opt-in on /candidate/profile
    await page.goto('/candidate/profile');
    const optInCheckbox = page.getByRole('checkbox', { name: /Open to Talent Pool discovery/i });
    await expect(optInCheckbox).toBeVisible();
    if (!(await optInCheckbox.isChecked())) {
      await optInCheckbox.click();
      await expect(page.getByText('Talent pool visibility updated')).toBeVisible();
    }

    // 2. HR logs in -> Talent pool, Hiring forecast, MCQ assessment creation, Reference request
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    // Talent pool discover & save without ranking
    await page.goto('/hr/candidates?tab=talent-pool');
    await expect(page.getByRole('heading', { name: 'Company talent pool' })).toBeVisible();
    await expect(page.getByText(/Zero ranking or scores/i).first()).toBeVisible();
    await expect(page.getByText('Asha Nair').first()).toBeVisible();
    await page.getByRole('button', { name: 'Save to talent pool' }).first().click();
    await page.getByLabel('Tags (comma-separated)').fill('Backend, PostgreSQL');
    await page.getByLabel('Recruiter notes').fill('Opted-in E2E pool candidate.');
    await page.getByRole('dialog').getByRole('button', { name: 'Save to talent pool' }).click();
    await expect(page.getByText('Saved to talent pool')).toBeVisible();
    await checkA11y(page, 'HR Talent Pool 1440');

    // Remove pool entry cleanly with confirmation dialog
    await page.getByRole('button', { name: 'Remove from pool' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove from pool' }).click();
    await expect(page.getByText('Removed from talent pool')).toBeVisible();

    // Hiring forecast in Analytics (honest numeric or Not enough data)
    await page.goto('/hr/analytics');
    await expect(page.getByTestId('hiring-forecast-card')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Hiring forecast' })).toBeVisible();
    await checkA11y(page, 'HR Analytics with Hiring Forecast');

    // Create MCQ Assessment
    await page.goto('/hr/assessments');
    const assessTitle = `E2E Architecture Quiz ${Date.now()}`;
    await page.getByLabel('Assessment title').fill(assessTitle);
    await page.getByLabel('Question prompt').fill('Which header protects against MIME sniffing?');
    await page.getByLabel(/Answer options/i).fill('X-Content-Type-Options: nosniff\nAllow: *\nCache-Control');
    await page.getByLabel(/Correct option number/i).fill('1');
    await page.getByRole('button', { name: 'Create assessment' }).click();
    await expect(page.getByText('MCQ assessment created')).toBeVisible();
    await expect(page.getByRole('heading', { name: assessTitle })).toBeVisible();
    await checkA11y(page, 'HR Assessments 1440');

    // Reference Request on an HR Application + Public consented submission in isolated context
    await page.goto('/hr/candidates?q=Asha');
    const ashaRow = page.locator('tbody tr', { hasText: 'Asha Nair' }).first();
    await expect(ashaRow).toBeVisible();
    await ashaRow.click();
    await expect(page).toHaveURL(/\/hr\/applications\//);
    const refTab = page.getByRole('tab', { name: /Reference requests/i });
    await expect(refTab).toBeVisible({ timeout: 15_000 });
    await refTab.click();
    await page.getByLabel('Referee full name').fill('Vikram Rao');
    await page.getByLabel('Referee email').fill('vikram.ref@example.org');
    await page.getByLabel('Working relationship').fill('Engineering Lead');
    await page.getByRole('button', { name: 'Send reference request link' }).click();
    await expect(page.getByTestId('reference-share-url')).toBeVisible();
    const shareUrl = (await page.getByTestId('reference-share-url').innerText()).trim();
    const refPath = new URL(shareUrl).pathname;

    // Public referee submits consented feedback in fresh unauthenticated context
    const refContext = await browser.newContext();
    const refPage = await refContext.newPage();
    await refPage.setViewportSize({ width: 390, height: 844 });
    await refPage.goto(`http://localhost:5174${refPath}`);
    await expect(refPage.getByRole('heading', { name: 'Professional reference feedback' })).toBeVisible();
    await refPage
      .getByRole('textbox', { name: 'Reference feedback' })
      .fill('Consistently delivered clean TypeScript and PostgreSQL features.');
    await refPage.getByRole('checkbox', { name: /I consent to share this reference feedback/i }).click();
    await refPage.getByRole('button', { name: 'Submit consented reference' }).click();
    await expect(refPage.getByText('Your consented reference feedback has been recorded.')).toBeVisible();
    const refMobileOverflow = await refPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(refMobileOverflow).toBe(false);
    await refContext.close();

    // HR verifies submitted feedback appears cleanly on References tab
    await page.reload();
    await page.getByRole('tab', { name: /Reference requests/i }).click();
    await expect(page.getByText('Consistently delivered clean TypeScript and PostgreSQL features.')).toBeVisible();

    // 3. Candidate signs back in -> Takes published MCQ assessment in browser & resets opt-in
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto('/candidate/assessments');
    await expect(page.getByRole('heading', { name: assessTitle })).toBeVisible();
    await page.getByRole('radio', { name: 'X-Content-Type-Options: nosniff' }).click();
    await page.getByRole('button', { name: 'Submit assessment' }).click();
    await expect(page.getByText('Fixed answer-key result: 1/1 (100%)')).toBeVisible();

    // Mobile 390px overflow check on CandidateAssessmentsPage
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });
    await checkA11y(page, 'Candidate Assessments 1440');

    // 4. Offer e-signature UI (candidate5 has a seeded ISSUED offer)
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('candidate5@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto('/candidate/applications');
    await page.getByRole('tab', { name: /^Offered/i }).click();
    await page.locator('tbody tr').first().click();
    await page.getByRole('link', { name: 'Review offer' }).click();
    await expect(page).toHaveURL(/\/candidate\/offers\//);
    await page.getByRole('button', { name: 'Accept offer' }).click();
    await page.getByLabel(/Typed full name/i).fill('Candidate Five');
    await page.getByRole('checkbox', { name: /No claim of legal validity is made/i }).click();
    await page.getByRole('button', { name: 'Confirm acceptance' }).click();
    await expect(page.getByTestId('offer-esignature-record')).toBeVisible();
    await expect(page.getByText(/No claim of legal validity is made/i).first()).toBeVisible();
    await checkA11y(page, 'Candidate Offer E-Signature 1440');

    expect(consoleErrors).toEqual([]);
  });
});

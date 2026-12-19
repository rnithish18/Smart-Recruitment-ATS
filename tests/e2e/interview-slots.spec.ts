import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

async function checkA11yAndOverflow(page: Page, label: string) {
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

test.describe('Interview Slot Booking Workflow (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('HR proposes 2 to 5 slots, candidate asks for new times, HR proposes again, candidate confirms slot updating .ics, Google Calendar, and notifications', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const runTag = String(Date.now()).slice(-6);
    const firstRoundTitle = `Slot Round ${runTag}`;
    const secondRoundTitle = `Final Slot Round ${runTag}`;
    const consoleErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          !text.includes('status of 400') &&
          !text.includes('status of 401') &&
          !text.includes('status of 403') &&
          !text.includes('WebSocket')
        ) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Candidate initially sees clean empty slot-proposal state at 1440px & 390px
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, 'candidate3@example.com', SEED_PASSWORD, /\/candidate$/);
    await page.goto('/candidate/interviews');
    const candSlotSection = page.getByTestId('candidate-slot-proposals');
    await expect(candSlotSection).toBeVisible({ timeout: 25_000 });
    await expect(candSlotSection).toContainText('No open interview slot proposals right now.');
    await checkA11yAndOverflow(page, 'Candidate Slots Empty 1440 Light');

    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await checkA11yAndOverflow(page, 'Candidate Slots Empty 390 Dark');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await page.getByRole('button', { name: 'Sign out' }).first().click();

    // 2. HR proposes 3 slots in America/New_York for Priya Iyer (candidate3)
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
    await page.goto('/hr/interviews');
    const hrSlotSection = page.getByTestId('hr-slot-proposals');
    await expect(hrSlotSection).toBeVisible({ timeout: 25_000 });
    await checkA11yAndOverflow(page, 'HR Interviews Empty Slots 1440 Light');

    await hrSlotSection.getByRole('button', { name: 'Propose time slots' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Application (Interview stage)').click();
    await page.getByRole('option', { name: /Priya Iyer/ }).first().click();
    await dialog.getByLabel('Interview title').fill(firstRoundTitle);
    await dialog.getByLabel('Time zone for these slots').click();
    await page.getByRole('option', { name: 'America/New_York', exact: true }).click();
    await dialog.getByRole('button', { name: 'Add slot' }).click();
    await dialog.getByRole('button', { name: 'Add slot' }).click();
    await dialog.getByRole('button', { name: 'Remove slot 4' }).click();
    await expect(dialog.getByLabel(/Slot \d+ \(America\/New_York\)/)).toHaveCount(3);

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/interview-slots') && r.status() === 201),
      dialog.getByRole('button', { name: 'Send time slots' }).click(),
    ]);

    const firstHrBatch = page
      .getByTestId('hr-slot-batch')
      .filter({ hasText: firstRoundTitle });
    await expect(firstHrBatch).toBeVisible();
    await expect(firstHrBatch).toContainText('Open');
    await expect(firstHrBatch).toContainText('America/New_York');

    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await checkA11yAndOverflow(page, 'HR Proposed Batch 1440 Dark');
    await page.setViewportSize({ width: 390, height: 844 });
    await checkA11yAndOverflow(page, 'HR Proposed Batch 390 Dark');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await page.getByRole('button', { name: 'Sign out' }).first().click();

    // 3. Candidate sees in-app notification, checks HI + light/dark + axe, tests validation, requests new times
    await signIn(page, 'candidate3@example.com', SEED_PASSWORD, /\/candidate$/);
    await page.goto('/notifications');
    await expect(
      page.getByText(`Pick an interview slot: ${firstRoundTitle}`).first(),
    ).toBeVisible();

    await page.goto('/candidate/interviews');
    const firstCandBatch = page
      .getByTestId('candidate-slot-batch')
      .filter({ hasText: firstRoundTitle });
    await expect(firstCandBatch).toBeVisible();
    await expect(firstCandBatch).toContainText('America/New_York');
    await expect(firstCandBatch.getByRole('button', { name: 'Choose this slot' })).toHaveCount(3);
    await checkA11yAndOverflow(page, 'Candidate Open Slots 1440 Light');

    // Hindi translation check (open proposal + slots UI)
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
      page.getByRole('button', { name: 'हिन्दी', exact: true }).click(),
    ]);
    await expect(page.getByText('प्रस्तावित साक्षात्कार समय')).toBeVisible();
    expect(await page.locator('body').innerText()).not.toContain('slots.');
    await checkA11yAndOverflow(page, 'Candidate Open Slots 1440 Hindi Light');

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
      page.getByRole('button', { name: 'EN', exact: true }).click(),
    ]);

    // Validation & focus on Request new times
    await firstCandBatch.getByRole('button', { name: 'Request new times' }).click();
    const noteField = firstCandBatch.getByLabel('Share your preferred days and times');
    await noteField.fill('No');
    await firstCandBatch.getByRole('button', { name: 'Send request' }).click();
    await expect(
      firstCandBatch.getByText('Enter at least 5 characters describing when you are available.'),
    ).toBeVisible();
    await expect(noteField).toBeFocused();

    const altNote = 'Available next Tuesday or Thursday afternoons in IST';
    await noteField.fill(altNote);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/request-new-times') && r.status() === 200),
      firstCandBatch.getByRole('button', { name: 'Send request' }).click(),
    ]);
    await expect(firstCandBatch).toContainText('New times requested');
    await expect(firstCandBatch).toContainText(altNote);
    await page.getByRole('button', { name: 'Sign out' }).first().click();

    // 4. HR sees notification + candidate note and proposes replacement slots
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
    await page.goto('/notifications');
    await expect(
      page.getByText(`New interview times requested: ${firstRoundTitle}`).first(),
    ).toBeVisible();

    await page.goto('/hr/interviews');
    const refreshedFirstHrBatch = page
      .getByTestId('hr-slot-batch')
      .filter({ hasText: firstRoundTitle });
    await expect(refreshedFirstHrBatch).toContainText('New times requested');
    await expect(refreshedFirstHrBatch).toContainText(altNote);

    await refreshedFirstHrBatch.getByRole('button', { name: 'Propose replacement slots' }).click();
    const dialog2 = page.getByRole('dialog');
    await dialog2.getByLabel('Interview title').fill(secondRoundTitle);
    await dialog2.getByLabel('Time zone for these slots').click();
    await page.getByRole('option', { name: 'Asia/Kolkata', exact: true }).click();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/interview-slots') && r.status() === 201),
      dialog2.getByRole('button', { name: 'Send time slots' }).click(),
    ]);
    await expect(
      page.getByTestId('hr-slot-batch').filter({ hasText: secondRoundTitle }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).first().click();

    // 5. Candidate chooses slot at 390px mobile viewport -> confirms interview, .ics & single Google Calendar link
    await signIn(page, 'candidate3@example.com', SEED_PASSWORD, /\/candidate$/);
    await page.goto('/candidate/interviews');
    await page.setViewportSize({ width: 390, height: 844 });

    const secondCandBatch = page
      .getByTestId('candidate-slot-batch')
      .filter({ hasText: secondRoundTitle });
    await expect(secondCandBatch).toBeVisible();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/choose') && r.status() === 200),
      secondCandBatch.getByRole('button', { name: 'Choose this slot' }).nth(1).click(),
    ]);

    await expect(secondCandBatch).toContainText('Confirmed');
    await expect(secondCandBatch).toContainText('Selected');

    const confirmedCard = page
      .locator('article')
      .filter({ hasText: secondRoundTitle })
      .filter({ hasText: 'Add to Google Calendar' });
    await expect(confirmedCard).toHaveCount(1);
    const gcalLinks = confirmedCard.getByRole('link', { name: 'Add to Google Calendar' });
    await expect(gcalLinks).toHaveCount(1);
    await expect(gcalLinks.first()).toHaveAttribute(
      'href',
      /https:\/\/calendar\.google\.com\/calendar\/render\?/,
    );

    const icsHref = await confirmedCard
      .getByRole('link', { name: 'Download .ics' })
      .getAttribute('href');
    expect(icsHref).toBeTruthy();
    const icsResp = await page.request.get(icsHref!);
    expect(icsResp.status()).toBe(200);
    expect(icsResp.headers()['content-type']).toContain('text/calendar');
    expect(await icsResp.text()).toContain(`SUMMARY:${secondRoundTitle}`);

    await checkA11yAndOverflow(page, 'Candidate Confirmed Slot 390 Light');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await checkA11yAndOverflow(page, 'Candidate Confirmed Slot 390 Dark');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await checkA11yAndOverflow(page, 'Candidate Confirmed Slot 1440 Light');

    await page.getByRole('button', { name: 'Sign out' }).first().click();

    // HR notification verified for confirmed booking
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
    await page.goto('/notifications');
    await expect(
      page.getByText(`Interview slot confirmed: ${secondRoundTitle}`).first(),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});

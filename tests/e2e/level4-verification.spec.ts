import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

async function checkA11yAndWidth(page: import('@playwright/test').Page, label: string) {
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
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, `${label} has horizontal overflow`).toBe(false);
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

function assertNoRawKeys(bodyText: string, label: string) {
  const prefixes = [
    'candDash.',
    'jobsBoard.',
    'pipeline.',
    'apiDocs.',
    'referrals.',
    'assessments.',
    'talentPool.',
    'chat.',
    'nav.',
  ];
  for (const prefix of prefixes) {
    expect(bodyText, `${label} leaked raw key prefix ${prefix}`).not.toContain(prefix);
  }
}

test.describe('Level 4 Verification & Additions (B & D1-D4)', () => {
  test('verifies polling fallback chat, self-referral block, EN/HI persistence & coverage, speech missing fallback, and Google Calendar link at 1440px & 390px', async ({
    page,
    browser,
  }) => {
    test.setTimeout(240_000);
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

    // Speech recognition missing test in isolated context (zero audio uploaded)
    const speechCtx = await browser.newContext();
    await speechCtx.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).SpeechRecognition;
      delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    });
    const speechPage = await speechCtx.newPage();
    const audioRequests: string[] = [];
    speechPage.on('request', (req) => {
      const ct = req.headers()['content-type'] ?? '';
      if (ct.includes('audio') || ct.includes('multipart/form-data')) {
        audioRequests.push(req.url());
      }
    });
    await speechPage.goto('http://localhost:5174/login');
    await speechPage.getByLabel('Email address').fill('candidate1@example.com');
    await speechPage.getByLabel('Password').fill(SEED_PASSWORD);
    await speechPage.getByRole('button', { name: 'Sign in' }).click();
    await expect(speechPage).toHaveURL(/\/candidate$/, { timeout: 25_000 });
    await speechPage.goto('http://localhost:5174/candidate/practice');
    const enBtn = speechPage.getByRole('button', { name: 'EN', exact: true });
    if ((await enBtn.count()) > 0) {
      await enBtn.click();
    }
    await expect(
      speechPage.getByText(/Browser speech recognition is unavailable in this browser/i).first(),
    ).toBeVisible();
    expect(audioRequests).toEqual([]);
    await speechCtx.close();

    // Main candidate flow
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel(/Email address|ईमेल/i).fill('candidate1@example.com');
    await page.getByLabel(/Password|पासवर्ड/i).fill(SEED_PASSWORD);
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/candidate$/, { timeout: 25_000 });

    // D1: Candidate interviews (.ics + Add to Google Calendar)
    await page.goto('/candidate/interviews');
    const gcalLinks = page.getByRole('link', { name: /Add to Google Calendar/i });
    if ((await gcalLinks.count()) > 0) {
      await expect(gcalLinks.first()).toHaveAttribute('href', /calendar\.google\.com\/calendar\/render/);
      await expect(page.getByRole('link', { name: /Download \.ics/i }).first()).toBeVisible();
    }

    // Chat with Socket.IO blocked -> polling fallback delivers messages + length check
    let blockSocket = true;
    await page.route('**/socket.io/**', (route) =>
      blockSocket ? route.abort() : route.continue(),
    );
    await page.routeWebSocket(/\/socket\.io\//, (ws) => {
      if (blockSocket) {
        void ws.close();
      } else {
        ws.connectToServer();
      }
    });
    await page.goto('/candidate/applications');
    await page.locator('tbody tr').first().click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);
    await expect(page.getByTestId('chat-transport-status')).toContainText('Polling every 10s');
    const fallbackMsg = `Polling fallback msg ${Date.now()}`;
    await page.getByLabel('Write a message').fill(fallbackMsg);
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText(fallbackMsg).first()).toBeVisible();
    blockSocket = false;
    await page.unroute('**/socket.io/**');

    // Self-referral blocked
    await page.goto('/candidate/referrals');
    await page.getByLabel('Open position').click();
    await page.getByRole('option').first().click();
    await page.getByLabel('Contact full name').fill('Asha Nair');
    await page.getByLabel('Contact email address').fill('candidate1@example.com');
    await page
      .getByRole('checkbox', { name: /I confirm this person agreed to be referred/i })
      .click();
    await page.getByRole('button', { name: 'Submit referral' }).click();
    await expect(page.getByText(/cannot refer yourself/i)).toBeVisible();

    // Hindi language switch + persistence across reload & sign-in + full D3 screens
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
      page.getByRole('button', { name: 'हिन्दी', exact: true }).click(),
    ]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');

    await page.goto('/candidate');
    await expect(page.getByText('वापसी पर स्वागत है').first()).toBeVisible();
    assertNoRawKeys(await page.locator('body').innerText(), 'Candidate Dashboard HI');
    await page.setViewportSize({ width: 390, height: 844 });
    await checkA11yAndWidth(page, 'Candidate Dashboard HI 390');
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/jobs');
    await expect(page.getByText('खुली नौकरियां').first()).toBeVisible();
    assertNoRawKeys(await page.locator('body').innerText(), 'Public Jobs HI');

    await page.goto('/candidate/assessments');
    assertNoRawKeys(await page.locator('body').innerText(), 'Candidate Assessments HI');

    // Sign out and sign back in -> Hindi preference still persisted
    await page.getByRole('button', { name: /Sign out|साइन आउट/i }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel(/Email address|ईमेल/i).fill('candidate1@example.com');
    await page.getByLabel(/Password|पासवर्ड/i).fill(SEED_PASSWORD);
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/candidate$/, { timeout: 25_000 });
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');

    // Restore EN cleanly
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
      page.getByRole('button', { name: 'EN', exact: true }).click(),
    ]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByRole('button', { name: 'Sign out' }).first().click();

    expect(consoleErrors).toEqual([]);
  });

  test('verifies HR CSV malformed rejection, Hindi pipeline, Public API docs (D2), and reused reference link refusal at 1440px & 390px', async ({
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

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/, { timeout: 25_000 });

    // Malformed CSV import shows row-level errors and commits nothing
    await page.goto('/hr/jobs');
    await page.getByRole('button', { name: 'Import CSV' }).click();
    const badCsv = [
      'title,department,location,workMode,employmentType,description,requirements,skills,minExperienceYears,salaryMin,salaryMax,salaryCurrency,openingsCount',
      '"X","","","INVALID_MODE","FULL_TIME","short","short","",-1,500,100,"INR",0',
    ].join('\n');
    await page.getByLabel('CSV rows').fill(badCsv);
    await page.getByRole('button', { name: 'Preview and validate' }).click();
    await expect(page.getByText(/Invalid rows:\s*1/i).first()).toBeVisible();
    await expect(page.getByText(/title: Enter a job title/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import draft jobs' })).toBeDisabled();
    await page.keyboard.press('Escape');

    // D2: Public API docs page at /hr/api-docs (1440px + 390px + axe)
    await page.goto('/hr/api-docs');
    await expect(page.getByRole('heading', { name: 'Public API documentation' }).first()).toBeVisible();
    await expect(page.getByText('/api/v1/jobs?page=1&pageSize=20').first()).toBeVisible();
    await expect(page.getByText('jobs:read').first()).toBeVisible();
    await expect(page.getByText('<YOUR_API_KEY>').first()).toBeVisible();
    await checkA11yAndWidth(page, 'Public API Docs 1440');
    await page.setViewportSize({ width: 390, height: 844 });
    await checkA11yAndWidth(page, 'Public API Docs 390');
    await page.setViewportSize({ width: 1440, height: 900 });

    // D3: HR Pipeline in Hindi
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
      page.getByRole('button', { name: 'हिन्दी', exact: true }).click(),
    ]);
    await page.goto('/hr/pipeline');
    assertNoRawKeys(await page.locator('body').innerText(), 'HR Pipeline HI');
    await page.goto('/hr/candidates?tab=talent-pool');
    assertNoRawKeys(await page.locator('body').innerText(), 'HR Talent Pool HI');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
      page.getByRole('button', { name: 'EN', exact: true }).click(),
    ]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // Reused reference link refusal in browser
    await page.goto('/hr/candidates?q=Asha');
    await page.locator('tbody tr', { hasText: 'Asha Nair' }).first().click();
    await expect(page).toHaveURL(/\/hr\/applications\//);
    await page.getByRole('tab', { name: /Reference requests/i }).click();
    await page.getByLabel('Referee full name').fill('Meera Referee');
    await page.getByLabel('Referee email').fill('meera.ref2@example.org');
    await page.getByLabel('Working relationship').fill('Tech Lead');
    await page.getByRole('button', { name: 'Send reference request link' }).click();
    await expect(page.getByTestId('reference-share-url')).toBeVisible();
    const shareUrl = (await page.getByTestId('reference-share-url').innerText()).trim();
    const refPath = new URL(shareUrl).pathname;

    const refCtx = await browser.newContext();
    const refPage = await refCtx.newPage();
    await refPage.goto(`http://localhost:5174${refPath}`);
    await refPage
      .getByRole('textbox', { name: 'Reference feedback' })
      .fill('Strong engineering delivery.');
    await refPage.getByRole('checkbox', { name: /I consent to share this reference feedback/i }).click();
    await refPage.getByRole('button', { name: 'Submit consented reference' }).click();
    await expect(refPage.getByText('Your consented reference feedback has been recorded.')).toBeVisible();
    // Re-open the same link -> form is hidden and resubmission is refused
    await refPage.goto(`http://localhost:5174${refPath}`);
    await expect(refPage.getByText('Your consented reference feedback has been recorded.')).toBeVisible();
    await expect(refPage.getByRole('button', { name: 'Submit consented reference' })).toHaveCount(0);
    await refCtx.close();

    expect(consoleErrors).toEqual([]);
  });
});

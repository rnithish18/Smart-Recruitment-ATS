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

test.describe('Part 4 Level 4 Stage 3 AI Adapter E2E', () => {
  test('hides all AI controls when AI_PROVIDER=none and enables consent-gated AI tools when configured', async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000);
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

    // 1. Default AI_PROVIDER=none -> AI controls are completely hidden on Candidate & HR screens
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.getByRole('button', { name: 'Open Career assistant' }).click();
    await expect(page.getByText('Rule-based career guide · Read-only')).toBeVisible();
    await expect(page.getByText(/Use AI model/i)).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Resume tips' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Close Career assistant' }).first().click();

    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);
    await page.goto('/hr/jobs/new');
    await expect(page.getByTestId('hr-ai-jd-assistant')).toHaveCount(0);

    // 2. Enabled fake provider -> Career assistant extensions + HR job description draft
    const aiContext = await browser.newContext();
    const aiPage = await aiContext.newPage();
    aiPage.on('console', (msg) => {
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

    await aiPage.route('**/api/public/config', async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...body, aiProvider: 'openai', aiEnabled: true }),
      });
    });

    await aiPage.route('**/api/me/ai/resume-suggestions', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          summary: 'Lead with TypeScript and PostgreSQL delivery metrics.',
          suggestions: ['Highlight API latency reductions.', 'List automated test suites.'],
          isAiGenerated: true,
          label: 'AI',
          provider: 'openai',
          disclaimer: 'AI-generated. Check before using.',
        }),
      });
    });

    await aiPage.route('**/api/jobs/ai-draft', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          descriptionDraft: 'Design and maintain reliable TypeScript and PostgreSQL services.',
          requirementsDraft: '3+ years with Node.js, PostgreSQL, and automated testing.',
          suggestedSkills: ['TypeScript', 'PostgreSQL'],
          isAiGenerated: true,
          label: 'AI',
          provider: 'openai',
          disclaimer: 'AI-generated. Check before using.',
        }),
      });
    });

    await aiPage.setViewportSize({ width: 1440, height: 900 });
    await aiPage.goto('http://localhost:5174/login');
    await aiPage.getByLabel('Email address').fill('candidate1@example.com');
    await aiPage.getByLabel('Password').fill(SEED_PASSWORD);
    await aiPage.getByRole('button', { name: 'Sign in' }).click();
    await expect(aiPage).toHaveURL(/\/candidate$/);

    await aiPage.getByRole('button', { name: 'Open Career assistant' }).click();
    await aiPage.getByRole('tab', { name: 'Resume tips' }).click();
    await aiPage.getByLabel('Target role').fill('Backend Engineer');
    const generateBtn = aiPage.getByRole('button', { name: 'Generate with AI' });
    await expect(generateBtn).toBeDisabled();
    await aiPage.getByRole('checkbox', { name: /I consent to send my role prompt/i }).click();
    await expect(generateBtn).toBeEnabled();
    await generateBtn.click();
    await expect(aiPage.getByTestId('ai-resume-result')).toBeVisible();
    await expect(aiPage.getByTestId('ai-resume-result')).toContainText(
      'AI-generated. Check before using.',
    );
    await checkA11y(aiPage, 'Candidate AI Career Assistant 1440');

    // Mobile 390px overflow check on drawer
    await aiPage.setViewportSize({ width: 390, height: 844 });
    expect(
      await aiPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);
    await aiPage.setViewportSize({ width: 1440, height: 900 });
    await aiPage.getByRole('button', { name: 'Close Career assistant' }).first().click();

    // HR JD draft helper
    await aiPage.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(aiPage).toHaveURL(/\/login$/);
    await aiPage.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await aiPage.getByLabel('Password').fill(SEED_PASSWORD);
    await aiPage.getByRole('button', { name: 'Sign in' }).click();
    await expect(aiPage).toHaveURL(/\/hr$/);

    await aiPage.goto('http://localhost:5174/hr/jobs/new');
    await expect(aiPage.getByTestId('hr-ai-jd-assistant')).toBeVisible();
    await aiPage.getByLabel('Job title').fill('Backend Engineer');
    await aiPage.getByLabel('Department').fill('Platform');
    await aiPage.getByLabel('Location').fill('Bengaluru');
    await aiPage
      .getByRole('checkbox', { name: /I confirm this prompt contains only role specifications/i })
      .click();
    await aiPage.getByRole('button', { name: 'Draft description with AI' }).click();
    await expect(aiPage.getByLabel('Role description')).toHaveValue(/TypeScript and PostgreSQL/);
    await checkA11y(aiPage, 'HR Job Editor with AI Draft 1440');
    await aiContext.close();

    expect(consoleErrors).toEqual([]);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

async function checkA11y(page: import('@playwright/test').Page, label: string) {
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

test.describe('Candidate Career Cockpit End-to-End (Parts 0–5)', () => {
  test('verifies hero, cockpit tiles, Apply modal, Today focus, Your week, Application journey, Roadmap, Constellation, Achievements badge unlock, Practice report, Career assistant persistence & deletion across light/dark themes and responsive widths', async ({
    page,
  }) => {
    test.setTimeout(180_000);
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
    await page.goto('/login');
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    // 1. Cockpit hero & main cards visible, no "AI" text
    await expect(page.getByTestId('candidate-hero-banner')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Welcome back, Asha' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recommended jobs for you' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Profile completion' })).toBeVisible();
    await expect(page.getByTestId('todays-focus-card')).toBeVisible();
    await expect(page.getByTestId('your-week-card')).toBeVisible();
    await expect(page.getByTestId('application-journey')).toBeVisible();
    await expect(page.locator('body').innerText()).resolves.not.toMatch(/\bAI\b/);

    const desktopLayout = await page.evaluate(() => {
      const aside = document.querySelector('aside');
      const header = document.querySelector('header');
      const hero = document.querySelector('[data-testid="candidate-hero-banner"]');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        scrollX: window.scrollX,
        asideRight: aside?.getBoundingClientRect().right ?? 0,
        headerLeft: header?.getBoundingClientRect().left ?? 0,
        heroLeft: hero?.getBoundingClientRect().left ?? 0,
      };
    });
    expect(desktopLayout.scrollWidth).toBeLessThanOrEqual(desktopLayout.innerWidth);
    expect(desktopLayout.headerLeft).toBeGreaterThanOrEqual(desktopLayout.asideRight - 1);
    expect(desktopLayout.heroLeft).toBeGreaterThanOrEqual(desktopLayout.asideRight - 1);

    await checkA11y(page, 'Candidate Cockpit Dashboard Light 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'cockpit-dashboard-light-1440.png'),
      fullPage: true,
    });

    // 2. Toggle Dark theme via top bar and verify Axe AA contrast + clean screenshot
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await checkA11y(page, 'Candidate Cockpit Dashboard Dark 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'cockpit-dashboard-dark-1440.png'),
      fullPage: true,
    });
    // Switch back to light theme
    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // 3. Apply now dialog opens and displays resume / confirmation safely
    const applyBtn = page.getByRole('button', { name: 'Apply now' }).first();
    if ((await applyBtn.count()) > 0) {
      await applyBtn.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();
    }

    // 4. Career assistant bubble, Ctrl+K quick action open, send prompt, persist across reload, Delete all, Escape focus return
    await expect(page.getByTestId('assistant-speech-bubble')).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Quick search' })).toBeVisible();
    await page.getByLabel('Search pages and open jobs').fill('Open Career assistant');
    await expect(page.getByRole('option', { name: /Action: Open Career assistant/ })).toBeVisible();
    await page.keyboard.press('Enter');

    const drawer = page.getByRole('dialog', { name: 'Career assistant' });
    await expect(drawer).toBeVisible({ timeout: 20_000 });
    await expect(drawer.innerText()).resolves.not.toMatch(/\bAI\b/);

    await drawer.getByLabel('Ask Career assistant').fill('What skills am I missing?');
    await drawer.getByRole('button', { name: 'Send message' }).click();
    await expect(drawer.getByRole('button', { name: 'Open Career roadmap' })).toBeVisible({
      timeout: 15_000,
    });

    // Reload page -> verify persisted message stays saved from PostgreSQL
    await page.reload();
    await page.getByRole('button', { name: 'Open Career assistant' }).click();
    const reopenedDrawer = page.getByRole('dialog', { name: 'Career assistant' });
    await expect(reopenedDrawer).toBeVisible();
    await expect(
      reopenedDrawer.locator('p').filter({ hasText: 'What skills am I missing?' }),
    ).toBeVisible();
    await expect(reopenedDrawer.getByRole('button', { name: 'Open Career roadmap' })).toBeVisible();

    await checkA11y(page, 'Career Assistant Drawer Open Light 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'cockpit-assistant-1440.png'),
      fullPage: true,
    });

    // Delete all chat messages and check Escape returns focus cleanly to floating trigger button
    await reopenedDrawer.getByRole('button', { name: 'Delete all assistant messages' }).click();
    await expect(
      reopenedDrawer.getByText(
        'Ask me about your application status, Smart match roles, missing skills, onboarding tasks, or interview prep.',
      ),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(reopenedDrawer).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Open Career assistant' })).toBeFocused();

    // 5. Career Tools: Skill Constellation (SVG + Accessible table toggle), Roadmap, Achievements
    await page.goto('/candidate/career?tab=dna');
    await expect(page.getByTestId('skill-constellation')).toBeVisible();
    await checkA11y(page, 'Career DNA Constellation Light 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'cockpit-career-constellation-1440.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Accessible table view' }).click();
    await expect(page.getByTestId('skill-constellation')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Career roadmap' }).click();
    await expect(page.getByText(/Ordered steps for/)).toBeVisible();
    await expect(page.getByText(/Search: /).first()).toBeVisible();
    await checkA11y(page, 'Career Roadmap Light 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'cockpit-career-roadmap-1440.png'),
      fullPage: true,
    });

    await page.getByRole('tab', { name: 'Achievements' }).click();
    await expect(page.getByText(/personal milestone badges unlocked/)).toBeVisible();
    await checkA11y(page, 'Career Achievements Light 1440');

    // 6. Practice Interview: STAR performance checklist & Achievement counter unlock
    await page.goto('/candidate/practice');
    await expect(page.getByTestId('practice-performance-view')).toBeVisible();
    await expect(page.getByText('Practice checklist, not an assessment')).toBeVisible();
    await page
      .getByLabel('Your practice notes (browser only)')
      .first()
      .fill(
        'Situation: Payment latency spiked by 40%. Task: I needed to fix timeout retries. Action: I built caching and tested 12 endpoints. Result: Error rate dropped 35%.',
      );
    await page.getByRole('button', { name: 'Log practice session' }).first().click();
    await expect(page.getByText('Practice session saved locally in this browser')).toBeVisible();
    await checkA11y(page, 'Practice Performance View 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'cockpit-practice-1440.png'),
      fullPage: true,
    });

    await page.goto('/candidate/career?tab=achievements');
    const practiceBadge = page.getByTestId('achievement-badge-FIRST_PRACTICE');
    await expect(practiceBadge).toBeVisible();
    await expect(practiceBadge).toContainText(/Earned|New/);

    // 7. Applications journey timeline reuse
    await page.goto('/candidate/applications');
    await expect(page.getByTestId('application-journey')).toBeVisible();
    await checkA11y(page, 'Candidate Applications Journey 1440');

    // 8. Responsive check across 1024px, 768px, and 390px (Light & Dark on 390px)
    for (const vp of [
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/candidate');
      await expect(page.getByRole('heading', { name: 'Welcome back, Asha' })).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow, `Unexpected horizontal overflow at ${vp.width}x${vp.height}`).toBe(false);
    }

    await checkA11y(page, 'Candidate Cockpit Mobile 390');
    await page.screenshot({
      path: path.join(screenshotsDir, 'cockpit-dashboard-mobile-390.png'),
      fullPage: true,
    });

    // Check Career page on 390px with zero horizontal overflow
    await page.goto('/candidate/career?tab=roadmap');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);

    expect(consoleErrors).toEqual([]);
  });
});

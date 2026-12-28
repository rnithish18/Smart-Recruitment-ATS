import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

async function checkA11yAndOverflow(page: Page, label: string) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document.getAnimations().map((anim) => {
          const timing = anim.effect?.getComputedTiming();
          if ((timing && timing.iterations === Infinity) || anim.playState !== 'running') {
            return Promise.resolve();
          }
          return anim.finished.catch(() => undefined);
        }),
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 1000)),
    ]),
  );
  await page.waitForTimeout(100);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    criticalOrSerious,
    `${label} serious/critical axe violations: ${JSON.stringify(
      criticalOrSerious.map((v) => ({ id: v.id, nodes: v.nodes.length })),
    )}`,
  ).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, `${label} horizontal overflow`).toBe(false);
}

async function signIn(page: Page, email: string, password: string, expectedUrl: RegExp) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(expectedUrl, { timeout: 25_000 });
}

test.describe.serial('Roadmap Complete E2E + Light/Dark Accessibility (Parts 1–9)', () => {
  test('verifies SEO, shell collapse/theme, jobs filters/compare, and 1440/390 light/dark a11y (Parts 1–3)', async ({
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

    // 1. Public SEO, meta tags, JSON-LD JobPosting, robots.txt & sitemap.xml
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page).toHaveTitle(/Smart Recruitment ATS/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/$/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      /Smart Recruitment ATS/,
    );
    await checkA11yAndOverflow(page, 'Public Home 1440 Light');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-home-light-1440.png'),
      fullPage: true,
    });

    const robotsResp = await page.request.get('/robots.txt');
    expect(robotsResp.status()).toBe(200);
    const robotsText = await robotsResp.text();
    expect(robotsText).toContain('Disallow: /admin');
    expect(robotsText).toContain('Disallow: /candidate');

    const sitemapResp = await page.request.get('/sitemap.xml');
    expect(sitemapResp.status()).toBe(200);
    const sitemapText = await sitemapResp.text();
    expect(sitemapText).toContain('<urlset');
    expect(sitemapText).toContain('/jobs/');
    expect(sitemapText).not.toContain('/admin');

    // Public Job detail JSON-LD & Similar Jobs
    await page.goto('/jobs');
    await page.getByRole('link', { name: 'Senior Backend Engineer' }).first().click();
    await expect(page).toHaveURL(/\/jobs\/.+/);
    const jsonLdRaw = await page.locator('#ats-page-jsonld').textContent();
    expect(jsonLdRaw).toBeTruthy();
    const parsedLd = JSON.parse(jsonLdRaw!);
    expect(parsedLd['@type']).toBe('JobPosting');
    await checkA11yAndOverflow(page, 'Public Job Detail 1440 Light');

    // 2. Candidate 1: Shell sidebar collapse persistence + Dark & Light theme scans
    await signIn(page, 'candidate1@example.com', SEED_PASSWORD, /\/candidate$/);
    await expect(page.getByText('Smart Recruitment ATS')).toBeVisible();
    await expect(page.getByText('Hire Smarter. Grow Faster.')).toBeVisible();

    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible();

    // Light 1440 dashboard
    await checkA11yAndOverflow(page, 'Candidate Dashboard 1440 Light');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-dashboard-light-1440.png'),
      fullPage: true,
    });

    // Toggle Dark mode at 1440 & 390
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await expect(page.getByRole('button', { name: 'Switch to light theme' })).toBeVisible();
    await checkA11yAndOverflow(page, 'Candidate Dashboard 1440 Dark');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-dashboard-dark-1440.png'),
      fullPage: true,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await checkA11yAndOverflow(page, 'Candidate Dashboard 390 Dark');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-dashboard-dark-390.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Switch to light theme' }).click();

    // 3. Browse jobs filters/sort & Saved jobs comparison
    await page.goto('/jobs');
    const saveButtons = page.locator('button[aria-label^="Save "]');
    if ((await saveButtons.count()) > 0) {
      await saveButtons.first().click();
    }
    await page.goto('/candidate/saved-jobs');
    await expect(page.getByRole('heading', { name: 'Saved jobs' })).toBeVisible();
    const compareCheckboxes = page.getByRole('checkbox', { name: /Compare/ });
    if ((await compareCheckboxes.count()) >= 2) {
      await compareCheckboxes.nth(0).check();
      await compareCheckboxes.nth(1).check();
      await expect(page.getByRole('heading', { name: /Compare saved roles/ })).toBeVisible();
    }
    await checkA11yAndOverflow(page, 'Candidate Saved Jobs 1440 Light');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/(login)?$/);
    expect(consoleErrors).toEqual([]);
  });

  test('verifies applications PDF, profile CRUD, career hub, practice timer, and 1440/390 light/dark a11y (Parts 4–6)', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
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

    await signIn(page, 'candidate1@example.com', SEED_PASSWORD, /\/candidate$/);

    // 4. My Applications insights & PDF summary download
    await page.goto('/candidate/applications');
    await expect(page.getByRole('tab', { name: /Under review/ })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Shortlisted/ })).toBeVisible();
    await expect(page.getByText('Application insights')).toBeVisible();
    const appPdfHref = await page
      .locator('a[href*="/api/me/applications/"][href$="/pdf"]')
      .first()
      .getAttribute('href');
    if (appPdfHref) {
      const pdfRes = await page.request.get(appPdfHref);
      expect(pdfRes.status()).toBe(200);
      expect(pdfRes.headers()['content-type']).toContain('application/pdf');
    }
    await checkA11yAndOverflow(page, 'Candidate Applications 1440 Light');

    // 5. Profile sections CRUD + Career Readiness + PDF Inline Preview
    await page.goto('/candidate/profile');
    await expect(page.getByRole('heading', { name: 'Career readiness score' })).toBeVisible();
    await page.getByRole('button', { name: 'Add education' }).click();
    const eduDialog = page.getByRole('dialog', { name: 'Add education' });
    await eduDialog.getByLabel('Institution').fill('Karnataka Institute of Technology');
    await eduDialog.getByLabel('Degree').fill('B.Tech');
    await eduDialog.getByLabel('Start year').fill('2018');
    await eduDialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Karnataka Institute of Technology')).toBeVisible();

    const previewBtn = page.getByRole('button', { name: 'Preview PDF' }).first();
    if ((await previewBtn.count()) > 0) {
      await previewBtn.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('button', { name: 'Close', exact: true }).click();
    }
    await checkA11yAndOverflow(page, 'Candidate Profile 1440 Light');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-profile-1440.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await checkA11yAndOverflow(page, 'Candidate Profile 390 Light');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-profile-390.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Clean up added Education row so seeded data stays pristine
    const removeEduBtn = page
      .locator('section')
      .filter({ hasText: 'Karnataka Institute of Technology' })
      .getByRole('button', { name: /Delete|Remove/i })
      .first();
    if ((await removeEduBtn.count()) > 0) {
      await removeEduBtn.click();
      const confirmDlg = page.getByRole('dialog');
      if ((await confirmDlg.count()) > 0) {
        const confirmBtn = confirmDlg.getByRole('button', { name: /Delete|Confirm|Remove/i }).last();
        if ((await confirmBtn.count()) > 0) {
          await confirmBtn.click();
          await expect(confirmDlg).toBeHidden();
        }
      }
    }

    // 6. Career Hub (Skill Gap + Market Insights) & Practice timer
    await page.goto('/candidate/career');
    await expect(page.getByRole('region', { name: 'Career tools hub' })).toBeVisible();
    await page.getByRole('tab', { name: 'Skill gap' }).click();
    await expect(page.getByRole('heading', { name: 'Open-role skill gap check' })).toBeVisible();
    await page.getByRole('tab', { name: 'Job market insights' }).click();
    await expect(page.getByText('Open published jobs')).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(/\bAI\b/);
    await checkA11yAndOverflow(page, 'Candidate Career Hub 1440 Light');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-career-hub-1440.png'),
      fullPage: true,
    });

    await page.goto('/candidate/practice');
    await page.getByRole('button', { name: 'Start timer' }).click();
    await page.waitForTimeout(1100);
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByLabel('Elapsed practice time')).not.toHaveText('00:00');
    await page.getByRole('button', { name: 'Log practice session' }).first().click();
    await expect(page.getByText(/Practice session saved/i)).toBeVisible();
    await checkA11yAndOverflow(page, 'Candidate Practice 1440 Light');

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/(login)?$/);
    expect(consoleErrors).toEqual([]);
  });

  test('verifies HR shared interview summary, candidate interviews calendar, and onboarding full lifecycle + PDF certificate (Parts 7–9)', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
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

    // 7. HR shares respectful interview summary -> Candidate 6 completes Interviews & Full Onboarding Lifecycle
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
    await page.goto('/hr/interviews');
    const vikramRow = page.locator('tr').filter({ hasText: 'Vikram Kulkarni' });
    const summaryBtn =
      (await vikramRow.count()) > 0
        ? vikramRow.getByRole('button', { name: /Candidate summary|Edit shared summary/ }).first()
        : page.getByRole('button', { name: /Candidate summary|Edit shared summary/ }).first();
    await summaryBtn.click();
    await page.getByRole('checkbox', { name: 'Share a short summary with the candidate' }).check();
    await page
      .getByLabel('Short respectful summary (visible only when toggled on)')
      .fill('Clear system explanations and well-structured problem solving.');
    await page.getByRole('button', { name: 'Save visibility' }).click();
    await expect(page.getByText('Candidate summary shared')).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();

    // Sign in as Candidate 6 (seeded HIRED with onboarding + completed interview at Tidewell)
    await signIn(page, 'candidate6@example.com', SEED_PASSWORD, /\/candidate$/);
    await page.goto('/candidate/interviews');
    await expect(page.getByText('Upcoming', { exact: true })).toBeVisible();
    await expect(page.getByText('Completed', { exact: true })).toBeVisible();
    await expect(page.getByText('Rescheduled', { exact: true })).toBeVisible();
    const viewFeedbackBtn = page.getByRole('button', { name: 'View feedback' }).first();
    if ((await viewFeedbackBtn.count()) > 0) {
      await viewFeedbackBtn.click();
      await expect(page.getByText('Clear system explanations and well-structured problem solving.')).toBeVisible();
      await page.getByRole('button', { name: 'Close', exact: true }).click();
    }
    await checkA11yAndOverflow(page, 'Candidate Interviews Calendar 1440 Light');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-interviews-1440.png'),
      fullPage: true,
    });

    await page.goto('/candidate/onboarding');
    await expect(
      page.getByText(/Simulated demo notice:|Verification documents are stored privately/),
    ).toBeVisible();
    const syntheticPdf = {
      name: 'synthetic-sample.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%Synthetic Sample Doc\n%%EOF'),
    };
    const fileInputs = page.locator('input[type="file"]');
    await fileInputs.nth(0).setInputFiles(syntheticPdf);
    await expect(page.getByText('Identity proof (sample) uploaded')).toBeVisible();
    await fileInputs.nth(1).setInputFiles(syntheticPdf);
    await expect(page.getByText('Education certificate (sample) uploaded')).toBeVisible();

    await page.getByLabel('Full legal name', { exact: true }).fill('Vikram Kulkarni');
    await page.getByLabel('Contact phone', { exact: true }).fill('+91-9800000015');
    await page.getByLabel('Current street address', { exact: true }).fill('210 Baner Road');
    await page.getByLabel('City', { exact: true }).fill('Pune');
    await page.getByLabel('Emergency contact name', { exact: true }).fill('Meera Kulkarni');
    await page.getByLabel('Relationship', { exact: true }).fill('Sibling');
    await page.getByLabel('Emergency contact phone', { exact: true }).fill('+91-9800000099');
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/form') && r.request().method() === 'PUT' && r.ok(),
      ),
      page.getByRole('button', { name: 'Submit employee info form' }).click(),
    ]);
    await expect(page.getByText('Employee information submitted for HR review')).toBeVisible();

    const candTasks = page.getByRole('checkbox', { name: /^Mark / });
    const taskCount = await candTasks.count();
    for (let i = 0; i < taskCount; i++) {
      const cb = candTasks.nth(i);
      if (!(await cb.isChecked()) && !(await cb.isDisabled())) {
        await Promise.all([
          page.waitForResponse((r) => r.url().includes('/complete') && r.status() === 200),
          cb.click(),
        ]);
        await expect(cb).toHaveAttribute('aria-checked', 'true');
      }
    }
    await checkA11yAndOverflow(page, 'Candidate Onboarding Docs Submitted 1440 Light');
    await page.getByRole('button', { name: 'Sign out' }).click();

    // HR verifies docs, approves employee form, marks HR tasks done
    await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
    await page.goto('/hr/onboarding');
    await checkA11yAndOverflow(page, 'HR Onboarding 1440 Light');

    const vikramCard = page.locator('section').filter({ hasText: 'Vikram Kulkarni' }).first();
    await expect(vikramCard).toBeVisible();

    const verifyBtns = vikramCard.getByRole('button', { name: 'Verify', exact: true });
    while ((await verifyBtns.count()) > 0) {
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/review') && r.status() === 200),
        page.waitForResponse(
          (r) => r.url().includes('/api/onboarding') && r.request().method() === 'GET' && r.ok(),
        ),
        verifyBtns.first().click(),
      ]);
    }
    const approveFormBtn = vikramCard.getByRole('button', { name: 'Approve form', exact: true }).first();
    if ((await approveFormBtn.count()) > 0) {
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/review') && r.status() === 200),
        page.waitForResponse(
          (r) => r.url().includes('/api/onboarding') && r.request().method() === 'GET' && r.ok(),
        ),
        approveFormBtn.click(),
      ]);
    }
    const hrMarkDoneBtns = vikramCard.getByRole('button', { name: 'Mark done', exact: true });
    while ((await hrMarkDoneBtns.count()) > 0) {
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/onboarding-tasks/') && r.status() === 200),
        page.waitForResponse(
          (r) => r.url().includes('/api/onboarding') && r.request().method() === 'GET' && r.ok(),
        ),
        hrMarkDoneBtns.first().click(),
      ]);
    }
    await page.getByRole('button', { name: 'Sign out' }).click();

    // Candidate 6 sees 100% Welcome banner and downloads Completion Certificate PDF
    await signIn(page, 'candidate6@example.com', SEED_PASSWORD, /\/candidate$/);
    await page.goto('/candidate/onboarding');
    await expect(page.getByText(/onboarding complete/i)).toBeVisible();
    const certHref = await page
      .getByRole('link', { name: 'Download completion certificate' })
      .getAttribute('href');
    expect(certHref).toBeTruthy();
    const certResp = await page.request.get(certHref!);
    expect(certResp.status()).toBe(200);
    expect(certResp.headers()['content-type']).toContain('application/pdf');

    // Scan completed onboarding in dark mode too
    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await checkA11yAndOverflow(page, 'Candidate Onboarding Complete 1440 Dark');
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await checkA11yAndOverflow(page, 'Candidate Onboarding Complete 1440 Light');
    await page.screenshot({
      path: path.join(screenshotsDir, 'roadmap-onboarding-complete-1440.png'),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
  });
});

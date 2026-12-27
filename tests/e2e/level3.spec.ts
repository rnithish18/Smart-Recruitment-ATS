import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const screenshotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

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

test.describe('Level 3 Harder Features E2E (#18–#24)', () => {
  test('Career DNA, Career Path, Cover Letter builder, Resume Builder PDF, Application Messaging/Report, Analytics PDF/XLSX exports, and Admin Approval/Verification at 1440px and 390px', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const suffix = Date.now();
    const candEmail = `e2e-l3-cand-${suffix}@example.com`;
    const candName = `L3 Candidate ${suffix}`;
    const candPassword = 'E2eLevel3!2026';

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

    // 1. Register fresh candidate & complete profile with skills + resume
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/register');
    await page.getByLabel('Full name').fill(candName);
    await page.getByLabel('Email address').fill(candEmail);
    await page.getByLabel('Password').fill(candPassword);
    await page.locator('#privacy-consent').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto('/candidate/profile');
    await page.locator('#profile-city').fill('Bengaluru');
    await page.locator('#profile-headline').fill('Full-Stack Engineer');
    await page.locator('#profile-years').fill('3');
    await page.locator('#profile-skills').fill('React, TypeScript, Node.js, PostgreSQL, Playwright');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n', 'utf8');
    await page.locator('#profile-resumes input[type="file"]').setInputFiles({
      name: `l3-resume-${suffix}.pdf`,
      mimeType: 'application/pdf',
      buffer: pdfBytes,
    });
    await expect(page.getByText(`l3-resume-${suffix}.pdf`).first()).toBeVisible();

    // 2. Career tools (#18–#21): Career DNA + Career Path + Cover Letters + Resume Builder PDF
    await page.goto('/candidate/career');
    await expect(page.getByRole('heading', { name: 'Career tools' })).toBeVisible();
    await expect(page.getByText('Best-fit static role benchmarks')).toBeVisible();
    await checkSeriousA11y(page, 'Career DNA 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'level3-career-dna-1440.png'),
      fullPage: true,
    });

    await page.getByRole('tab', { name: 'Smart career path' }).click();
    await expect(page.getByText(/Next step:/).first()).toBeVisible();
    await checkSeriousA11y(page, 'Career Path 1440');

    await page.getByRole('tab', { name: 'Cover letter builder' }).click();
    await page.getByRole('button', { name: 'Generate template draft' }).click();
    await expect(page.getByLabel('Cover letter title')).not.toHaveValue('');
    await page.getByRole('button', { name: 'Save cover letter' }).click();
    await expect(page.getByText('Saved cover letters (1)')).toBeVisible();
    await checkSeriousA11y(page, 'Cover Letter Builder 1440');

    await page.getByRole('tab', { name: 'Resume builder' }).click();
    const resumePdfPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF resume' }).click();
    const resumePdfDownload = await resumePdfPromise;
    expect(resumePdfDownload.suggestedFilename()).toContain('.pdf');

    // Mobile 390px layout check on Career tools
    await page.setViewportSize({ width: 390, height: 844 });
    const careerOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(careerOverflow).toBe(false);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 3. Apply using saved cover letter + send message on Application Detail (#18, #24)
    await page.goto('/jobs/frontend-engineer-react-tidewell');
    await page.getByRole('link', { name: 'Apply for role' }).click();
    await expect(page).toHaveURL(/\/candidate\/apply\//);
    await expect(page.getByLabel('Insert saved cover letter (optional)')).toBeVisible();
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page).toHaveURL(/\/candidate\/applications\//);
    const appDetailUrl = page.url();
    const appId = appDetailUrl.split('/').pop()!;

    await page.getByLabel('Write a message').fill('Excited to connect with the Tidewell engineering team.');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(
      page.locator('p', { hasText: 'Excited to connect with the Tidewell engineering team.' }).first(),
    ).toBeVisible();
    await checkSeriousA11y(page, 'Candidate Application Messaging 1440');

    // 4. HR (#22 Reports, #24 Reply & Message tab)
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    await page.goto('/hr/analytics');
    const pdfReportHref = await page.getByRole('link', { name: 'Export PDF' }).getAttribute('href');
    const xlsxReportHref = await page.getByRole('link', { name: 'Export Excel (.xlsx)' }).getAttribute('href');
    const [pdfResp, xlsxResp] = await Promise.all([
      page.request.get(pdfReportHref!),
      page.request.get(xlsxReportHref!),
    ]);
    expect(pdfResp.status()).toBe(200);
    expect(pdfResp.headers()['content-type']).toContain('application/pdf');
    expect(xlsxResp.status()).toBe(200);
    expect(xlsxResp.headers()['content-type']).toContain('spreadsheetml.sheet');

    await page.goto(`/hr/applications/${appId}`);
    await page.getByRole('tab', { name: 'Messages' }).click();
    await expect(page.getByText('Excited to connect with the Tidewell engineering team.')).toBeVisible();
    await page.getByLabel('Write a message').fill('Thanks! We will review your profile shortly.');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(
      page.locator('p', { hasText: 'Thanks! We will review your profile shortly.' }).first(),
    ).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotsDir, 'level3-messages-1440.png'),
      fullPage: true,
    });

    // HR creates a job draft and submits it for Admin approval (#23)
    await page.goto('/hr/jobs/new');
    await page.getByLabel('Job title').fill(`Moderated Engineer ${suffix}`);
    await page.getByLabel('Department').fill('Engineering');
    await page.getByLabel('Location').fill('Bengaluru');
    await page.getByLabel('Role description').fill('Role built to verify Admin approval workflow in E2E.');
    await page.getByLabel('Requirements').fill('TypeScript and automated tests.');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('button', { name: 'Submit for admin review' })).toBeVisible();
    await page.getByRole('button', { name: 'Submit for admin review' }).click();
    await expect(page.getByText('Pending admin review')).toBeVisible();

    // 5. Admin (#23 Company Verification + Job Approval Queue) + Candidate reports message (#24)
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email address').fill('admin@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto('/admin/company');
    await expect(page.getByRole('heading', { name: 'Company verification' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Job approval workflow' })).toBeVisible();
    await checkSeriousA11y(page, 'Admin Company & Approvals 1440');
    await page.screenshot({
      path: path.join(screenshotsDir, 'level3-admin-approvals-1440.png'),
      fullPage: true,
    });

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menu').getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email address').fill(candEmail);
    await page.getByLabel('Password').fill(candPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    await page.goto(appDetailUrl);
    await expect(page.getByText('Thanks! We will review your profile shortly.')).toBeVisible();
    await page.getByRole('button', { name: 'Report' }).click();
    const reportDialog = page.getByRole('dialog', { name: 'Report message' });
    await expect(reportDialog).toBeVisible();
    await reportDialog.getByLabel('Reason for reporting').fill('Testing report audit flow');
    await reportDialog.getByRole('button', { name: 'Submit report' }).click();
    await expect(page.getByText('Reported', { exact: true })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { PrismaClient } from '@prisma/client';
import { expect, test, type Page } from '@playwright/test';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && !process.env.TEST_DATABASE_URL) {
  dotenv.config({ path: envPath });
}

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

function getTestPrisma(): PrismaClient {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is required for Playwright scorecard tests');
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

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

test.describe('Interview Scorecards & Job Rubrics Workflow (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('HR defines a job rubric, two interviewers score with keyboard-accessible radio groups, side-by-side matrix renders without totals/averages, candidates are blocked, and stage change locks scorecards read-only', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const prisma = getTestPrisma();
    const runTag = String(Date.now()).slice(-6);
    const candEmail = `sc-e2e-${runTag}@example.com`;
    const candName = `Rubric Candidate ${runTag}`;
    const jobTitle = `Rubric Engineer ${runTag}`;
    const interviewTitle = `Scorecard Panel ${runTag}`;
    const noteHr1 = `Clear architecture tradeoffs and error boundaries ${runTag}.`;
    const noteHr2 = `Solid indexing analysis and thoughtful edge cases ${runTag}.`;
    const consoleErrors: string[] = [];

    let syntheticCandId = '';
    let syntheticJobId = '';
    let syntheticAppId = '';
    let syntheticCompanyId = '';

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

    try {
      // Create isolated synthetic job + candidate + INTERVIEW-stage app inside ats_test
      // so seeded candidates/jobs remain untouched for other E2E specs.
      const tidewell = await prisma.company.findUniqueOrThrow({
        where: { slug: 'tidewell-labs' },
        select: { id: true },
      });
      syntheticCompanyId = tidewell.id;

      const hr1User = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
        select: { id: true, passwordHash: true },
      });

      const cand = await prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hr1User.passwordHash,
          fullName: candName,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      });
      syntheticCandId = cand.id;

      const resume = await prisma.resume.create({
        data: {
          candidateId: cand.id,
          storageKey: `sc-e2e-${runTag}.pdf`,
          originalName: `sc-e2e-${runTag}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          sha256: runTag.padEnd(64, 'a').slice(0, 64),
        },
      });

      const job = await prisma.job.create({
        data: {
          companyId: tidewell.id,
          createdBy: hr1User.id,
          slug: `sc-rubric-role-${runTag}`,
          title: jobTitle,
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Design resilient APIs and database schemas for hiring workflows.',
          requirements: 'TypeScript, PostgreSQL, and clean testing discipline.',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
        },
      });
      syntheticJobId = job.id;

      const app = await prisma.application.create({
        data: {
          jobId: job.id,
          candidateId: cand.id,
          resumeId: resume.id,
          status: 'INTERVIEW',
          version: 1,
          history: {
            create: [{ toStatus: 'INTERVIEW', actor: { connect: { id: hr1User.id } } }],
          },
        },
      });
      syntheticAppId = app.id;

      // 1. HR inspects application scorecards empty state (EN & HI + axe), then opens Configure job rubric
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto(`/hr/applications/${syntheticAppId}?tab=interviews`);

      const scorecardsPanel = page.getByTestId('application-scorecards-panel');
      await expect(scorecardsPanel).toBeVisible({ timeout: 25_000 });
      await expect(scorecardsPanel).toContainText('No interview rubric configured for this role yet.');

      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
        page.getByRole('button', { name: 'हिन्दी', exact: true }).click(),
      ]);
      await expect(scorecardsPanel).toContainText('इस भूमिका के लिए अभी कोई साक्षात्कार मानदंड तय नहीं किया गया है।');
      expect(await page.locator('body').innerText()).not.toContain('scorecards.');
      await checkA11yAndOverflow(page, 'Application Scorecards Empty HI 1440 Light');

      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
        page.getByRole('button', { name: 'EN', exact: true }).click(),
      ]);
      await scorecardsPanel.getByRole('link', { name: 'Configure job rubric' }).click();
      await expect(page).toHaveURL(new RegExp(`/hr/jobs/${syntheticJobId}`));

      // 2. Define 2 criteria in JobRubricEditor (testing Add/Remove & 2/6 badge & dark/mobile axe)
      const rubricSection = page.getByTestId('job-rubric-editor');
      await expect(rubricSection).toBeVisible({ timeout: 25_000 });
      await expect(rubricSection).toContainText('No rubric criteria defined for this job yet.');

      await rubricSection.getByRole('button', { name: 'Add criterion' }).click();
      await rubricSection.getByRole('button', { name: 'Add criterion' }).click();
      await rubricSection.getByRole('button', { name: 'Add criterion' }).click();
      await rubricSection.getByRole('button', { name: 'Remove criterion 3' }).click();
      await expect(rubricSection.getByTestId('rubric-criterion-row')).toHaveCount(2);

      await rubricSection.getByLabel('Criterion name 1').fill('System design');
      await rubricSection
        .getByLabel('One-line description 1')
        .fill('Structures APIs cleanly and handles failure modes.');
      await rubricSection.getByLabel('Criterion name 2').fill('Debugging & tests');
      await rubricSection
        .getByLabel('One-line description 2')
        .fill('Isolates root causes and writes targeted checks.');

      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes(`/api/jobs/${syntheticJobId}/rubric`) &&
            r.request().method() === 'PUT' &&
            r.status() === 200,
        ),
        rubricSection.getByRole('button', { name: 'Save rubric' }).click(),
      ]);
      await expect(rubricSection.getByText('Interview rubric saved.')).toBeVisible();

      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await checkA11yAndOverflow(page, 'Job Rubric Saved 1440 Dark');
      await page.setViewportSize({ width: 390, height: 844 });
      await checkA11yAndOverflow(page, 'Job Rubric Saved 390 Dark');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('button', { name: 'Switch to light theme' }).click();

      // 3. Schedule panel interview with BOTH hr1 (Raghav Menon) & hr2 (Simran Kaur)
      await page.goto('/hr/interviews');
      await page.getByRole('button', { name: 'Schedule interview' }).first().click();
      const scheduleDialog = page.getByRole('dialog', { name: 'Schedule interview' });
      await scheduleDialog.getByLabel('Application').click();
      await page.getByRole('option', { name: new RegExp(candName) }).first().click();
      await scheduleDialog.getByLabel('Title').fill(interviewTitle);
      const hr2Checkbox = scheduleDialog.getByRole('checkbox', { name: /Simran Kaur/ });
      if (!(await hr2Checkbox.isChecked())) {
        await hr2Checkbox.check();
      }

      const [createIvResp] = await Promise.all([
        page.waitForResponse(
          (r) => r.url().endsWith('/api/interviews') && r.request().method() === 'POST',
        ),
        scheduleDialog.getByRole('button', { name: 'Schedule interview' }).click(),
      ]);
      expect(createIvResp.status()).toBe(201);
      const createdIvJson = (await createIvResp.json()) as { interview: { id: string } };
      const createdIvId = createdIvJson.interview.id;

      // Simulate elapsed interview time cleanly inside ats_test so Complete can be triggered in UI
      await prisma.interview.update({
        where: { id: createdIvId },
        data: {
          startsAt: new Date(Date.now() - 2 * 3600_000),
          endsAt: new Date(Date.now() - 3600_000),
        },
      });
      await page.reload();

      const hr1Row = page.locator('tr').filter({ hasText: interviewTitle });
      await expect(hr1Row).toBeVisible({ timeout: 25_000 });
      await Promise.all([
        page.waitForResponse((r) => r.url().includes(`/api/interviews/${createdIvId}/complete`) && r.ok()),
        hr1Row.getByRole('button', { name: 'Complete' }).click(),
      ]);

      // 4. Interviewer 1 scores using keyboard-accessible radio groups
      await hr1Row.getByRole('button', { name: 'Record scorecard' }).click();
      const scDialog1 = page.getByRole('dialog');
      await expect(scDialog1).toBeVisible();

      // Missing ratings validation check
      await scDialog1.getByRole('button', { name: 'Save scorecard' }).click();
      await expect(
        scDialog1.getByText('Select a rating (1 to 5) for every criterion.'),
      ).toBeVisible();

      // Keyboard ArrowRight navigation across criterion 1 radiogroup (1 -> 4)
      const crit1Group = scDialog1.getByRole('radiogroup', { name: 'System design' });
      const crit1Opt1 = crit1Group.getByRole('radio', { name: /1 - Limited evidence/ });
      await crit1Opt1.focus();
      await crit1Opt1.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await expect(crit1Group.getByRole('radio', { name: /4 - Strong/ })).toBeChecked();

      const crit2Group = scDialog1.getByRole('radiogroup', { name: 'Debugging & tests' });
      await crit2Group.getByText('5 - Exceptional').click();
      await scDialog1.getByLabel('Short observation note').fill(noteHr1);

      await checkA11yAndOverflow(page, 'Scorecard Dialog 1440 Light');
      await Promise.all([
        page.waitForResponse(
          (r) => r.url().includes(`/api/interviews/${createdIvId}/scorecard`) && r.ok(),
        ),
        scDialog1.getByRole('button', { name: 'Save scorecard' }).click(),
      ]);
      await expect(page.getByText('Interview scorecard saved.')).toBeVisible();

      await page.getByRole('button', { name: 'Sign out' }).first().click();

      // 5. Interviewer 2 (hr2@tidewell.example.com) scores & checks side-by-side matrix + ownership
      await signIn(page, 'hr2@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto('/hr/interviews');
      const hr2Row = page.locator('tr').filter({ hasText: interviewTitle });
      await expect(hr2Row).toBeVisible({ timeout: 25_000 });
      await hr2Row.getByRole('button', { name: 'Record scorecard' }).click();

      const scDialog2 = page.getByRole('dialog');
      await scDialog2
        .getByRole('radiogroup', { name: 'System design' })
        .getByText('3 - Meets bar')
        .click();
      await scDialog2
        .getByRole('radiogroup', { name: 'Debugging & tests' })
        .getByText('4 - Strong')
        .click();
      await scDialog2.getByLabel('Short observation note').fill(noteHr2);
      await Promise.all([
        page.waitForResponse(
          (r) => r.url().includes(`/api/interviews/${createdIvId}/scorecard`) && r.ok(),
        ),
        scDialog2.getByRole('button', { name: 'Save scorecard' }).click(),
      ]);
      await expect(page.getByText('Interview scorecard saved.')).toBeVisible();

      // Side-by-side matrix on HrApplicationDetailPage
      await page.goto(`/hr/applications/${syntheticAppId}?tab=interviews`);
      const panelHr2 = page.getByTestId('application-scorecards-panel');
      await expect(panelHr2).toBeVisible({ timeout: 25_000 });

      const table1440 = panelHr2.getByTestId('scorecards-comparison-table');
      await expect(table1440).toBeVisible();
      await expect(table1440).toContainText('Raghav Menon');
      await expect(table1440).toContainText('Simran Kaur');
      await expect(table1440).toContainText('4 / 5');
      await expect(table1440).toContainText('5 / 5');
      await expect(table1440).toContainText('3 / 5');
      await expect(table1440).toContainText(noteHr1);
      await expect(table1440).toContainText(noteHr2);

      // Ensure zero total, average, rank, pass/fail, or recommendation copy in scorecards panel
      const panelText = await panelHr2.innerText();
      expect(panelText.toLowerCase()).not.toMatch(/\b(total|average|ranking|pass\/fail|recommendation)\b/);

      // Cannot edit another interviewer's scorecard (View scorecard -> disabled inputs, no Save button)
      await table1440.getByRole('button', { name: 'View scorecard' }).first().click();
      const viewOtherDialog = page.getByRole('dialog');
      await expect(viewOtherDialog.getByRole('button', { name: 'Save scorecard' })).toHaveCount(0);
      await expect(viewOtherDialog.getByLabel('Short observation note')).toBeDisabled();
      await viewOtherDialog.getByRole('button', { name: 'Close' }).first().click();

      // CSV export download contains both scorecards cleanly without aggregate columns
      const csvHref = await panelHr2.getByRole('link', { name: 'Export CSV' }).getAttribute('href');
      expect(csvHref).toBeTruthy();
      const csvResp = await page.request.get(csvHref!);
      expect(csvResp.status()).toBe(200);
      const csvText = await csvResp.text();
      expect(csvText).toContain(noteHr1);
      expect(csvText).toContain(noteHr2);
      expect(csvText.split(/\r?\n/)[0]!.toLowerCase()).not.toMatch(
        /total|average|avg|rank|pass|fail|recommend/,
      );

      // Light + Dark + 390px + 1440px + HI checks on side-by-side application view
      await checkA11yAndOverflow(page, 'Application Scorecards Side-by-Side 1440 Light');
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await checkA11yAndOverflow(page, 'Application Scorecards Side-by-Side 1440 Dark');

      await page.setViewportSize({ width: 390, height: 844 });
      await expect(panelHr2.getByTestId('scorecards-mobile-list')).toBeVisible();
      await checkA11yAndOverflow(page, 'Application Scorecards Side-by-Side 390 Dark');

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
        page.getByRole('button', { name: 'हिन्दी', exact: true }).click(),
      ]);
      await expect(panelHr2).toContainText('साक्षात्कार स्कोरकार्ड');
      expect(await page.locator('body').innerText()).not.toContain('scorecards.');
      await page.setViewportSize({ width: 390, height: 844 });
      await checkA11yAndOverflow(page, 'Application Scorecards Side-by-Side 390 HI Light');

      await page.setViewportSize({ width: 1440, height: 900 });
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/me/language') && r.ok()),
        page.getByRole('button', { name: 'EN', exact: true }).click(),
      ]);
      await page.getByRole('button', { name: 'Sign out' }).first().click();

      // 6. Candidate cannot see scorecards or access scorecard API/UI routes
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      const candScApi = await page.request.get(`/api/applications/${syntheticAppId}/scorecards`);
      expect(candScApi.status()).toBe(403);
      await page.goto(`/hr/applications/${syntheticAppId}`);
      await expect(page).toHaveURL(/\/403$/);
      await page.goto('/candidate/interviews');
      const candBody = await page.locator('body').innerText();
      expect(candBody).not.toContain(noteHr1);
      expect(candBody).not.toContain(noteHr2);
      expect(candBody).not.toContain('System design');
      await page.getByRole('button', { name: 'Sign out' }).first().click();

      // 7. Leaving INTERVIEW stage makes scorecards read-only and keeps them in history
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto(`/hr/applications/${syntheticAppId}`);
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/transitions') && r.status() === 200),
        page.getByRole('button', { name: 'Select candidate' }).click(),
      ]);

      await page.getByRole('tab', { name: /Interviews/ }).click();
      const postStagePanel = page.getByTestId('application-scorecards-panel');
      await expect(postStagePanel).toContainText('Read-only history');
      await expect(postStagePanel.getByRole('button', { name: /Record scorecard|Edit my scorecard/ })).toHaveCount(0);
      await expect(postStagePanel).toContainText(noteHr1);
      await expect(postStagePanel).toContainText(noteHr2);

      expect(consoleErrors).toEqual([]);
    } finally {
      if (syntheticCompanyId) {
        await prisma.activityLog.deleteMany({
          where: {
            companyId: syntheticCompanyId,
            entityId: { in: [syntheticJobId, syntheticAppId].filter(Boolean) },
          },
        });
      }
      if (syntheticAppId) {
        await prisma.interview.deleteMany({ where: { applicationId: syntheticAppId } });
        await prisma.application.deleteMany({ where: { id: syntheticAppId } });
      }
      if (syntheticJobId) {
        await prisma.job.deleteMany({ where: { id: syntheticJobId } });
      }
      if (syntheticCandId) {
        await prisma.resume.deleteMany({ where: { candidateId: syntheticCandId } });
        await prisma.user.deleteMany({ where: { id: syntheticCandId } });
      }
      await prisma.$disconnect();
    }
  });
});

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
    throw new Error('TEST_DATABASE_URL is required for Playwright message templates tests');
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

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

test.describe('HR Message Templates Workflow (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('HR creates a reusable template, previews escaped values with warnings, inserts into chat and stage-change notes without auto-sending, deletes template safely, and candidates are blocked', async ({
    page,
  }) => {
    test.setTimeout(240_000);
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

    const prisma = getTestPrisma();
    const runTag = `${Date.now()}`;
    const customTplName = `Prep follow-up ${runTag}`;
    const candEmail = `mt-e2e-cand-${runTag}@example.com`;
    const jobTitle = `Template Platform Engineer ${runTag.slice(-6)}`;
    let syntheticCandId = '';
    let syntheticJobId = '';
    let syntheticAppId = '';
    let customTplId: string | null = null;

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const hr1User = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });

      const cand = await prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hr1User.passwordHash,
          fullName: 'Kavita <img src=x onerror="alert(1)"> Nair',
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
        },
      });
      syntheticCandId = cand.id;

      const resume = await prisma.resume.create({
        data: {
          candidateId: cand.id,
          storageKey: `mt-e2e-${runTag}.pdf`,
          originalName: `mt-e2e-${runTag}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          sha256: runTag.padEnd(64, 'b').slice(0, 64),
        },
      });

      const job = await prisma.job.create({
        data: {
          companyId: tidewell.id,
          createdBy: hr1User.id,
          slug: `mt-e2e-role-${runTag}`,
          title: jobTitle,
          department: 'Platform',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Build reliable messaging workflows with structured validation.',
          requirements: 'TypeScript, PostgreSQL, React, and accessibility discipline.',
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
          status: 'APPLIED',
          version: 1,
          history: {
            create: [{ toStatus: 'APPLIED', actor: { connect: { id: hr1User.id } } }],
          },
        },
      });
      syntheticAppId = app.id;

      // 1. HR opens /hr/message-templates via sidebar navigation
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.getByRole('link', { name: 'Message templates' }).click();
      await expect(page).toHaveURL(/\/hr\/message-templates$/);

      // Starter templates loaded cleanly
      await expect(page.getByRole('heading', { name: 'Interview invitation' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Request for documents' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Polite rejection' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Offer follow-up' })).toBeVisible();

      const libraryText = await page.locator('main').innerText();
      expect(libraryText).not.toMatch(/\bAI\b/);

      // Check Dark + Light + EN + HI + 1440 & 390 axe cleanliness
      await checkA11yAndOverflow(page, 'Message Templates 1440 Light');
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await checkA11yAndOverflow(page, 'Message Templates 1440 Dark');

      await page.setViewportSize({ width: 390, height: 844 });
      await checkA11yAndOverflow(page, 'Message Templates 390 Dark');
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
      await expect(page.getByRole('heading', { name: 'संदेश टेम्पलेट' })).toBeVisible();
      await checkA11yAndOverflow(page, 'Message Templates 390 Dark HI');

      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await page.setViewportSize({ width: 1440, height: 900 });

      // 2. Create custom template with empty-submit validation + unknown token warning + token chip
      await page.getByRole('button', { name: 'Create template' }).click();
      const createDlg = page.getByRole('dialog', { name: 'Create message template' });
      await expect(createDlg).toBeVisible();
      await createDlg.getByRole('button', { name: 'Save template' }).click();
      await expect(
        createDlg.getByText('Enter a template name (at least 2 characters)'),
      ).toBeVisible();

      await createDlg.getByLabel('Template name').fill(customTplName);
      await createDlg
        .getByLabel('Subject line')
        .fill('Prep update for {job_title} at {company_name}');
      await createDlg
        .getByLabel('Message body')
        .fill('Hello {candidate_name}, interview slot: {interview_time}. Note {extra_tag}.');
      await expect(createDlg.getByText(/Unknown placeholders will be omitted/i)).toBeVisible();

      const [createResp] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().endsWith('/api/message-templates') &&
            r.request().method() === 'POST' &&
            r.status() === 201,
        ),
        createDlg.getByRole('button', { name: 'Save template' }).click(),
      ]);
      const createdJson = (await createResp.json()) as { template: { id: string } };
      customTplId = createdJson.template.id;

      await expect(page.getByRole('heading', { name: customTplName })).toBeVisible();

      // 3. Insert custom template into application chat (previewed, escaped, warned, NOT auto-sent)
      await page.goto(`/hr/applications/${syntheticAppId}?tab=messages`);
      const chatInsertBtn = page
        .getByRole('tabpanel', { name: 'Messages' })
        .getByRole('button', { name: 'Insert template' });
      await expect(chatInsertBtn).toBeVisible();
      await chatInsertBtn.click();

      const pickerDialog = page.getByRole('dialog', { name: 'Insert message template' });
      await expect(pickerDialog).toBeVisible();

      // Verify keyboard-accessible radio selection works
      const radioItem = pickerDialog.getByRole('radio', { name: new RegExp(customTplName) });
      await radioItem.focus();
      await page.keyboard.press('Enter');
      await expect(radioItem).toHaveAttribute('aria-checked', 'true');

      const previewPanel = pickerDialog.getByTestId('template-preview-panel');
      await expect(previewPanel).toContainText(`Prep update for ${jobTitle} at Tidewell Labs`);
      await expect(previewPanel).toContainText(
        'Kavita &lt;img src=x onerror=&quot;alert(1)&quot;&gt; Nair',
      );
      await expect(pickerDialog.getByTestId('template-preview-warnings')).toContainText(
        'extra_tag',
      );
      await expect(pickerDialog.getByTestId('template-preview-warnings')).toContainText(
        'interview_time',
      );
      const previewBodyText = await pickerDialog.getByTestId('template-preview-body').innerText();
      expect(previewBodyText).not.toContain('{');
      expect(previewBodyText).not.toContain('}');

      // Check accessibility of open template picker at 1440px and 390px
      await checkA11yAndOverflow(page, 'Template Picker 1440 Light');
      await page.setViewportSize({ width: 390, height: 844 });
      await checkA11yAndOverflow(page, 'Template Picker 390 Light');
      await page.setViewportSize({ width: 1440, height: 900 });

      // Listen for POST /messages to confirm clicking Insert into draft does NOT auto-send
      let chatPostRequests = 0;
      const onChatReq = (req: import('@playwright/test').Request) => {
        if (
          req.url().includes(`/api/applications/${syntheticAppId}/messages`) &&
          req.method() === 'POST'
        ) {
          chatPostRequests += 1;
        }
      };
      page.on('request', onChatReq);

      await pickerDialog.getByRole('button', { name: 'Insert into draft' }).click();
      await expect(pickerDialog).toBeHidden();
      await page.waitForTimeout(300);
      expect(chatPostRequests).toBe(0);
      page.off('request', onChatReq);

      const chatInput = page.getByLabel('Write a message');
      const insertedDraft = await chatInput.inputValue();
      expect(insertedDraft).toContain(`Prep update for ${jobTitle} at Tidewell Labs`);
      expect(insertedDraft).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
      expect(insertedDraft).not.toContain('{');
      expect(insertedDraft).not.toContain('}');

      // Edit text manually before confirming Send
      const finalMessage = `${insertedDraft}\n\nReviewed before sending.`;
      await chatInput.fill(finalMessage);
      await page.getByRole('button', { name: 'Send message' }).click();
      await expect(page.getByText('Reviewed before sending.').first()).toBeVisible();
      // Escaped candidate markup must never inject a real <img> DOM node
      await expect(page.locator('img[src="x"]')).toHaveCount(0);

      // 4. Insert template into stage-change note and confirm Move to screening
      await page.locator('aside').getByRole('button', { name: 'Insert template' }).click();
      const stagePicker = page.getByRole('dialog', { name: 'Insert message template' });
      await stagePicker.getByRole('radio', { name: /Request for documents/ }).click();
      await expect(stagePicker.getByTestId('template-preview-panel')).toContainText(jobTitle);
      await stagePicker.getByRole('button', { name: 'Insert into draft' }).click();

      const stageNoteInput = page.getByLabel(/Stage-change note/i);
      const stageDraft = await stageNoteInput.inputValue();
      expect(stageDraft).toContain(jobTitle);
      expect(stageDraft).not.toContain('{');
      await stageNoteInput.fill(`${stageDraft} Verified note.`.slice(0, 900));

      await page.getByRole('button', { name: 'Move to screening' }).click();
      await expect(page.getByText('Screening', { exact: true }).first()).toBeVisible();

      // 5. Delete custom template -> previously sent chat message & stage history note remain intact
      await page.goto('/hr/message-templates');
      await page.getByRole('button', { name: `Delete ${customTplName}` }).click();
      const delDlg = page.getByRole('dialog', {
        name: new RegExp(`Delete message template: "${customTplName}"`),
      });
      await expect(delDlg).toBeVisible();
      await delDlg.getByRole('button', { name: 'Delete template' }).click();
      await expect(page.getByRole('heading', { name: customTplName })).toHaveCount(0);
      customTplId = null;

      await page.goto(`/hr/applications/${syntheticAppId}?tab=messages`);
      await expect(page.getByText('Reviewed before sending.').first()).toBeVisible();
      await page.getByRole('tab', { name: 'Activity' }).click();
      await expect(page.getByText(/Verified note\./).first()).toBeVisible();

      // 6. Candidate cannot access /hr/message-templates or see Insert template in chat
      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(/\/login$/);
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await page.goto('/hr/message-templates');
      await expect(page).toHaveURL(/\/403$/);
      await page.goto(`/candidate/applications/${syntheticAppId}`);
      await expect(page.getByRole('button', { name: 'Insert template' })).toHaveCount(0);

      expect(consoleErrors).toEqual([]);
    } finally {
      if (customTplId) {
        await prisma.messageTemplate.deleteMany({ where: { id: customTplId } }).catch(() => {});
      }
      if (syntheticAppId) {
        await prisma.application.deleteMany({ where: { id: syntheticAppId } }).catch(() => {});
      }
      if (syntheticJobId) {
        await prisma.job.deleteMany({ where: { id: syntheticJobId } }).catch(() => {});
      }
      if (syntheticCandId) {
        await prisma.resume.deleteMany({ where: { candidateId: syntheticCandId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: syntheticCandId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

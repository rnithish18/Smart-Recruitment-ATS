import { expect, test } from '@playwright/test';
import {
  checkA11yAndOverflow,
  getTestPrisma,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Interview Slot Booking Workflow (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('HR proposes 2 to 5 slots, candidate asks for new times, HR proposes again, candidate confirms slot updating .ics, Google Calendar, and notifications', async ({
    page,
  }) => {
    const prisma = getTestPrisma();
    const runTag = String(Date.now()).slice(-6);
    const candName = `Slots Iso ${runTag}`;
    const candEmail = `slots-e2e-${runTag}@example.com`;
    const firstRoundTitle = `Slot Round ${runTag}`;
    const secondRoundTitle = `Final Slot Round ${runTag}`;
    const consoleErrors = trackConsoleErrors(page);

    let candId = '';
    let jobId = '';
    let appId = '';

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });
      const cand = await prisma.user.create({
        data: {
          email: candEmail,
          passwordHash: hr1.passwordHash,
          fullName: candName,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: { create: {} },
        },
      });
      candId = cand.id;
      const resume = await prisma.resume.create({
        data: {
          candidateId: cand.id,
          storageKey: `slots-${runTag}.pdf`,
          originalName: `slots-${runTag}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: `sl${runTag}`.padEnd(64, 'f').slice(0, 64),
        },
      });
      const job = await prisma.job.create({
        data: {
          companyId: tidewell.id,
          createdBy: hr1.id,
          slug: `slots-role-${runTag}`,
          title: `Slots Engineer ${runTag}`,
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Interview slot scheduling verification role.',
          requirements: 'TypeScript and communication skills.',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
        },
      });
      jobId = job.id;
      const app = await prisma.application.create({
        data: {
          jobId: job.id,
          candidateId: cand.id,
          resumeId: resume.id,
          status: 'INTERVIEW',
          version: 1,
          history: { create: [{ toStatus: 'INTERVIEW', actor: { connect: { id: hr1.id } } }] },
        },
      });
      appId = app.id;

      // 1. Candidate initially sees clean empty slot-proposal state at 1440px & 390px
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
      await page.goto('/candidate/interviews');
      const candSlotSection = page.getByTestId('candidate-slot-proposals');
      await expect(candSlotSection).toBeVisible();
      await expect(candSlotSection).toContainText('No open interview slot proposals right now.');
      await checkA11yAndOverflow(page, 'Candidate Slots Empty 1440 Light');

      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await checkA11yAndOverflow(page, 'Candidate Slots Empty 390 Dark');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await page.getByRole('button', { name: 'Sign out' }).first().click();

      // 2. HR proposes 3 slots in America/New_York for isolated candidate
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto('/hr/interviews');
      const hrSlotSection = page.getByTestId('hr-slot-proposals');
      await expect(hrSlotSection).toBeVisible();
      await checkA11yAndOverflow(page, 'HR Interviews Empty Slots 1440 Light');

      await hrSlotSection.getByRole('button', { name: 'Propose time slots' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      await dialog.getByLabel('Application (Interview stage)').click();
      await page.getByRole('option', { name: new RegExp(candName) }).first().click();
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
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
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
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);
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
    } finally {
      if (appId) {
        await prisma.interviewSlotBatch.deleteMany({ where: { applicationId: appId } }).catch(() => {});
        await prisma.interview.deleteMany({ where: { applicationId: appId } }).catch(() => {});
        await prisma.applicationStatusHistory.deleteMany({ where: { applicationId: appId } }).catch(() => {});
        await prisma.application.deleteMany({ where: { id: appId } }).catch(() => {});
      }
      if (jobId) {
        await prisma.job.deleteMany({ where: { id: jobId } }).catch(() => {});
      }
      if (candId) {
        await prisma.inAppNotification.deleteMany({ where: { userId: candId } }).catch(() => {});
        await prisma.resume.deleteMany({ where: { candidateId: candId } }).catch(() => {});
        await prisma.candidateProfile.deleteMany({ where: { userId: candId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: candId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

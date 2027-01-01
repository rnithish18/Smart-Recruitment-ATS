import { expect, test } from '@playwright/test';
import {
  checkA11yAndOverflow,
  getTestPrisma,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('HR Pipeline Safe Bulk Actions (390px & 1440px, Light & Dark, EN & HI)', () => {
  test('selects applications safely, confirms exact list, reports per-item outcomes, adds tags, records audit log, and hides tags from candidates', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);

    const prisma = getTestPrisma();
    const runTag = `${Date.now()}`;
    const cand1Email = `bulk-e2e-c1-${runTag}@example.com`;
    const cand2Email = `bulk-e2e-c2-${runTag}@example.com`;
    const cand1Name = `BulkAsha ${runTag.slice(-4)}`;
    const cand2Name = `BulkVikram ${runTag.slice(-4)}`;
    let c1Id = '';
    let c2Id = '';
    let jobId = '';
    let app1Id = '';
    let app2Id = '';

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });

      const [c1, c2] = await Promise.all([
        prisma.user.create({
          data: {
            email: cand1Email,
            passwordHash: hr1.passwordHash,
            fullName: cand1Name,
            roleCode: 'CANDIDATE',
            companyId: null,
            emailVerifiedAt: new Date(),
            privacyAcceptedAt: new Date(),
            privacyNoticeVersion: '2026-12',
            candidateProfile: { create: {} },
          },
        }),
        prisma.user.create({
          data: {
            email: cand2Email,
            passwordHash: hr1.passwordHash,
            fullName: cand2Name,
            roleCode: 'CANDIDATE',
            companyId: null,
            emailVerifiedAt: new Date(),
            privacyAcceptedAt: new Date(),
            privacyNoticeVersion: '2026-12',
            candidateProfile: { create: {} },
          },
        }),
      ]);
      c1Id = c1.id;
      c2Id = c2.id;

      const [r1, r2] = await Promise.all([
        prisma.resume.create({
          data: {
            candidateId: c1.id,
            storageKey: `bulk-e2e-r1-${runTag}.pdf`,
            originalName: `bulk-r1-${runTag}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 512,
            sha256: `a${runTag}`.padEnd(64, '0').slice(0, 64),
          },
        }),
        prisma.resume.create({
          data: {
            candidateId: c2.id,
            storageKey: `bulk-e2e-r2-${runTag}.pdf`,
            originalName: `bulk-r2-${runTag}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 512,
            sha256: `b${runTag}`.padEnd(64, '1').slice(0, 64),
          },
        }),
      ]);

      const job = await prisma.job.create({
        data: {
          companyId: tidewell.id,
          createdBy: hr1.id,
          slug: `bulk-e2e-job-${runTag}`,
          title: `Bulk Pipeline Role ${runTag.slice(-5)}`,
          department: 'Engineering',
          location: 'Bengaluru',
          workMode: 'HYBRID',
          employmentType: 'FULL_TIME',
          description: 'Safe pipeline workflows role.',
          requirements: 'TypeScript',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          publishedAt: new Date(),
        },
      });
      jobId = job.id;

      const [app1, app2] = await Promise.all([
        prisma.application.create({
          data: {
            jobId: job.id,
            candidateId: c1.id,
            resumeId: r1.id,
            status: 'APPLIED',
            version: 1,
            history: { create: [{ toStatus: 'APPLIED', actor: { connect: { id: c1.id } } }] },
          },
        }),
        prisma.application.create({
          data: {
            jobId: job.id,
            candidateId: c2.id,
            resumeId: r2.id,
            status: 'INTERVIEW',
            version: 1,
            history: { create: [{ toStatus: 'INTERVIEW', actor: { connect: { id: c2.id } } }] },
          },
        }),
      ]);
      app1Id = app1.id;
      app2Id = app2.id;

      // 1. HR signs in and filters to the test job on Pipeline Board view (1440px Light EN)
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto(`/hr/pipeline?jobId=${job.id}`);
      await expect(page.getByText(cand1Name)).toBeVisible();
      await expect(page.getByText(cand2Name)).toBeVisible();

      // Select both candidates via bulk checkboxes
      await page.getByLabel(`Select for bulk action: ${cand1Name}`).check();
      await page.getByLabel(`Select for bulk action: ${cand2Name}`).check();
      const bulkRegion = page.getByRole('region', { name: 'Bulk pipeline actions' });
      await expect(bulkRegion).toBeVisible();
      await expect(bulkRegion.getByText('2 selected')).toBeVisible();

      // Confirm Rejected is NOT in the bulk target stage dropdown options
      await bulkRegion.getByLabel('Move to stage').click();
      await expect(page.getByRole('option', { name: /Reject/i })).toHaveCount(0);
      await page.getByRole('option', { name: 'Screening' }).click();

      await checkA11yAndOverflow(page, 'HR Pipeline Bulk Bar 1440 Light EN');

      // Review move -> Confirmation dialog must explicitly list both affected candidates before calling server
      await bulkRegion.getByRole('button', { name: 'Review move' }).click();
      const confirmDialog = page.getByRole('dialog', { name: 'Confirm bulk stage move' });
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog.getByText(cand1Name)).toBeVisible();
      await expect(confirmDialog.getByText(cand2Name)).toBeVisible();
      await checkA11yAndOverflow(page, 'HR Pipeline Bulk Confirm 1440 Light EN');

      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/applications/bulk') &&
            r.request().method() === 'POST' &&
            r.status() === 200,
        ),
        confirmDialog.getByRole('button', { name: 'Confirm bulk action' }).click(),
      ]);

      // Result dialog reports Succeeded: 1 (Applied -> Screening) & Skipped: 1 (Interview -> Screening invalid)
      const reportDialog = page.getByRole('dialog', { name: 'Bulk action report' });
      await expect(reportDialog).toBeVisible();
      await expect(reportDialog.getByText('Succeeded: 1')).toBeVisible();
      await expect(reportDialog.getByText('Skipped: 1')).toBeVisible();
      await expect(reportDialog.getByText(cand1Name)).toBeVisible();
      await expect(reportDialog.getByText(cand2Name)).toBeVisible();
      await reportDialog.getByRole('button', { name: 'Done' }).click();
      await expect(reportDialog).toBeHidden();

      // 2. Switch to Table view, Dark theme, Hindi, and 390px mobile to test ADD_TAG & axe
      await page.getByRole('button', { name: 'Table', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('html')).toHaveAttribute('lang', 'hi');

      await page.getByRole('button', { name: 'सभी दिखाई देने वाले चुनें' }).click();
      const hiBulkRegion = page.getByRole('region', { name: 'थोक पाइपलाइन कार्रवाई' });
      await expect(hiBulkRegion).toBeVisible();
      await hiBulkRegion.getByLabel('आंतरिक टैग जोड़ें').fill('Backend team');
      await hiBulkRegion.getByRole('button', { name: 'टैग की समीक्षा करें' }).click();

      const hiConfirm = page.getByRole('dialog', { name: 'थोक टैग जोड़ने की पुष्टि करें' });
      await expect(hiConfirm).toBeVisible();
      await checkA11yAndOverflow(page, 'HR Pipeline Bulk Tag Confirm 390 Dark HI');

      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes('/api/applications/bulk') &&
            r.request().method() === 'POST' &&
            r.status() === 200,
        ),
        hiConfirm.getByRole('button', { name: 'थोक कार्रवाई की पुष्टि करें' }).click(),
      ]);

      const hiReport = page.getByRole('dialog', { name: 'थोक कार्रवाई रिपोर्ट' });
      await expect(hiReport).toBeVisible();
      await expect(hiReport.getByText('सफल: 2')).toBeVisible();
      await checkA11yAndOverflow(page, 'HR Pipeline Bulk Report 390 Dark HI');
      await hiReport.getByRole('button', { name: 'पूर्ण' }).click();

      // Switch back to EN light 1440px cleanly and verify tags rendered + audit log persisted
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await expect(page.getByText('Backend team').first()).toBeVisible();

      const auditEntries = await prisma.activityLog.findMany({
        where: {
          companyId: tidewell.id,
          action: { in: ['APPLICATION_BULK_STAGE_MOVED', 'APPLICATION_BULK_TAG_ADDED'] },
        },
      });
      expect(auditEntries.length).toBeGreaterThanOrEqual(2);

      // 3. Candidate signs in -> never sees internal HR tag
      await page.getByRole('button', { name: 'Sign out' }).first().click();
      await signIn(page, cand1Email, SEED_PASSWORD, /\/candidate$/);
      await page.goto(`/candidate/applications/${app1Id}`);
      await expect(page.getByText(`Bulk Pipeline Role ${runTag.slice(-5)}`)).toBeVisible();
      await expect(page.getByText('Backend team')).toHaveCount(0);

      expect(consoleErrors).toEqual([]);
    } finally {
      const appIds = [app1Id, app2Id].filter(Boolean);
      const userIds = [c1Id, c2Id].filter(Boolean);
      if (appIds.length > 0) {
        await prisma.applicationStatusHistory
          .deleteMany({ where: { applicationId: { in: appIds } } })
          .catch(() => {});
        await prisma.application.deleteMany({ where: { id: { in: appIds } } }).catch(() => {});
      }
      if (jobId) {
        await prisma.job.deleteMany({ where: { id: jobId } }).catch(() => {});
      }
      if (userIds.length > 0) {
        await prisma.inAppNotification
          .deleteMany({ where: { userId: { in: userIds } } })
          .catch(() => {});
        await prisma.resume.deleteMany({ where: { candidateId: { in: userIds } } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

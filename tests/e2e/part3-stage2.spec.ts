import { expect, test } from '@playwright/test';
import {
  checkSeriousA11y,
  getTestPrisma,
  SEED_PASSWORD,
  signIn,
  trackConsoleErrors,
} from './helpers';

test.describe('Part 3 Level 4 Stage 2 E2E', () => {
  test('verifies speech practice notice, talent pool opt-in & save/remove, hiring forecast, and MCQ assessments at 1440px and 390px', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);
    const prisma = getTestPrisma();
    const runTag = `${Date.now()}`;
    const poolCandEmail = `p3-pool-${runTag}@example.com`;
    const poolCandName = `PoolIso ${runTag.slice(-4)}`;
    let poolCandId = '';
    let poolAppId = '';
    let assessId = '';

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });
      const openJob = await prisma.job.findFirstOrThrow({
        where: { companyId: tidewell.id, status: 'PUBLISHED', approvalStatus: 'APPROVED' },
      });
      const poolCand = await prisma.user.create({
        data: {
          email: poolCandEmail,
          passwordHash: hr1.passwordHash,
          fullName: poolCandName,
          roleCode: 'CANDIDATE',
          companyId: null,
          emailVerifiedAt: new Date(),
          privacyAcceptedAt: new Date(),
          privacyNoticeVersion: '2026-12',
          candidateProfile: {
            create: {
              city: 'Bengaluru',
              headline: 'Platform Engineer',
              skills: ['TypeScript', 'PostgreSQL'],
              yearsExperience: 4,
            },
          },
        },
      });
      poolCandId = poolCand.id;
      const poolResume = await prisma.resume.create({
        data: {
          candidateId: poolCand.id,
          storageKey: `p3-pool-${runTag}.pdf`,
          originalName: `p3-pool-${runTag}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: `pl${runTag}`.padEnd(64, 'c').slice(0, 64),
        },
      });
      const poolApp = await prisma.application.create({
        data: {
          jobId: openJob.id,
          candidateId: poolCand.id,
          resumeId: poolResume.id,
          status: 'APPLIED',
          version: 1,
          history: { create: [{ toStatus: 'APPLIED', actor: { connect: { id: poolCand.id } } }] },
        },
      });
      poolAppId = poolApp.id;

      // 1. Speech practice (graceful built-in browser recognition notice, zero audio upload) + Talent pool opt-in
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, poolCandEmail, SEED_PASSWORD, /\/candidate$/);

      await page.goto('/candidate/practice');
      await expect(page.getByText('Speech practice (browser only)').first()).toBeVisible();
      await expect(page.getByText(/no audio is uploaded or stored/i).first()).toBeVisible();
      await checkSeriousA11y(page, 'Candidate Speech Practice');

      await page.goto('/candidate/profile');
      const optInCheckbox = page.getByRole('checkbox', { name: /Open to Talent Pool discovery/i });
      await expect(optInCheckbox).toBeVisible();
      await optInCheckbox.click();
      await expect(page.getByText('Talent pool visibility updated')).toBeVisible();

      // 2. HR logs in -> Talent pool, Hiring forecast, MCQ assessment creation
      await page.getByRole('button', { name: 'Sign out' }).first().click();
      await expect(page).toHaveURL(/\/login$/);
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);

      await page.goto('/hr/candidates?tab=talent-pool');
      await expect(page.getByRole('heading', { name: 'Company talent pool' })).toBeVisible();
      await expect(page.getByText(/Zero ranking or scores/i).first()).toBeVisible();
      await expect(page.getByText(poolCandName).first()).toBeVisible();
      const candRow = page.locator('article, tr, div').filter({ hasText: poolCandName }).first();
      await candRow.getByRole('button', { name: 'Save to talent pool' }).first().click();
      await page.getByLabel('Tags (comma-separated)').fill('Backend, PostgreSQL');
      await page.getByLabel('Recruiter notes').fill('Opted-in E2E pool candidate.');
      await page.getByRole('dialog').getByRole('button', { name: 'Save to talent pool' }).click();
      await expect(page.getByText('Saved to talent pool')).toBeVisible();
      await checkSeriousA11y(page, 'HR Talent Pool 1440');

      await page.getByRole('button', { name: 'Remove from pool' }).first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Remove from pool' }).click();
      await expect(page.getByText('Removed from talent pool')).toBeVisible();

      // Hiring forecast in Analytics (honest numeric or Not enough data)
      await page.goto('/hr/analytics');
      await expect(page.getByTestId('hiring-forecast-card')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Hiring forecast' })).toBeVisible();
      await checkSeriousA11y(page, 'HR Analytics with Hiring Forecast');

      // Create MCQ Assessment
      await page.goto('/hr/assessments');
      const assessTitle = `E2E Architecture Quiz ${runTag}`;
      await page.getByLabel('Assessment title').fill(assessTitle);
      await page.getByLabel('Question prompt').fill('Which header protects against MIME sniffing?');
      await page.getByLabel(/Answer options/i).fill('X-Content-Type-Options: nosniff\nAllow: *\nCache-Control');
      await page.getByLabel(/Correct option number/i).fill('1');
      const [assessResp] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith('/api/assessments') && r.status() === 201),
        page.getByRole('button', { name: 'Create assessment' }).click(),
      ]);
      const createdAssess = (await assessResp.json()) as { assessment?: { id: string } };
      assessId = createdAssess.assessment?.id ?? '';
      await expect(page.getByText('MCQ assessment created')).toBeVisible();
      await expect(page.getByRole('heading', { name: assessTitle })).toBeVisible();
      await checkSeriousA11y(page, 'HR Assessments 1440');

      // 3. Isolated candidate takes published MCQ assessment at 1440px and 390px
      await page.getByRole('button', { name: 'Sign out' }).first().click();
      await expect(page).toHaveURL(/\/login$/);
      await signIn(page, poolCandEmail, SEED_PASSWORD, /\/candidate$/);

      await page.goto('/candidate/assessments');
      await expect(page.getByRole('heading', { name: assessTitle })).toBeVisible();
      await page.getByRole('radio', { name: 'X-Content-Type-Options: nosniff' }).click();
      await page.getByRole('button', { name: 'Submit assessment' }).click();
      await expect(page.getByText('Fixed answer-key result: 1/1 (100%)')).toBeVisible();

      await page.setViewportSize({ width: 390, height: 844 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
      await page.setViewportSize({ width: 1440, height: 900 });
      await checkSeriousA11y(page, 'Candidate Assessments 1440');

      expect(consoleErrors).toEqual([]);
    } finally {
      if (assessId) {
        await prisma.assessmentSubmission.deleteMany({ where: { assessmentId: assessId } }).catch(() => {});
        await prisma.assessmentQuestion.deleteMany({ where: { assessmentId: assessId } }).catch(() => {});
        await prisma.assessment.deleteMany({ where: { id: assessId } }).catch(() => {});
      }
      if (poolAppId) {
        await prisma.applicationStatusHistory.deleteMany({ where: { applicationId: poolAppId } }).catch(() => {});
        await prisma.application.deleteMany({ where: { id: poolAppId } }).catch(() => {});
      }
      if (poolCandId) {
        await prisma.talentPoolEntry.deleteMany({ where: { candidateId: poolCandId } }).catch(() => {});
        await prisma.inAppNotification.deleteMany({ where: { userId: poolCandId } }).catch(() => {});
        await prisma.resume.deleteMany({ where: { candidateId: poolCandId } }).catch(() => {});
        await prisma.candidateProfile.deleteMany({ where: { userId: poolCandId } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: poolCandId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });

  test('verifies reference request workflow with referee consent and isolated offer e-signature UI', async ({
    page,
    browser,
  }) => {
    const consoleErrors = trackConsoleErrors(page);
    const prisma = getTestPrisma();
    const runTag = `${Date.now()}`;
    const candEmail = `p3-refoffer-${runTag}@example.com`;
    const candName = `RefOffer ${runTag.slice(-4)}`;
    let candId = '';
    let refAppId = '';
    let offerAppId = '';
    let offerId = '';

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });
      const job = await prisma.job.findFirstOrThrow({
        where: { companyId: tidewell.id, status: 'PUBLISHED', approvalStatus: 'APPROVED' },
      });
      const job2 = await prisma.job.findFirstOrThrow({
        where: {
          companyId: tidewell.id,
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          id: { not: job.id },
        },
      });
      const tpl = await prisma.offerTemplate.findFirstOrThrow({
        where: { companyId: tidewell.id, status: 'APPROVED' },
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
          storageKey: `p3-offer-${runTag}.pdf`,
          originalName: `p3-offer-${runTag}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 512,
          sha256: `p3${runTag}`.padEnd(64, 'e').slice(0, 64),
        },
      });
      const refApp = await prisma.application.create({
        data: {
          jobId: job.id,
          candidateId: cand.id,
          resumeId: resume.id,
          status: 'APPLIED',
          version: 1,
          history: { create: [{ toStatus: 'APPLIED', actor: { connect: { id: cand.id } } }] },
        },
      });
      refAppId = refApp.id;

      const offerApp = await prisma.application.create({
        data: {
          jobId: job2.id,
          candidateId: cand.id,
          resumeId: resume.id,
          status: 'OFFERED',
          version: 1,
          history: { create: [{ toStatus: 'OFFERED', actor: { connect: { id: hr1.id } } }] },
        },
      });
      offerAppId = offerApp.id;

      const offer = await prisma.offer.create({
        data: {
          applicationId: offerApp.id,
          templateId: tpl.id,
          issuedBy: hr1.id,
          status: 'ISSUED',
          salary: 1800000,
          currency: 'INR',
          startDate: new Date(Date.now() + 30 * 86400_000),
          letterSnapshot: `Offer for ${candName}`,
          issuedAt: new Date(),
        },
      });
      offerId = offer.id;

      // 1. HR sends Reference Request on isolated app & public referee consents
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, 'hr1@tidewell.example.com', SEED_PASSWORD, /\/hr$/);
      await page.goto(`/hr/applications/${refAppId}`);
      const refTab = page.getByRole('tab', { name: /Reference requests/i });
      await expect(refTab).toBeVisible();
      await refTab.click();
      await page.getByLabel('Referee full name').fill('Vikram Rao');
      await page.getByLabel('Referee email').fill('vikram.ref@example.org');
      await page.getByLabel('Working relationship').fill('Engineering Lead');
      await page.getByRole('button', { name: 'Send reference request link' }).click();
      await expect(page.getByTestId('reference-share-url')).toBeVisible();
      const shareUrl = (await page.getByTestId('reference-share-url').innerText()).trim();
      const refPath = new URL(shareUrl).pathname;

      const refContext = await browser.newContext();
      const refPage = await refContext.newPage();
      await refPage.setViewportSize({ width: 390, height: 844 });
      await refPage.goto(`http://localhost:5174${refPath}`);
      await expect(refPage.getByRole('heading', { name: 'Professional reference feedback' })).toBeVisible();
      await refPage
        .getByRole('textbox', { name: 'Reference feedback' })
        .fill('Consistently delivered clean TypeScript and PostgreSQL features.');
      await refPage.getByRole('checkbox', { name: /I consent to share this reference feedback/i }).click();
      await refPage.getByRole('button', { name: 'Submit consented reference' }).click();
      await expect(refPage.getByText('Your consented reference feedback has been recorded.')).toBeVisible();
      expect(
        await refPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
      await refContext.close();

      await page.reload();
      await page.getByRole('tab', { name: /Reference requests/i }).click();
      await expect(page.getByText('Consistently delivered clean TypeScript and PostgreSQL features.')).toBeVisible();

      // 2. Isolated candidate completes offer e-signature UI cleanly
      await page.getByRole('button', { name: 'Sign out' }).first().click();
      await expect(page).toHaveURL(/\/login$/);
      await signIn(page, candEmail, SEED_PASSWORD, /\/candidate$/);

      await page.goto(`/candidate/offers/${offerId}`);
      await page.getByRole('button', { name: 'Accept offer' }).click();
      await page.getByLabel(/Typed full name/i).fill(candName);
      await page.getByRole('checkbox', { name: /No claim of legal validity is made/i }).click();
      await page.getByRole('button', { name: 'Confirm acceptance' }).click();
      await expect(page.getByTestId('offer-esignature-record')).toBeVisible();
      await expect(page.getByText(/No claim of legal validity is made/i).first()).toBeVisible();
      await checkSeriousA11y(page, 'Candidate Offer E-Signature 1440');

      expect(consoleErrors).toEqual([]);
    } finally {
      if (offerId) {
        await prisma.offerSignatureAudit.deleteMany({ where: { offerId } }).catch(() => {});
        await prisma.offer.deleteMany({ where: { id: offerId } }).catch(() => {});
      }
      const appIds = [refAppId, offerAppId].filter(Boolean);
      if (appIds.length > 0) {
        await prisma.referenceRequest.deleteMany({ where: { applicationId: { in: appIds } } }).catch(() => {});
        await prisma.applicationStatusHistory.deleteMany({ where: { applicationId: { in: appIds } } }).catch(() => {});
        await prisma.application.deleteMany({ where: { id: { in: appIds } } }).catch(() => {});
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

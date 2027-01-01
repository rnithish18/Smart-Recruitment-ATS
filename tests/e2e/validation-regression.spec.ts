import { expect, test, type Locator } from '@playwright/test';
import {
  checkSeriousA11y,
  getTestPrisma,
  SEED_PASSWORD,
  trackConsoleErrors,
} from './helpers';

function minimalPdfBuffer(tag = 'e2e-valreg'): Buffer {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n% Experience Skills Education TypeScript Node.js ${tag}\n%%EOF`,
    'utf8',
  );
}

async function expectErrorAssociated(control: Locator, expectedMessage: string) {
  await expect(control).toHaveAttribute('aria-invalid', 'true');
  const describedBy = await control.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  const ids = describedBy!.split(/\s+/).filter(Boolean);
  const texts = await Promise.all(
    ids.map(async (id) => {
      const el = control.page().locator(`[id="${id}"]`);
      if ((await el.count()) === 0) return '';
      return (await el.innerText()).trim();
    }),
  );
  expect(texts.join(' ')).toContain(expectedMessage);
}

test.describe('Browser Validation Regression & Form Accessibility Audit', () => {
  test('verifies Login form and HR Job Editor RHF error association, focus management, and axe', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);
    const uniqueTag = Date.now();

    await page.setViewportSize({ width: 1440, height: 900 });

    // =========================================================================
    // 1. LOGIN FORM: empty, invalid, valid + focus + aria-describedby + axe
    // =========================================================================
    await page.goto('/login');
    const loginEmail = page.getByLabel('Email address');
    const loginPassword = page.getByLabel('Password');

    // Empty submit
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Enter your password')).toBeVisible();
    await expect(loginEmail).toBeFocused();
    await expectErrorAssociated(loginEmail, 'Enter a valid email address');
    await expectErrorAssociated(loginPassword, 'Enter your password');
    await checkSeriousA11y(page, 'Login form empty error state');

    // Invalid email + valid password -> focus stays on first error (email)
    await loginEmail.fill('not-an-email');
    await loginPassword.fill('SomePassword1!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(loginEmail).toBeFocused();
    await expectErrorAssociated(loginEmail, 'Enter a valid email address');

    // Valid submit
    await loginEmail.fill('hr1@tidewell.example.com');
    await loginPassword.fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);

    // =========================================================================
    // 2. JOB EDITOR FORM (RHF): defaultValues, empty, invalid, beforeunload dirty warning, valid + CSV file input
    // =========================================================================
    await page.goto('/hr/jobs/new');
    await expect(page.getByRole('combobox', { name: 'Work mode' })).toContainText('Hybrid');
    await expect(page.getByRole('combobox', { name: 'Employment type' })).toContainText('Full-time');
    await expect(page.getByLabel('Currency')).toHaveValue('INR');
    await expect(page.getByLabel('Openings')).toHaveValue('1');

    const titleInput = page.getByLabel('Job title');
    const deptInput = page.getByLabel('Department');
    const locInput = page.getByLabel('Location');
    const openingsInput = page.getByLabel('Openings');
    const descInput = page.getByLabel('Role description');
    const reqInput = page.getByLabel('Requirements');

    // Empty submit via Save draft button
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText('Enter a job title')).toBeVisible();
    await expect(page.getByText('Enter a department')).toBeVisible();
    await expect(page.getByText('Enter a location')).toBeVisible();
    await expect(page.getByText('Enter at least 20 characters')).toBeVisible();
    await expect(page.getByText('Enter at least 10 characters')).toBeVisible();
    await expect(titleInput).toBeFocused();
    await expectErrorAssociated(titleInput, 'Enter a job title');
    await expectErrorAssociated(descInput, 'Enter at least 20 characters');
    await checkSeriousA11y(page, 'Job editor empty error state');

    // Invalid salary range (max < min) & invalid currency
    const jobTitle = `Validation Audit Engineer ${uniqueTag}`;
    await titleInput.fill(jobTitle);
    await deptInput.fill('Engineering');
    await locInput.fill('Bengaluru');
    await openingsInput.fill('2');
    await page.getByLabel('Minimum salary (optional)').fill('900000');
    await page.getByLabel('Maximum salary (optional)').fill('500000');
    await page.getByLabel('Currency').fill('US');
    await descInput.fill('Lead validation regression testing across TypeScript schemas and UI.');
    await reqInput.fill('4+ years Playwright and Vitest experience.');
    await page.getByRole('button', { name: 'Save draft' }).click();
    const salaryMaxInput = page.getByLabel('Maximum salary (optional)');
    await expect(
      page.getByText('Maximum salary must be greater than or equal to minimum salary'),
    ).toBeVisible();
    await expectErrorAssociated(
      salaryMaxInput,
      'Maximum salary must be greater than or equal to minimum salary',
    );
    await checkSeriousA11y(page, 'Job editor invalid field state');

    // Verify dirty-state beforeunload listener prevents unload while form is dirty
    const dirtyBeforeUnloadPrevented = await page.evaluate(() => {
      const ev = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(dirtyBeforeUnloadPrevented).toBe(true);

    // Fix invalid fields, clear optional Currency, set valid date, submit valid job
    await page.getByLabel('Maximum salary (optional)').fill('1400000');
    await page.getByLabel('Currency').fill('');
    await page.getByLabel('Application deadline (optional)').fill('2027-09-30');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(/\/hr\/jobs\/[0-9a-f-]+$/);
    await expect(page.getByText('Job saved')).toBeVisible();

    // Wait for saved job reset so form returns clean, then edit once to confirm native Chromium beforeunload dialog fires and accept navigation
    await expect
      .poll(() =>
        page.evaluate(() => {
          const ev = new Event('beforeunload', { cancelable: true });
          window.dispatchEvent(ev);
          return ev.defaultPrevented;
        }),
      )
      .toBe(false);
    await titleInput.fill(`${jobTitle} Updated`);
    let sawBeforeUnloadDialog = false;
    page.once('dialog', async (dialog) => {
      sawBeforeUnloadDialog = dialog.type() === 'beforeunload';
      await dialog.accept();
    });
    await page.goto('/hr/jobs');
    expect(sawBeforeUnloadDialog).toBe(true);

    // Check CSV file input on /hr/jobs modal
    await page.getByRole('button', { name: /Import CSV/i }).click();
    const csvFileInput = page.locator('#csv-file-upload');
    await csvFileInput.setInputFiles({
      name: 'jobs.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'title,department,location,workMode,employmentType,description,requirements\nTest Role,Eng,Pune,REMOTE,FULL_TIME,Build clean systems in TypeScript.,3+ years Node.js\n',
      ),
    });
    await expect(page.getByRole('button', { name: 'Preview and validate' })).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    expect(consoleErrors).toEqual([]);
  });

  test('verifies Register, Candidate Profile, Application, Chat Message, and Assessment validation, focus management, and axe', async ({
    page,
  }) => {
    const consoleErrors = trackConsoleErrors(page);
    const prisma = getTestPrisma();
    const uniqueTag = Date.now();
    const candidateEmail = `val-reg-${uniqueTag}@example.com`;
    const candidatePassword = 'ValidPass!2026';
    const assessTitle = `Validation MCQ ${uniqueTag}`;
    let assessId = '';

    try {
      const tidewell = await prisma.company.findFirstOrThrow({
        where: { slug: 'tidewell-labs' },
      });
      const hr1 = await prisma.user.findUniqueOrThrow({
        where: { email: 'hr1@tidewell.example.com' },
      });
      const assess = await prisma.assessment.create({
        data: {
          companyId: tidewell.id,
          createdBy: hr1.id,
          title: assessTitle,
          description: 'Validation regression assessment check.',
          isPublished: true,
          questions: {
            create: [
              {
                orderIndex: 0,
                prompt: 'Which HTTP status should malformed JSON return?',
                optionsJson: ['400 Bad Request', '500 Internal Error', '200 OK'],
                correctOptionIndex: 0,
              },
            ],
          },
        },
      });
      assessId = assess.id;

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/register');
    const regName = page.getByLabel('Full name');
    const regEmail = page.getByLabel('Email address');
    const regPassword = page.getByLabel('Password');
    const regPrivacy = page.getByRole('checkbox', { name: /accept the Privacy notice/i });

    // Empty submit -> first error focused (Full name)
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Enter your full name')).toBeVisible();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password must be at least 10 characters')).toBeVisible();
    await expect(page.getByText('Accept the privacy notice to create an account')).toBeVisible();
    await expect(regName).toBeFocused();
    await expectErrorAssociated(regName, 'Enter your full name');
    await expectErrorAssociated(regEmail, 'Enter a valid email address');
    await expectErrorAssociated(regPassword, 'Password must be at least 10 characters');
    await expectErrorAssociated(regPrivacy, 'Accept the privacy notice to create an account');
    await checkSeriousA11y(page, 'Register form empty error state');

    // Fill invalid password + leave privacy unchecked
    await regName.fill('Kavita Joshi');
    await regEmail.fill(candidateEmail);
    await regPassword.fill('short');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(regPassword).toBeFocused();
    await expectErrorAssociated(regPassword, 'Password must be at least 10 characters');

    // Fix password, keep privacy unchecked -> focus moves to privacy checkbox
    await regPassword.fill(candidatePassword);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(regPrivacy).toBeFocused();
    await expectErrorAssociated(regPrivacy, 'Accept the privacy notice to create an account');
    await checkSeriousA11y(page, 'Register form privacy consent error state');

    // Check privacy and submit valid registration
    await regPrivacy.click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/candidate$/);

    // =========================================================================
    // 4. CANDIDATE PROFILE FORM: empty/invalid, focus, aria-describedby, axe, empty optional strings, resume file input
    // =========================================================================
    await page.goto('/candidate/profile');
    const profileName = page.locator('#profile-full-name');
    const profileCity = page.locator('#profile-city');
    const profileHeadline = page.locator('#profile-headline');
    const profileYears = page.locator('#profile-years');
    const profileSkills = page.locator('#profile-skills');
    const profileLinkedin = page.getByLabel('LinkedIn');

    await expect(profileName).toHaveValue('Kavita Joshi');
    await profileName.fill('');
    await profileCity.fill('');
    await profileHeadline.fill('');
    await profileYears.fill('-1');
    await profileSkills.fill('');
    await profileLinkedin.fill('https://github.com/wrong-domain');
    await page.getByRole('button', { name: 'Save profile' }).click();

    await expect(page.getByText('Enter your full name')).toBeVisible();
    await expect(page.getByText('Enter your city')).toBeVisible();
    await expect(page.getByText('Enter a short headline')).toBeVisible();
    await expect(page.getByText('Number must be greater than or equal to 0')).toBeVisible();
    await expect(page.getByText('Enter at least one skill separated by commas')).toBeVisible();
    await expect(page.getByText('URL must belong to linkedin.com')).toBeVisible();
    await expect(profileName).toBeFocused();
    await expectErrorAssociated(profileName, 'Enter your full name');
    await expectErrorAssociated(profileCity, 'Enter your city');
    await expectErrorAssociated(profileYears, 'Number must be greater than or equal to 0');
    await expectErrorAssociated(profileSkills, 'Enter at least one skill separated by commas');
    await expectErrorAssociated(profileLinkedin, 'URL must belong to linkedin.com');
    await checkSeriousA11y(page, 'Candidate profile empty and invalid error state');

    // Fill valid required values, clear optional links back to empty string ""
    await profileName.fill('Kavita Joshi');
    await profileCity.fill('Bengaluru');
    await profileHeadline.fill('Backend Engineer (TypeScript & PostgreSQL)');
    await profileYears.fill('3');
    await profileSkills.fill('TypeScript, Node.js, PostgreSQL');
    await profileLinkedin.fill('');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    // Upload valid resume via file input
    const resumeFileInput = page.getByLabel('Upload resume');
    await resumeFileInput.setInputFiles({
      name: 'kavita-resume.pdf',
      mimeType: 'application/pdf',
      buffer: minimalPdfBuffer('profile-upload'),
    });
    await expect(page.getByText('kavita-resume.pdf').first()).toBeVisible({ timeout: 15_000 });

    // =========================================================================
    // 5. APPLICATION FORM: missing resume (empty), oversized cover note, valid apply
    // =========================================================================
    await page.goto('/jobs');
    await page.getByRole('link', { name: /Senior Backend Engineer/i }).first().click();
    await page.getByRole('link', { name: 'Apply for role' }).click();
    await expect(page).toHaveURL(/\/candidate\/apply\/[0-9a-f-]+$/);

    const resumeCombo = page.getByRole('combobox', { name: 'Resume' });
    await expect(resumeCombo).toBeVisible();
    await resumeCombo.click();
    await page.getByRole('option', { name: 'Select a resume' }).click();

    await page.getByRole('button', { name: 'Submit application' }).click();
    await expectErrorAssociated(resumeCombo, 'Select a resume');
    await expect(resumeCombo).toBeFocused();
    await checkSeriousA11y(page, 'Application form empty resume error state');

    // Pick actual uploaded resume, test oversized cover note > 2000 chars
    await resumeCombo.click();
    await page.getByRole('option', { name: /kavita-resume\.pdf/i }).click();
    const coverTextarea = page.getByLabel('Cover note (optional)');
    await coverTextarea.fill('x'.repeat(2005));
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page.getByText('Cover note must be at most 2000 characters')).toBeVisible();
    await expect(coverTextarea).toBeFocused();
    await expectErrorAssociated(coverTextarea, 'Cover note must be at most 2000 characters');
    await checkSeriousA11y(page, 'Application form invalid cover note error state');

    // Valid application submission
    await coverTextarea.fill('Excited to contribute to reliable backend services.');
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page).toHaveURL(/\/candidate\/applications\/[0-9a-f-]+$/);

    // =========================================================================
    // 6. CHAT MESSAGE FORM: empty submit, whitespace invalid, valid submit
    // =========================================================================
    const chatTextarea = page.getByLabel('Write a message');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText('Enter a message')).toBeVisible();
    await expect(chatTextarea).toBeFocused();
    await expectErrorAssociated(chatTextarea, 'Enter a message');
    await checkSeriousA11y(page, 'Chat message empty error state');

    // Whitespace-only submit -> rejected identically
    await chatTextarea.fill('    ');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(chatTextarea).toBeFocused();
    await expectErrorAssociated(chatTextarea, 'Enter a message');

    // Valid message submit
    await chatTextarea.fill('Hello team, sharing my availability for this week.');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText('Hello team, sharing my availability for this week.')).toBeVisible();

    // =========================================================================
    // 7. ASSESSMENT FORM: empty submit, focus to first radio, aria-describedby, axe, valid submit
    // =========================================================================
    await page.goto('/candidate/assessments');
    const assessHeading = page.getByRole('heading', { name: assessTitle });
    await expect(assessHeading).toBeVisible();
    const assessCard = page.locator('section', { has: assessHeading }).first();

    // Empty submit without selecting an answer
    await assessCard.getByRole('button', { name: 'Submit assessment' }).click();
    const firstRadio = assessCard.getByRole('radio').first();
    await expect(assessCard.getByText('Select an answer for question 1')).toBeVisible();
    await expect(firstRadio).toBeFocused();
    await expectErrorAssociated(firstRadio, 'Select an answer for question 1');
    await checkSeriousA11y(page, 'Assessment empty submission error state');

    // Select valid answer and submit
    await assessCard.getByRole('radio', { name: '400 Bad Request' }).click();
    await assessCard.getByRole('button', { name: 'Submit assessment' }).click();
    await expect(assessCard.getByText(/1\/1 \(100%\)/)).toBeVisible();

    expect(consoleErrors).toEqual([]);
    } finally {
      if (assessId) {
        await prisma.assessmentSubmission.deleteMany({ where: { assessmentId: assessId } }).catch(() => {});
        await prisma.assessmentQuestion.deleteMany({ where: { assessmentId: assessId } }).catch(() => {});
        await prisma.assessment.deleteMany({ where: { id: assessId } }).catch(() => {});
      }
      await prisma.$disconnect();
    }
  });
});

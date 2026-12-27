import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkIntegrity() {
  const issues: string[] = [];

  // 1. Staff must have company_id, candidates must have null company_id
  const badUsers = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM users
    WHERE (role_code = 'CANDIDATE' AND company_id IS NOT NULL)
       OR (role_code IN ('ADMIN', 'HR') AND company_id IS NULL)
  `;
  if (badUsers.length > 0) {
    issues.push(`Users with invalid company_id/role_code: ${badUsers.length}`);
  }

  // 2. Application status differs from latest history row
  const mismatchedStatus = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT a.id
    FROM applications a
    LEFT JOIN LATERAL (
      SELECT h.to_status
      FROM application_status_history h
      WHERE h.application_id = a.id
      ORDER BY h.created_at DESC
      LIMIT 1
    ) latest ON true
    WHERE latest.to_status IS NULL OR latest.to_status <> a.status
  `;
  if (mismatchedStatus.length > 0) {
    issues.push(`Applications whose status differs from latest history: ${mismatchedStatus.length}`);
  }

  // 3. OFFERED without an ISSUED offer
  const offeredWithoutIssued = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT a.id
    FROM applications a
    LEFT JOIN offers o ON o.application_id = a.id
    WHERE a.status = 'OFFERED' AND (o.id IS NULL OR o.status <> 'ISSUED')
  `;
  if (offeredWithoutIssued.length > 0) {
    issues.push(`OFFERED applications without ISSUED offer: ${offeredWithoutIssued.length}`);
  }

  // 4. HIRED without an ACCEPTED offer
  const hiredWithoutAccepted = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT a.id
    FROM applications a
    LEFT JOIN offers o ON o.application_id = a.id
    WHERE a.status = 'HIRED' AND (o.id IS NULL OR o.status <> 'ACCEPTED')
  `;
  if (hiredWithoutAccepted.length > 0) {
    issues.push(`HIRED applications without ACCEPTED offer: ${hiredWithoutAccepted.length}`);
  }

  // 5. Timestamps out of order
  const badInterviewTimes = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM interviews WHERE ends_at <= starts_at
  `;
  if (badInterviewTimes.length > 0) {
    issues.push(`Interviews with ends_at <= starts_at: ${badInterviewTimes.length}`);
  }

  const badSlotTimes = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM interview_slot_options WHERE ends_at <= starts_at
  `;
  if (badSlotTimes.length > 0) {
    issues.push(`Interview slot options with ends_at <= starts_at: ${badSlotTimes.length}`);
  }

  // 6. Rubric criteria limits and scorecard score range (1 to 5)
  const badRubricJobs = await prisma.$queryRaw<Array<{ job_id: string }>>`
    SELECT job_id
    FROM job_rubric_criteria
    GROUP BY job_id
    HAVING COUNT(*) > 6
  `;
  if (badRubricJobs.length > 0) {
    issues.push(`Jobs exceeding 6 rubric criteria: ${badRubricJobs.length}`);
  }

  const badScorecardScores = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM interview_scorecard_ratings WHERE score < 1 OR score > 5
  `;
  if (badScorecardScores.length > 0) {
    issues.push(`Interview scorecard ratings outside 1..5: ${badScorecardScores.length}`);
  }

  // 7. Company message template limits
  const badMessageTemplates = await prisma.$queryRaw<Array<{ company_id: string }>>`
    SELECT company_id
    FROM message_templates
    GROUP BY company_id
    HAVING COUNT(*) > 25
  `;
  if (badMessageTemplates.length > 0) {
    issues.push(`Companies exceeding 25 message templates: ${badMessageTemplates.length}`);
  }

  // 8. Candidate saved job alert limits
  const badJobAlertUsers = await prisma.$queryRaw<Array<{ user_id: string }>>`
    SELECT user_id
    FROM job_alerts
    GROUP BY user_id
    HAVING COUNT(*) > 10
  `;
  if (badJobAlertUsers.length > 0) {
    issues.push(`Users exceeding 10 saved job alerts: ${badJobAlertUsers.length}`);
  }

  if (issues.length > 0) {
    console.error('Data integrity check failed:\n' + issues.map((i) => `- ${i}`).join('\n'));
    process.exit(1);
  }

  console.warn('Data integrity check passed: 0 issues found.');
}

checkIntegrity()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

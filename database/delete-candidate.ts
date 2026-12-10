import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function deleteCandidateData(emailArg: string | undefined) {
  if (!emailArg) {
    console.error('Usage: tsx database/delete-candidate.ts <candidate-email>');
    process.exit(1);
  }
  const email = emailArg.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    include: { resumes: true, candidateProfile: true, onboardingDocs: true },
  });
  if (!user || user.roleCode !== 'CANDIDATE') {
    console.error('Candidate account not found.');
    process.exit(1);
  }

  const storageKeysToDelete = [
    ...user.resumes.map((r) => r.storageKey),
    ...user.onboardingDocs.map((d) => d.storageKey),
    ...(user.candidateProfile?.photoKey ? [user.candidateProfile.photoKey] : []),
  ];

  const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
  for (const key of storageKeysToDelete) {
    const filePath = path.join(uploadRoot, key);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  await prisma.$transaction(async (tx) => {
    if (storageKeysToDelete.length > 0) {
      await tx.storedFile.deleteMany({ where: { storageKey: { in: storageKeysToDelete } } });
    }
    await tx.resume.updateMany({
      where: { candidateId: user.id },
      data: { originalName: 'deleted-resume.pdf', label: null, isDefault: false, deletedAt: new Date() },
    });
    await tx.onboardingDocument.deleteMany({ where: { candidateId: user.id } });
    await tx.onboardingFormSubmission.deleteMany({ where: { candidateId: user.id } });
    await tx.interviewPreparationChecklist.deleteMany({ where: { candidateId: user.id } });
    await tx.candidateEducation.deleteMany({ where: { userId: user.id } });
    await tx.candidateExperience.deleteMany({ where: { userId: user.id } });
    await tx.candidateProject.deleteMany({ where: { userId: user.id } });
    await tx.candidateCertification.deleteMany({ where: { userId: user.id } });
    await tx.candidateProfile.deleteMany({ where: { userId: user.id } });
    await tx.savedJob.deleteMany({ where: { candidateId: user.id } });
    await tx.jobAlert.deleteMany({ where: { userId: user.id } });
    await tx.coverLetter.deleteMany({ where: { userId: user.id } });
    await tx.applicationMessage.updateMany({
      where: { senderId: user.id },
      data: { body: '[Message removed upon account deletion]' },
    });
    await tx.inAppNotification.deleteMany({ where: { userId: user.id } });
    await tx.assistantMessage.deleteMany({ where: { userId: user.id } });
    await tx.userNotificationPreference.deleteMany({ where: { userId: user.id } });
    await tx.authToken.deleteMany({ where: { userId: user.id } });
    await tx.application.updateMany({
      where: { candidateId: user.id },
      data: { coverNote: null },
    });
    await tx.user.update({
      where: { id: user.id },
      data: {
        email: `deleted-${user.id}@anonymized.invalid`,
        fullName: 'Deleted Candidate',
        passwordHash: 'ANONYMIZED',
        isActive: false,
        emailVerifiedAt: null,
        practiceSessionsCount: 0,
      },
    });
    await tx.$executeRaw`DELETE FROM sessions WHERE sess::jsonb ->> 'userId' = ${user.id}`;
  });

  console.warn(`Candidate data anonymized and files deleted for ${user.id}`);
}

deleteCandidateData(process.argv[2])
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { OnboardingDocumentType, OnboardingOwnerType, OnboardingTaskStatus } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { AppError, conflict, forbidden, notFound } from '../utils/errors.js';
import { MAX_ONBOARDING_DOC_BYTES, validateOnboardingDocBuffer } from '../utils/fileCheck.js';
import { getUploadsRoot } from './candidateService.js';
import { generateOnboardingCertificatePdfBuffer } from './pdfService.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listCompanyOnboarding(companyId: string | null) {
  if (!companyId) throw forbidden();
  const hiredApps = await prisma.application.findMany({
    where: { job: { companyId }, status: 'HIRED' },
    include: {
      candidate: { select: { fullName: true, email: true } },
      job: { select: { title: true } },
      onboardingTasks: { orderBy: [{ ownerType: 'asc' }, { createdAt: 'asc' }] },
      onboardingDocs: { orderBy: { docType: 'asc' } },
      onboardingForm: true,
    },
    orderBy: { statusChangedAt: 'desc' },
  });

  return {
    data: hiredApps.map((a) => ({
      applicationId: a.id,
      candidateName: a.candidate.fullName,
      candidateEmail: a.candidate.email,
      jobTitle: a.job.title,
      tasks: a.onboardingTasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        ownerType: t.ownerType,
        dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
        status: t.status,
        completedAt: t.completedAt?.toISOString() ?? null,
      })),
      documents: a.onboardingDocs.map((d) => ({
        id: d.id,
        docType: d.docType,
        originalName: d.originalName,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        status: d.status,
        reviewNote: d.reviewNote,
        reviewedAt: d.reviewedAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      })),
      form: a.onboardingForm
        ? {
            id: a.onboardingForm.id,
            fullLegalName: a.onboardingForm.fullLegalName,
            phone: a.onboardingForm.phone,
            address: a.onboardingForm.address,
            city: a.onboardingForm.city,
            emergencyContactName: a.onboardingForm.emergencyContactName,
            emergencyContactRelation: a.onboardingForm.emergencyContactRelation,
            emergencyContactPhone: a.onboardingForm.emergencyContactPhone,
            status: a.onboardingForm.status,
            reviewNote: a.onboardingForm.reviewNote,
            reviewedAt: a.onboardingForm.reviewedAt?.toISOString() ?? null,
            updatedAt: a.onboardingForm.updatedAt.toISOString(),
          }
        : null,
    })),
  };
}

export async function listApplicationOnboardingTasks(
  companyId: string | null,
  applicationId: string,
) {
  if (!companyId) throw forbidden();
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
    select: { id: true },
  });
  if (!app) throw notFound('Application not found');

  const tasks = await prisma.onboardingTask.findMany({
    where: { applicationId: app.id },
    orderBy: [{ ownerType: 'asc' }, { createdAt: 'asc' }],
  });
  return { data: tasks };
}

export async function createOnboardingTask(
  companyId: string | null,
  actorId: string,
  applicationId: string,
  input: {
    title: string;
    description?: string;
    ownerType: OnboardingOwnerType;
    dueDate?: string | null;
  },
) {
  if (!companyId) throw forbidden();
  const app = await prisma.application.findFirst({
    where: { id: applicationId, job: { companyId } },
  });
  if (!app) throw notFound('Application not found');
  if (app.status !== 'HIRED') {
    throw conflict('Onboarding tasks can only be added to hired applications');
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.onboardingTask.create({
      data: {
        applicationId: app.id,
        title: input.title,
        description: input.description ?? null,
        ownerType: input.ownerType,
        dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null,
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'ONBOARDING_TASK_CREATED',
        entityType: 'application',
        entityId: app.id,
        details: { taskId: created.id, title: created.title },
      },
    });
    return created;
  });
}

export async function updateOnboardingTask(
  companyId: string | null,
  actorId: string,
  taskId: string,
  input: {
    title?: string;
    description?: string | null;
    ownerType?: OnboardingOwnerType;
    dueDate?: string | null;
    status?: OnboardingTaskStatus;
  },
) {
  if (!companyId) throw forbidden();
  const existing = await prisma.onboardingTask.findFirst({
    where: { id: taskId, application: { job: { companyId } } },
  });
  if (!existing) throw notFound('Onboarding task not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.onboardingTask.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.ownerType !== undefined ? { ownerType: input.ownerType } : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null }
          : {}),
        ...(input.status !== undefined
          ? {
              status: input.status,
              completedAt: input.status === 'DONE' ? new Date() : null,
            }
          : {}),
      },
    });
    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'ONBOARDING_TASK_UPDATED',
        entityType: 'application',
        entityId: existing.applicationId,
        details: { taskId: updated.id, status: updated.status },
      },
    });
    return updated;
  });
}

function buildOnboardingWorkflowSummary(app: {
  id: string;
  statusChangedAt: Date;
  job: { title: string; department: string; company: { name: string } };
  offer: { respondedAt: Date | null } | null;
  onboardingTasks: Array<{
    id: string;
    title: string;
    description: string | null;
    dueDate: Date | null;
    status: OnboardingTaskStatus;
    completedAt: Date | null;
  }>;
  onboardingDocs: Array<{
    id: string;
    docType: 'ID_PROOF' | 'EDUCATION_CERTIFICATE';
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    status: 'PENDING_REVIEW' | 'VERIFIED' | 'REUPLOAD_REQUESTED';
    reviewNote: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
  }>;
  onboardingForm: {
    id: string;
    fullLegalName: string;
    phone: string;
    address: string;
    city: string;
    emergencyContactName: string;
    emergencyContactRelation: string;
    emergencyContactPhone: string;
    status: 'PENDING_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED';
    reviewNote: string | null;
    reviewedAt: Date | null;
    updatedAt: Date;
  } | null;
}) {
  const idDoc = app.onboardingDocs.find((d) => d.docType === 'ID_PROOF') ?? null;
  const eduDoc = app.onboardingDocs.find((d) => d.docType === 'EDUCATION_CERTIFICATE') ?? null;
  const bothDocsUploaded = Boolean(idDoc && eduDoc);
  const bothDocsVerified =
    idDoc?.status === 'VERIFIED' && eduDoc?.status === 'VERIFIED';
  const anyDocNeedsReupload =
    idDoc?.status === 'REUPLOAD_REQUESTED' || eduDoc?.status === 'REUPLOAD_REQUESTED';
  const formApproved = app.onboardingForm?.status === 'APPROVED';
  const formNeedsChanges = app.onboardingForm?.status === 'CHANGES_REQUESTED';
  const totalTasks = app.onboardingTasks.length;
  const doneTasks = app.onboardingTasks.filter((t) => t.status === 'DONE').length;
  const allTasksDone = doneTasks === totalTasks;

  const completedSteps =
    (idDoc?.status === 'VERIFIED' ? 1 : 0) +
    (eduDoc?.status === 'VERIFIED' ? 1 : 0) +
    (formApproved ? 1 : 0) +
    doneTasks;
  const totalSteps = 2 + 1 + totalTasks;
  const completionPercent = Math.round((completedSteps / Math.max(1, totalSteps)) * 100);
  const allComplete = bothDocsVerified && formApproved && allTasksDone;

  const pendingReminders: string[] = [];
  if (!idDoc) pendingReminders.push('Upload your ID proof document (PDF, JPG, or PNG, max 5 MB)');
  else if (idDoc.status === 'REUPLOAD_REQUESTED') {
    pendingReminders.push(
      `Re-upload ID proof${idDoc.reviewNote ? `: ${idDoc.reviewNote}` : ''}`,
    );
  }
  if (!eduDoc) {
    pendingReminders.push(
      'Upload your education certificate (PDF, JPG, or PNG, max 5 MB)',
    );
  } else if (eduDoc.status === 'REUPLOAD_REQUESTED') {
    pendingReminders.push(
      `Re-upload education certificate${eduDoc.reviewNote ? `: ${eduDoc.reviewNote}` : ''}`,
    );
  }
  if (!app.onboardingForm) {
    pendingReminders.push('Complete and submit the employee information form');
  } else if (formNeedsChanges) {
    pendingReminders.push(
      `Update employee info form${app.onboardingForm.reviewNote ? `: ${app.onboardingForm.reviewNote}` : ''}`,
    );
  }
  for (const t of app.onboardingTasks) {
    if (t.status === 'PENDING') {
      pendingReminders.push(`Complete task: ${t.title}`);
    }
  }

  type StepState = 'done' | 'current' | 'action_required' | 'upcoming';
  const stepper: Array<{ key: string; label: string; state: StepState }> = [
    { key: 'offer_accepted', label: 'Offer accepted', state: 'done' },
    {
      key: 'documents',
      label: 'Documents',
      state: bothDocsUploaded ? 'done' : 'current',
    },
    {
      key: 'verification',
      label: 'Verification',
      state: bothDocsVerified
        ? 'done'
        : anyDocNeedsReupload
          ? 'action_required'
          : bothDocsUploaded
            ? 'current'
            : 'upcoming',
    },
    {
      key: 'forms',
      label: 'Forms',
      state:
        formApproved && allTasksDone
          ? 'done'
          : formNeedsChanges
            ? 'action_required'
            : app.onboardingForm || bothDocsVerified
              ? 'current'
              : 'upcoming',
    },
    {
      key: 'welcome',
      label: 'Welcome',
      state: allComplete ? 'done' : 'upcoming',
    },
  ];

  return {
    applicationId: app.id,
    jobTitle: app.job.title,
    department: app.job.department,
    companyName: app.job.company.name,
    offerAcceptedAt: (app.offer?.respondedAt ?? app.statusChangedAt).toISOString(),
    completionPercent,
    allComplete,
    pendingReminders,
    stepper,
    documents: app.onboardingDocs.map((d) => ({
      id: d.id,
      docType: d.docType,
      originalName: d.originalName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      status: d.status,
      reviewNote: d.reviewNote,
      reviewedAt: d.reviewedAt?.toISOString() ?? null,
      createdAt: d.createdAt.toISOString(),
    })),
    form: app.onboardingForm
      ? {
          id: app.onboardingForm.id,
          fullLegalName: app.onboardingForm.fullLegalName,
          phone: app.onboardingForm.phone,
          address: app.onboardingForm.address,
          city: app.onboardingForm.city,
          emergencyContactName: app.onboardingForm.emergencyContactName,
          emergencyContactRelation: app.onboardingForm.emergencyContactRelation,
          emergencyContactPhone: app.onboardingForm.emergencyContactPhone,
          status: app.onboardingForm.status,
          reviewNote: app.onboardingForm.reviewNote,
          reviewedAt: app.onboardingForm.reviewedAt?.toISOString() ?? null,
          updatedAt: app.onboardingForm.updatedAt.toISOString(),
        }
      : null,
    tasks: app.onboardingTasks.map((t) => ({
      id: t.id,
      applicationId: app.id,
      jobTitle: app.job.title,
      companyName: app.job.company.name,
      title: t.title,
      description: t.description,
      dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      status: t.status,
      completedAt: t.completedAt?.toISOString() ?? null,
    })),
  };
}

export async function listCandidateOnboarding(candidateId: string) {
  const [tasks, hiredApps] = await Promise.all([
    prisma.onboardingTask.findMany({
      where: {
        application: { candidateId },
        ownerType: 'CANDIDATE',
      },
      include: {
        application: {
          select: {
            id: true,
            job: { select: { title: true, company: { select: { name: true } } } },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
    }),
    prisma.application.findMany({
      where: { candidateId, status: 'HIRED' },
      include: {
        job: { select: { title: true, department: true, company: { select: { name: true } } } },
        offer: { select: { respondedAt: true } },
        onboardingTasks: {
          where: { ownerType: 'CANDIDATE' },
          orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'asc' }],
        },
        onboardingDocs: { orderBy: { docType: 'asc' } },
        onboardingForm: true,
      },
      orderBy: { statusChangedAt: 'desc' },
    }),
  ]);

  return {
    data: tasks.map((t) => ({
      id: t.id,
      applicationId: t.applicationId,
      jobTitle: t.application.job.title,
      companyName: t.application.job.company.name,
      title: t.title,
      description: t.description,
      dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      status: t.status,
      completedAt: t.completedAt?.toISOString() ?? null,
    })),
    workflows: hiredApps.map(buildOnboardingWorkflowSummary),
  };
}

export async function completeCandidateOnboardingTask(candidateId: string, taskId: string) {
  const task = await prisma.onboardingTask.findFirst({
    where: { id: taskId, application: { candidateId } },
  });
  if (!task) throw notFound('Onboarding task not found');
  if (task.ownerType !== 'CANDIDATE') {
    throw forbidden('Candidates can only complete candidate-assigned tasks');
  }
  if (task.status === 'DONE') return task;

  return prisma.onboardingTask.update({
    where: { id: task.id },
    data: { status: 'DONE', completedAt: new Date() },
  });
}

export async function uploadCandidateOnboardingDocument(
  candidateId: string,
  applicationId: string,
  docType: OnboardingDocumentType,
  file: { originalname: string; mimetype: string; buffer: Buffer },
) {
  if (!UUID_REGEX.test(applicationId)) {
    throw notFound('Onboarding application not found');
  }

  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId, status: 'HIRED' },
    include: {
      job: { select: { title: true } },
      onboardingDocs: { where: { docType } },
    },
  });
  if (!app) {
    throw notFound('Hired application not found');
  }

  const checked = validateOnboardingDocBuffer(
    file.originalname,
    file.mimetype,
    file.buffer,
    MAX_ONBOARDING_DOC_BYTES,
  );
  if (!checked.ok) {
    const code = checked.status === 413 ? 'FILE_TOO_LARGE' : 'UNSUPPORTED_MEDIA_TYPE';
    throw new AppError(checked.status, code, checked.reason);
  }

  const root = getUploadsRoot();
  const storageKey = `onboarding/${crypto.randomUUID()}${checked.extension}`;
  const fullPath = path.join(root, storageKey);
  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

  await fs.promises.writeFile(fullPath, file.buffer);

  const previousDoc = app.onboardingDocs[0];
  const saved = await prisma.onboardingDocument.upsert({
    where: { applicationId_docType: { applicationId: app.id, docType } },
    update: {
      storageKey,
      originalName: file.originalname.slice(0, 255),
      mimeType: checked.mimeType,
      sizeBytes: file.buffer.length,
      sha256,
      status: 'PENDING_REVIEW',
      reviewNote: null,
      reviewedBy: null,
      reviewedAt: null,
    },
    create: {
      applicationId: app.id,
      candidateId,
      docType,
      storageKey,
      originalName: file.originalname.slice(0, 255),
      mimeType: checked.mimeType,
      sizeBytes: file.buffer.length,
      sha256,
      status: 'PENDING_REVIEW',
    },
  });

  if (previousDoc && previousDoc.storageKey !== storageKey) {
    const oldPath = path.resolve(root, previousDoc.storageKey);
    if (oldPath.startsWith(root + path.sep) && fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
  }

  return {
    id: saved.id,
    docType: saved.docType,
    originalName: saved.originalName,
    mimeType: saved.mimeType,
    sizeBytes: saved.sizeBytes,
    status: saved.status,
    reviewNote: saved.reviewNote,
    reviewedAt: null,
    createdAt: saved.createdAt.toISOString(),
  };
}

export async function getCandidateOnboardingDocRecord(candidateId: string, docId: string) {
  if (!UUID_REGEX.test(docId)) throw notFound('Document not found');
  const doc = await prisma.onboardingDocument.findFirst({
    where: { id: docId, candidateId },
  });
  if (!doc) throw notFound('Document not found');

  const root = path.resolve(getUploadsRoot());
  const fullPath = path.resolve(root, doc.storageKey);
  if (!fullPath.startsWith(root + path.sep) || !fs.existsSync(fullPath)) {
    throw notFound('Document file missing');
  }
  return { doc, fullPath };
}

export async function getStaffOnboardingDocRecord(companyId: string | null, docId: string) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(docId)) throw notFound('Document not found');
  const doc = await prisma.onboardingDocument.findFirst({
    where: { id: docId, application: { job: { companyId } } },
  });
  if (!doc) throw notFound('Document not found');

  const root = path.resolve(getUploadsRoot());
  const fullPath = path.resolve(root, doc.storageKey);
  if (!fullPath.startsWith(root + path.sep) || !fs.existsSync(fullPath)) {
    throw notFound('Document file missing');
  }
  return { doc, fullPath };
}

export async function reviewOnboardingDocument(
  companyId: string | null,
  actorId: string,
  docId: string,
  input: { action: 'VERIFY' | 'REQUEST_REUPLOAD'; note?: string },
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(docId)) throw notFound('Document not found');

  const doc = await prisma.onboardingDocument.findFirst({
    where: { id: docId, application: { job: { companyId } } },
    include: {
      application: { select: { id: true, candidateId: true, job: { select: { title: true } } } },
    },
  });
  if (!doc) throw notFound('Document not found');

  const nextStatus = input.action === 'VERIFY' ? 'VERIFIED' : 'REUPLOAD_REQUESTED';
  const cleanNote = input.note?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.onboardingDocument.update({
      where: { id: doc.id },
      data: {
        status: nextStatus,
        reviewNote: cleanNote,
        reviewedBy: actorId,
        reviewedAt: new Date(),
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action:
          input.action === 'VERIFY'
            ? 'ONBOARDING_DOCUMENT_VERIFIED'
            : 'ONBOARDING_DOCUMENT_REUPLOAD_REQUESTED',
        entityType: 'application',
        entityId: doc.applicationId,
        details: { docId: doc.id, docType: doc.docType, note: cleanNote },
      },
    });

    const docLabel = doc.docType === 'ID_PROOF' ? 'ID proof' : 'Education certificate';
    await tx.inAppNotification.create({
      data: {
        userId: doc.candidateId,
        kind: 'SYSTEM',
        title:
          input.action === 'VERIFY'
            ? `${docLabel} verified`
            : `${docLabel} needs re-upload`,
        detail:
          input.action === 'VERIFY'
            ? `${doc.application.job.title}`
            : `${doc.application.job.title}${cleanNote ? ` · ${cleanNote}` : ''}`,
        href: '/candidate/onboarding',
      },
    });

    return updated;
  });
}

export async function upsertCandidateOnboardingForm(
  candidateId: string,
  applicationId: string,
  input: {
    fullLegalName: string;
    phone: string;
    address: string;
    city: string;
    emergencyContactName: string;
    emergencyContactRelation: string;
    emergencyContactPhone: string;
  },
) {
  if (!UUID_REGEX.test(applicationId)) {
    throw notFound('Onboarding application not found');
  }
  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId, status: 'HIRED' },
    select: { id: true },
  });
  if (!app) {
    throw notFound('Hired application not found');
  }

  const saved = await prisma.onboardingFormSubmission.upsert({
    where: { applicationId: app.id },
    update: {
      fullLegalName: input.fullLegalName,
      phone: input.phone,
      address: input.address,
      city: input.city,
      emergencyContactName: input.emergencyContactName,
      emergencyContactRelation: input.emergencyContactRelation,
      emergencyContactPhone: input.emergencyContactPhone,
      status: 'PENDING_REVIEW',
      reviewNote: null,
      reviewedBy: null,
      reviewedAt: null,
    },
    create: {
      applicationId: app.id,
      candidateId,
      fullLegalName: input.fullLegalName,
      phone: input.phone,
      address: input.address,
      city: input.city,
      emergencyContactName: input.emergencyContactName,
      emergencyContactRelation: input.emergencyContactRelation,
      emergencyContactPhone: input.emergencyContactPhone,
      status: 'PENDING_REVIEW',
    },
  });

  return saved;
}

export async function reviewOnboardingForm(
  companyId: string | null,
  actorId: string,
  applicationId: string,
  input: { action: 'APPROVE' | 'REQUEST_CHANGES'; note?: string },
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(applicationId)) throw notFound('Onboarding application not found');

  const form = await prisma.onboardingFormSubmission.findFirst({
    where: { applicationId, application: { job: { companyId } } },
    include: { application: { select: { job: { select: { title: true } } } } },
  });
  if (!form) throw notFound('Employee information form not found');

  const nextStatus = input.action === 'APPROVE' ? 'APPROVED' : 'CHANGES_REQUESTED';
  const cleanNote = input.note?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.onboardingFormSubmission.update({
      where: { id: form.id },
      data: {
        status: nextStatus,
        reviewNote: cleanNote,
        reviewedBy: actorId,
        reviewedAt: new Date(),
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action:
          input.action === 'APPROVE'
            ? 'ONBOARDING_FORM_APPROVED'
            : 'ONBOARDING_FORM_CHANGES_REQUESTED',
        entityType: 'application',
        entityId: applicationId,
        details: { formId: form.id, note: cleanNote },
      },
    });

    await tx.inAppNotification.create({
      data: {
        userId: form.candidateId,
        kind: 'SYSTEM',
        title:
          input.action === 'APPROVE'
            ? 'Employee info form approved'
            : 'Employee info form needs updates',
        detail:
          input.action === 'APPROVE'
            ? form.application.job.title
            : `${form.application.job.title}${cleanNote ? ` · ${cleanNote}` : ''}`,
        href: '/candidate/onboarding',
      },
    });

    return updated;
  });
}

export async function generateCandidateOnboardingCertificatePdf(
  candidateId: string,
  applicationId: string,
) {
  if (!UUID_REGEX.test(applicationId)) throw notFound('Onboarding application not found');

  const app = await prisma.application.findFirst({
    where: { id: applicationId, candidateId, status: 'HIRED' },
    include: {
      candidate: { select: { fullName: true } },
      job: { select: { title: true, department: true, company: { select: { name: true } } } },
      offer: { select: { respondedAt: true } },
      onboardingTasks: { where: { ownerType: 'CANDIDATE' } },
      onboardingDocs: { orderBy: { docType: 'asc' } },
      onboardingForm: true,
    },
  });
  if (!app) throw notFound('Hired application not found');

  const workflow = buildOnboardingWorkflowSummary(app);
  if (!workflow.allComplete) {
    throw conflict(
      'Complete all verification steps, forms, and candidate onboarding tasks before downloading the completion certificate',
    );
  }

  const pdf = await generateOnboardingCertificatePdfBuffer({
    candidateName: app.candidate.fullName,
    companyName: app.job.company.name,
    jobTitle: app.job.title,
    department: app.job.department,
    completedAt: new Date().toLocaleDateString('en-IN'),
    tasksCompleted: app.onboardingTasks.length,
    verifiedDocTypes: app.onboardingDocs.map((d) =>
      d.docType === 'ID_PROOF' ? 'ID proof' : 'Education certificate',
    ),
  });

  return { filename: `onboarding-certificate-${app.id.slice(0, 8)}.pdf`, pdf };
}

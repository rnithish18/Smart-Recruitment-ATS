import { Router } from 'express';
import multer from 'multer';
import {
  acceptOfferSignatureSchema,
  createOfferSchema,
  createOnboardingTaskSchema,
  declineOfferSchema,
  offerTemplateSchema,
  reviewOnboardingDocumentSchema,
  reviewOnboardingFormSchema,
  submitOnboardingFormSchema,
  updateOfferSchema,
  updateOfferTemplateSchema,
  updateOnboardingTaskSchema,
} from '@ats/shared';
import { env } from '../config/env.js';
import * as offerController from '../controllers/offerController.js';
import { requireRole, uploadRateLimiter } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const onboardingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.min(5, env.MAX_UPLOAD_MB) * 1024 * 1024, files: 1 },
});

export const offerRouter = Router();

// Templates
offerRouter.get('/offer-templates', requireRole('HR', 'ADMIN'), offerController.listTemplates);
offerRouter.post(
  '/offer-templates',
  requireRole('HR', 'ADMIN'),
  validateBody(offerTemplateSchema),
  offerController.createTemplate,
);
offerRouter.patch(
  '/offer-templates/:id',
  requireRole('HR', 'ADMIN'),
  validateBody(updateOfferTemplateSchema),
  offerController.updateTemplate,
);
offerRouter.post(
  '/offer-templates/:id/approve',
  requireRole('ADMIN'),
  offerController.approveTemplate,
);

// Staff offers
offerRouter.get('/offers', requireRole('HR', 'ADMIN'), offerController.listOffers);
offerRouter.post(
  '/applications/:id/offers',
  requireRole('HR', 'ADMIN'),
  validateBody(createOfferSchema),
  offerController.createOffer,
);
offerRouter.get('/offers/:id', requireRole('HR', 'ADMIN'), offerController.getOffer);
offerRouter.patch(
  '/offers/:id',
  requireRole('HR', 'ADMIN'),
  validateBody(updateOfferSchema),
  offerController.updateOffer,
);
offerRouter.post('/offers/:id/issue', requireRole('HR', 'ADMIN'), offerController.issueOffer);
offerRouter.get(
  '/offers/:id/pdf',
  requireRole('HR', 'ADMIN'),
  offerController.downloadCompanyOfferPdf,
);

// Candidate offers
offerRouter.get('/me/offers', requireRole('CANDIDATE'), offerController.listMyOffers);
offerRouter.get('/me/offers/:id', requireRole('CANDIDATE'), offerController.getMyOffer);
offerRouter.get(
  '/me/offers/:id/pdf',
  requireRole('CANDIDATE'),
  offerController.downloadMyOfferPdf,
);
offerRouter.post(
  '/me/offers/:id/accept',
  requireRole('CANDIDATE'),
  validateBody(acceptOfferSignatureSchema),
  offerController.acceptMyOffer,
);
offerRouter.post(
  '/me/offers/:id/decline',
  requireRole('CANDIDATE'),
  validateBody(declineOfferSchema),
  offerController.declineMyOffer,
);

// Onboarding
offerRouter.get(
  '/onboarding',
  requireRole('HR', 'ADMIN'),
  offerController.listCompanyOnboarding,
);
offerRouter.get(
  '/applications/:id/onboarding-tasks',
  requireRole('HR', 'ADMIN'),
  offerController.listAppOnboardingTasks,
);
offerRouter.post(
  '/applications/:id/onboarding-tasks',
  requireRole('HR', 'ADMIN'),
  validateBody(createOnboardingTaskSchema),
  offerController.createAppOnboardingTask,
);
offerRouter.patch(
  '/onboarding-tasks/:id',
  requireRole('HR', 'ADMIN'),
  validateBody(updateOnboardingTaskSchema),
  offerController.updateOnboardingTask,
);

offerRouter.get('/me/onboarding', requireRole('CANDIDATE'), offerController.listMyOnboarding);
offerRouter.post(
  '/me/onboarding/:taskId/complete',
  requireRole('CANDIDATE'),
  offerController.completeMyOnboardingTask,
);
offerRouter.post(
  '/me/onboarding/:applicationId/documents/:docType',
  requireRole('CANDIDATE'),
  uploadRateLimiter,
  onboardingUpload.single('file'),
  offerController.uploadMyOnboardingDocument,
);
offerRouter.get(
  '/me/onboarding/documents/:id/file',
  requireRole('CANDIDATE'),
  offerController.downloadMyOnboardingDocument,
);
offerRouter.put(
  '/me/onboarding/:applicationId/form',
  requireRole('CANDIDATE'),
  validateBody(submitOnboardingFormSchema),
  offerController.submitMyOnboardingForm,
);
offerRouter.get(
  '/me/onboarding/:applicationId/certificate.pdf',
  requireRole('CANDIDATE'),
  offerController.downloadMyOnboardingCertificate,
);

offerRouter.get(
  '/onboarding/documents/:id/file',
  requireRole('HR', 'ADMIN'),
  offerController.downloadStaffOnboardingDocument,
);
offerRouter.post(
  '/onboarding/documents/:id/review',
  requireRole('HR', 'ADMIN'),
  validateBody(reviewOnboardingDocumentSchema),
  offerController.reviewStaffOnboardingDocument,
);
offerRouter.post(
  '/onboarding/forms/:applicationId/review',
  requireRole('HR', 'ADMIN'),
  validateBody(reviewOnboardingFormSchema),
  offerController.reviewStaffOnboardingForm,
);

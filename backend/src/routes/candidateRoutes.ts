import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import {
  analyzeResumeSchema,
  candidateCertificationSchema,
  candidateEducationSchema,
  candidateExperienceSchema,
  candidateProfileSchema,
  candidateProjectSchema,
  coverLetterSchema,
  createApplicationMessageSchema,
  createReferralSchema,
  deleteCandidateAccountSchema,
  jobAlertSchema,
  photoVisibilitySchema,
  reportApplicationMessageSchema,
  resumeBuilderSchema,
  submitApplicationSchema,
  updateJobAlertSchema,
  updateResumeSchema,
  withdrawApplicationSchema,
} from '@ats/shared';
import { env } from '../config/env.js';
import * as candidateController from '../controllers/candidateController.js';
import { messageRateLimiter, requireRole, uploadRateLimiter } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 1,
  },
});

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 6 * 1024 * 1024,
    files: 1,
  },
});

const analyzeRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many resume check requests. Try again later.',
    },
  },
});

const practiceRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many practice session updates. Try again later.',
    },
  },
});

export const candidateRouter = Router();

candidateRouter.get('/me/profile', requireRole('CANDIDATE'), candidateController.getProfile);
candidateRouter.put(
  '/me/profile',
  requireRole('CANDIDATE'),
  validateBody(candidateProfileSchema),
  candidateController.updateProfile,
);

candidateRouter.get('/me/photo', requireRole('CANDIDATE'), candidateController.getMyPhoto);
candidateRouter.post(
  '/me/photo',
  requireRole('CANDIDATE'),
  uploadRateLimiter,
  photoUpload.single('file'),
  candidateController.uploadPhoto,
);
candidateRouter.delete('/me/photo', requireRole('CANDIDATE'), candidateController.deletePhoto);
candidateRouter.patch(
  '/me/photo-visibility',
  requireRole('CANDIDATE'),
  validateBody(photoVisibilitySchema),
  candidateController.updatePhotoVisibility,
);

candidateRouter.get('/me/saved-jobs', requireRole('CANDIDATE'), candidateController.listSavedJobs);
candidateRouter.post('/me/saved-jobs/:jobId', requireRole('CANDIDATE'), candidateController.saveJob);
candidateRouter.delete(
  '/me/saved-jobs/:jobId',
  requireRole('CANDIDATE'),
  candidateController.removeSavedJob,
);

candidateRouter.get('/me/resumes', requireRole('CANDIDATE'), candidateController.listResumes);
candidateRouter.post(
  '/me/resumes',
  requireRole('CANDIDATE'),
  uploadRateLimiter,
  upload.single('file'),
  candidateController.uploadResume,
);
candidateRouter.get(
  '/me/resumes/:id/file',
  requireRole('CANDIDATE'),
  candidateController.downloadMyResume,
);
candidateRouter.post(
  '/me/resumes/:id/analysis',
  requireRole('CANDIDATE'),
  analyzeRateLimiter,
  validateBody(analyzeResumeSchema),
  candidateController.analyzeResume,
);
candidateRouter.patch(
  '/me/resumes/:id',
  requireRole('CANDIDATE'),
  validateBody(updateResumeSchema),
  candidateController.updateResume,
);
candidateRouter.delete(
  '/me/resumes/:id',
  requireRole('CANDIDATE'),
  candidateController.deleteResume,
);

candidateRouter.get('/me/data-export', requireRole('CANDIDATE'), candidateController.exportMyDataJson);
candidateRouter.post(
  '/me/delete-account',
  requireRole('CANDIDATE'),
  validateBody(deleteCandidateAccountSchema),
  candidateController.deleteMyAccount,
);

candidateRouter.get('/me/job-alerts', requireRole('CANDIDATE'), candidateController.listJobAlerts);
candidateRouter.post(
  '/me/job-alerts',
  requireRole('CANDIDATE'),
  validateBody(jobAlertSchema),
  candidateController.createJobAlert,
);
candidateRouter.patch(
  '/me/job-alerts/:id',
  requireRole('CANDIDATE'),
  validateBody(updateJobAlertSchema),
  candidateController.updateJobAlert,
);
candidateRouter.delete('/me/job-alerts/:id', requireRole('CANDIDATE'), candidateController.deleteJobAlert);

candidateRouter.get(
  '/me/recommended-jobs',
  requireRole('CANDIDATE'),
  candidateController.getRecommendedJobs,
);
candidateRouter.get(
  '/me/jobs/:jobId/match',
  requireRole('CANDIDATE'),
  candidateController.getJobMatch,
);

candidateRouter.post(
  '/me/jobs/:jobId/application-start',
  requireRole('CANDIDATE'),
  candidateController.startApplication,
);
candidateRouter.post(
  '/me/jobs/:jobId/applications',
  requireRole('CANDIDATE'),
  validateBody(submitApplicationSchema),
  candidateController.submitApplication,
);

candidateRouter.get(
  '/me/applications',
  requireRole('CANDIDATE'),
  candidateController.listMyApplications,
);
candidateRouter.get(
  '/me/applications/:id',
  requireRole('CANDIDATE'),
  candidateController.getMyApplication,
);
candidateRouter.get(
  '/me/applications/:id/pdf',
  requireRole('CANDIDATE'),
  candidateController.downloadMyApplicationPdf,
);
candidateRouter.post(
  '/me/applications/:id/withdraw',
  requireRole('CANDIDATE'),
  validateBody(withdrawApplicationSchema),
  candidateController.withdrawMyApplication,
);

candidateRouter.get('/me/career-dna', requireRole('CANDIDATE'), candidateController.getCareerDna);
candidateRouter.get('/me/career-path', requireRole('CANDIDATE'), candidateController.getCareerPath);
candidateRouter.get('/me/career-roadmap', requireRole('CANDIDATE'), candidateController.getCareerRoadmap);
candidateRouter.get('/me/achievements', requireRole('CANDIDATE'), candidateController.getAchievements);
candidateRouter.post(
  '/me/practice-sessions',
  requireRole('CANDIDATE'),
  practiceRateLimiter,
  candidateController.recordPracticeSession,
);
candidateRouter.get('/me/market-insights', requireRole('CANDIDATE'), candidateController.getMarketInsights);
candidateRouter.get('/me/skill-gaps', requireRole('CANDIDATE'), candidateController.getSkillGaps);
candidateRouter.get('/me/practice-context', requireRole('CANDIDATE'), candidateController.getPracticeContext);
candidateRouter.get(
  '/me/cover-letters/template',
  requireRole('CANDIDATE'),
  candidateController.previewCoverLetter,
);
candidateRouter.get(
  '/me/cover-letters',
  requireRole('CANDIDATE'),
  candidateController.listCoverLetters,
);
candidateRouter.post(
  '/me/cover-letters',
  requireRole('CANDIDATE'),
  validateBody(coverLetterSchema),
  candidateController.createCoverLetter,
);
candidateRouter.patch(
  '/me/cover-letters/:id',
  requireRole('CANDIDATE'),
  validateBody(coverLetterSchema),
  candidateController.updateCoverLetter,
);
candidateRouter.delete(
  '/me/cover-letters/:id',
  requireRole('CANDIDATE'),
  candidateController.deleteCoverLetter,
);
candidateRouter.post(
  '/me/resume-builder/pdf',
  requireRole('CANDIDATE'),
  validateBody(resumeBuilderSchema),
  candidateController.downloadBuiltResumePdf,
);

candidateRouter.get(
  '/me/applications/:id/messages',
  requireRole('CANDIDATE'),
  candidateController.listMyApplicationMessages,
);
candidateRouter.post(
  '/me/applications/:id/messages',
  requireRole('CANDIDATE'),
  messageRateLimiter,
  validateBody(createApplicationMessageSchema),
  candidateController.postMyApplicationMessage,
);
candidateRouter.post(
  '/me/applications/:id/messages/:messageId/report',
  requireRole('CANDIDATE'),
  validateBody(reportApplicationMessageSchema),
  candidateController.reportMyApplicationMessage,
);

candidateRouter.post(
  '/me/educations',
  requireRole('CANDIDATE'),
  validateBody(candidateEducationSchema),
  candidateController.createMyEducation,
);
candidateRouter.patch(
  '/me/educations/:id',
  requireRole('CANDIDATE'),
  validateBody(candidateEducationSchema),
  candidateController.updateMyEducation,
);
candidateRouter.delete('/me/educations/:id', requireRole('CANDIDATE'), candidateController.deleteMyEducation);

candidateRouter.post(
  '/me/experiences',
  requireRole('CANDIDATE'),
  validateBody(candidateExperienceSchema),
  candidateController.createMyExperience,
);
candidateRouter.patch(
  '/me/experiences/:id',
  requireRole('CANDIDATE'),
  validateBody(candidateExperienceSchema),
  candidateController.updateMyExperience,
);
candidateRouter.delete('/me/experiences/:id', requireRole('CANDIDATE'), candidateController.deleteMyExperience);

candidateRouter.post(
  '/me/projects',
  requireRole('CANDIDATE'),
  validateBody(candidateProjectSchema),
  candidateController.createMyProject,
);
candidateRouter.patch(
  '/me/projects/:id',
  requireRole('CANDIDATE'),
  validateBody(candidateProjectSchema),
  candidateController.updateMyProject,
);
candidateRouter.delete('/me/projects/:id', requireRole('CANDIDATE'), candidateController.deleteMyProject);

candidateRouter.post(
  '/me/certifications',
  requireRole('CANDIDATE'),
  validateBody(candidateCertificationSchema),
  candidateController.createMyCertification,
);
candidateRouter.patch(
  '/me/certifications/:id',
  requireRole('CANDIDATE'),
  validateBody(candidateCertificationSchema),
  candidateController.updateMyCertification,
);
candidateRouter.delete('/me/certifications/:id', requireRole('CANDIDATE'), candidateController.deleteMyCertification);

candidateRouter.get('/me/referrals', requireRole('CANDIDATE'), candidateController.listMyReferrals);
candidateRouter.post(
  '/me/referrals',
  requireRole('CANDIDATE'),
  validateBody(createReferralSchema),
  candidateController.createMyReferral,
);
candidateRouter.delete('/me/referrals/:id', requireRole('CANDIDATE'), candidateController.withdrawMyReferral);

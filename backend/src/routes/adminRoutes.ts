import { Router } from 'express';
import {
  companyVerificationSchema,
  createApiKeySchema,
  createStaffUserSchema,
  jobApprovalDecisionSchema,
  runRetentionCleanupSchema,
  updateCompanySchema,
  updateStaffUserSchema,
} from '@ats/shared';
import * as adminController from '../controllers/adminController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const adminRouter = Router();

adminRouter.use('/admin', requireRole('ADMIN'));

adminRouter.get('/admin/users', adminController.listUsers);
adminRouter.post('/admin/users', validateBody(createStaffUserSchema), adminController.createUser);
adminRouter.patch('/admin/users/:id', validateBody(updateStaffUserSchema), adminController.updateUser);

adminRouter.get('/admin/company', adminController.getCompany);
adminRouter.patch('/admin/company', validateBody(updateCompanySchema), adminController.updateCompany);
adminRouter.post(
  '/admin/company/retention-cleanup',
  validateBody(runRetentionCleanupSchema),
  adminController.runRetentionCleanup,
);
adminRouter.patch(
  '/admin/company/verification',
  validateBody(companyVerificationSchema),
  adminController.updateVerification,
);
adminRouter.get('/admin/jobs', adminController.listJobsForApproval);
adminRouter.post(
  '/admin/jobs/:id/approval',
  validateBody(jobApprovalDecisionSchema),
  adminController.decideJobApproval,
);

adminRouter.get('/admin/activity', adminController.listActivity);
adminRouter.get('/admin/activity/export.csv', adminController.exportActivityCsv);
adminRouter.get('/admin/notifications', adminController.listNotifications);
adminRouter.post('/admin/notifications/:id/retry', adminController.retryNotification);

adminRouter.get('/admin/api-keys', adminController.listApiKeys);
adminRouter.post('/admin/api-keys', validateBody(createApiKeySchema), adminController.createApiKey);
adminRouter.post('/admin/api-keys/:id/revoke', adminController.revokeApiKey);

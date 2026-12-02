import { Router } from 'express';
import {
  createStaffUserSchema,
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

adminRouter.get('/admin/activity', adminController.listActivity);
adminRouter.get('/admin/notifications', adminController.listNotifications);
adminRouter.post('/admin/notifications/:id/retry', adminController.retryNotification);

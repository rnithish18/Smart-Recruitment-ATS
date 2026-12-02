import { Router } from 'express';
import * as dashboardController from '../controllers/dashboardController.js';
import { requireRole } from '../middleware/auth.js';

export const dashboardRouter = Router();

dashboardRouter.get('/me/overview', requireRole('CANDIDATE'), dashboardController.candidateOverview);
dashboardRouter.get('/dashboard/hr', requireRole('HR', 'ADMIN'), dashboardController.hrDashboard);
dashboardRouter.get('/admin/overview', requireRole('ADMIN'), dashboardController.adminOverview);

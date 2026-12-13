import { Router } from 'express';
import * as analyticsController from '../controllers/analyticsController.js';
import { requireRole } from '../middleware/auth.js';

export const analyticsRouter = Router();

analyticsRouter.use('/analytics', requireRole('HR', 'ADMIN'));

analyticsRouter.get('/analytics/summary', analyticsController.getSummary);
analyticsRouter.get('/analytics/volume', analyticsController.getVolume);
analyticsRouter.get('/analytics/funnel', analyticsController.getFunnel);
analyticsRouter.get('/analytics/time-to-hire', analyticsController.getTimeToHire);
analyticsRouter.get('/analytics/offers', analyticsController.getOffersAnalytics);
analyticsRouter.get('/analytics/forecast', analyticsController.getForecast);
analyticsRouter.get('/analytics/export.pdf', analyticsController.exportPdf);
analyticsRouter.get('/analytics/export.xlsx', analyticsController.exportXlsx);

import type { RequestHandler } from 'express';
import { ApplicationStatusSchema } from '@ats/shared';
import * as analyticsService from '../services/analyticsService.js';

function parseFilters(req: Parameters<RequestHandler>[0]): analyticsService.AnalyticsFilters {
  const statusParsed = ApplicationStatusSchema.safeParse(req.query.status);
  const rawPeriod = typeof req.query.period === 'string' ? req.query.period : undefined;
  const period: analyticsService.AnalyticsPeriod | undefined =
    rawPeriod === 'this_month' || rawPeriod === 'last_30_days' || rawPeriod === 'last_90_days'
      ? rawPeriod
      : undefined;

  return {
    jobId: typeof req.query.jobId === 'string' && req.query.jobId ? req.query.jobId : undefined,
    dateFrom:
      typeof req.query.dateFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.dateFrom)
        ? req.query.dateFrom
        : undefined,
    dateTo:
      typeof req.query.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.dateTo)
        ? req.query.dateTo
        : undefined,
    status: statusParsed.success ? statusParsed.data : undefined,
    period,
  };
}

export const getSummary: RequestHandler = async (req, res, next) => {
  try {
    const data = await analyticsService.getCompanyAnalytics(
      req.currentUser!.companyId,
      parseFilters(req),
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const getVolume: RequestHandler = async (req, res, next) => {
  try {
    const data = await analyticsService.getCompanyAnalytics(
      req.currentUser!.companyId,
      parseFilters(req),
    );
    res.json({ volumeByWeek: data.volumeByWeek, applicationsTotal: data.applicationsTotal });
  } catch (err) {
    next(err);
  }
};

export const getFunnel: RequestHandler = async (req, res, next) => {
  try {
    const data = await analyticsService.getCompanyAnalytics(
      req.currentUser!.companyId,
      parseFilters(req),
    );
    res.json({ funnel: data.funnel, excludedCount: data.excludedCount });
  } catch (err) {
    next(err);
  }
};

export const getTimeToHire: RequestHandler = async (req, res, next) => {
  try {
    const data = await analyticsService.getCompanyAnalytics(
      req.currentUser!.companyId,
      parseFilters(req),
    );
    res.json({ timeToHire: data.timeToHire, excludedCount: data.excludedCount });
  } catch (err) {
    next(err);
  }
};

export const getOffersAnalytics: RequestHandler = async (req, res, next) => {
  try {
    const data = await analyticsService.getCompanyAnalytics(
      req.currentUser!.companyId,
      parseFilters(req),
    );
    res.json({ offers: data.offers, excludedCount: data.excludedCount });
  } catch (err) {
    next(err);
  }
};

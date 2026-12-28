import type { RequestHandler } from 'express';
import {
  companyVerificationSchema,
  createApiKeySchema,
  createStaffUserSchema,
  jobApprovalDecisionSchema,
  runRetentionCleanupSchema,
  updateCompanySchema,
  updateStaffUserSchema,
} from '@ats/shared';
import * as adminService from '../services/adminService.js';
import { processPendingNotifications } from '../services/notificationWorker.js';
import * as publicApiService from '../services/publicApiService.js';
import { runCompanyRetentionCleanup } from '../services/retentionService.js';

export const listUsers: RequestHandler = async (req, res, next) => {
  try {
    const result = await adminService.listCompanyUsers(req.currentUser!.companyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const createUser: RequestHandler = async (req, res, next) => {
  try {
    const input = createStaffUserSchema.parse(req.body);
    const result = await adminService.createStaffUser(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const updateUser: RequestHandler = async (req, res, next) => {
  try {
    const input = updateStaffUserSchema.parse(req.body);
    const user = await adminService.updateStaffUser(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ user });
  } catch (err) {
    next(err);
  }
};

export const getCompany: RequestHandler = async (req, res, next) => {
  try {
    const company = await adminService.getCompanySettings(req.currentUser!.companyId);
    res.json({ company });
  } catch (err) {
    next(err);
  }
};

export const updateCompany: RequestHandler = async (req, res, next) => {
  try {
    const input = updateCompanySchema.parse(req.body);
    const company = await adminService.updateCompanySettings(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.json({ company });
  } catch (err) {
    next(err);
  }
};

export const runRetentionCleanup: RequestHandler = async (req, res, next) => {
  try {
    const input = runRetentionCleanupSchema.parse(req.body);
    const result = await runCompanyRetentionCleanup(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

function parseActivityQuery(reqQuery: Record<string, unknown>) {
  return {
    actorId: typeof reqQuery.actorId === 'string' ? reqQuery.actorId : undefined,
    action: typeof reqQuery.action === 'string' ? reqQuery.action : undefined,
    entityType: typeof reqQuery.entityType === 'string' ? reqQuery.entityType : undefined,
    dateFrom: typeof reqQuery.dateFrom === 'string' ? reqQuery.dateFrom : undefined,
    dateTo: typeof reqQuery.dateTo === 'string' ? reqQuery.dateTo : undefined,
    page: Number(reqQuery.page ?? 1) || 1,
    pageSize: Number(reqQuery.pageSize ?? 20) || 20,
  };
}

export const listActivity: RequestHandler = async (req, res, next) => {
  try {
    const result = await adminService.listActivityLogs(
      req.currentUser!.companyId,
      parseActivityQuery(req.query as Record<string, unknown>),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const exportActivityCsv: RequestHandler = async (req, res, next) => {
  try {
    const csv = await adminService.exportActivityLogsCsv(
      req.currentUser!.companyId,
      parseActivityQuery(req.query as Record<string, unknown>),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="activity-log-export.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  } catch (err) {
    next(err);
  }
};

export const listNotifications: RequestHandler = async (req, res, next) => {
  try {
    const result = await adminService.listNotifications(req.currentUser!.companyId, {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      page: Number(req.query.page ?? 1) || 1,
      pageSize: Number(req.query.pageSize ?? 20) || 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const retryNotification: RequestHandler = async (req, res, next) => {
  try {
    const notification = await adminService.retryFailedNotification(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    await processPendingNotifications(5);
    res.json({ notification });
  } catch (err) {
    next(err);
  }
};

export const updateVerification: RequestHandler = async (req, res, next) => {
  try {
    const input = companyVerificationSchema.parse(req.body);
    const company = await adminService.updateCompanyVerification(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.json({ company });
  } catch (err) {
    next(err);
  }
};

export const listJobsForApproval: RequestHandler = async (req, res, next) => {
  try {
    const data = await adminService.listAdminJobsForApproval(req.currentUser!.companyId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const decideJobApproval: RequestHandler = async (req, res, next) => {
  try {
    const input = jobApprovalDecisionSchema.parse(req.body);
    const job = await adminService.decideJobApproval(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ job });
  } catch (err) {
    next(err);
  }
};

export const listApiKeys: RequestHandler = async (req, res, next) => {
  try {
    const data = await publicApiService.listCompanyApiKeys(req.currentUser!.companyId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const createApiKey: RequestHandler = async (req, res, next) => {
  try {
    const input = createApiKeySchema.parse(req.body);
    const result = await publicApiService.createCompanyApiKey(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const revokeApiKey: RequestHandler = async (req, res, next) => {
  try {
    const result = await publicApiService.revokeCompanyApiKey(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

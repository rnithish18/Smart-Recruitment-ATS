import type { RequestHandler } from 'express';
import {
  ApplicationStatusSchema,
  bulkApplicationsSchema,
  createApplicationMessageSchema,
  reportApplicationMessageSchema,
  transitionApplicationSchema,
} from '@ats/shared';
import { readStoredFileBuffer } from '../services/fileStorageService.js';
import * as messageService from '../services/messageService.js';
import * as pipelineService from '../services/pipelineService.js';
import * as referralService from '../services/referralService.js';
import { notFound } from '../utils/errors.js';

function parseStaffAppQuery(reqQuery: Record<string, unknown>) {
  const statusParsed = ApplicationStatusSchema.safeParse(reqQuery.status);
  return {
    jobId: typeof reqQuery.jobId === 'string' ? reqQuery.jobId : undefined,
    status: statusParsed.success ? statusParsed.data : undefined,
    includeClosed: reqQuery.includeClosed === 'true',
    q: typeof reqQuery.q === 'string' ? reqQuery.q : undefined,
    tag: typeof reqQuery.tag === 'string' ? reqQuery.tag : undefined,
    dateFrom: typeof reqQuery.dateFrom === 'string' ? reqQuery.dateFrom : undefined,
    dateTo: typeof reqQuery.dateTo === 'string' ? reqQuery.dateTo : undefined,
    sortBy: typeof reqQuery.sortBy === 'string' ? reqQuery.sortBy : undefined,
    sortDir: (reqQuery.sortDir === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc',
    page: Number(reqQuery.page ?? 1) || 1,
    pageSize: Number(reqQuery.pageSize ?? 20) || 20,
  };
}

export const listApplications: RequestHandler = async (req, res, next) => {
  try {
    const result = await pipelineService.listStaffApplications(
      req.currentUser!.companyId,
      parseStaffAppQuery(req.query as Record<string, unknown>),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const exportApplicationsCsv: RequestHandler = async (req, res, next) => {
  try {
    const csv = await pipelineService.exportCompanyApplicationsCsv(
      req.currentUser!.companyId,
      parseStaffAppQuery(req.query as Record<string, unknown>),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="applications-export.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  } catch (err) {
    next(err);
  }
};

export const getApplication: RequestHandler = async (req, res, next) => {
  try {
    const detail = await pipelineService.getStaffApplicationDetail(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json(detail);
  } catch (err) {
    next(err);
  }
};

export const getApplicationHistory: RequestHandler = async (req, res, next) => {
  try {
    const result = await pipelineService.getStaffApplicationHistory(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const downloadApplicationResume: RequestHandler = async (req, res, next) => {
  try {
    const resume = await pipelineService.getStaffApplicationResume(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    const buffer = await readStoredFileBuffer(resume.storageKey);
    if (!buffer) {
      throw notFound('Resume file not found');
    }

    res.setHeader('Content-Type', resume.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${resume.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

export const bulkOperateApplications: RequestHandler = async (req, res, next) => {
  try {
    const input = bulkApplicationsSchema.parse(req.body);
    const result = await pipelineService.bulkOperateCompanyApplications({
      actorId: req.currentUser!.id,
      actorRole: req.currentUser!.role,
      actorCompanyId: req.currentUser!.companyId,
      input,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const transitionApplication: RequestHandler = async (req, res, next) => {
  try {
    const input = transitionApplicationSchema.parse(req.body);
    const application = await pipelineService.transitionApplicationStatus({
      applicationId: String(req.params.id),
      actorId: req.currentUser!.id,
      actorRole: req.currentUser!.role,
      actorCompanyId: req.currentUser!.companyId,
      input,
    });
    res.json({ application });
  } catch (err) {
    next(err);
  }
};

export const listCandidates: RequestHandler = async (req, res, next) => {
  try {
    const result = await pipelineService.searchCompanyCandidates(req.currentUser!.companyId, {
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      page: Number(req.query.page ?? 1) || 1,
      pageSize: Number(req.query.pageSize ?? 20) || 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const exportCandidatesCsv: RequestHandler = async (req, res, next) => {
  try {
    const csv = await pipelineService.exportCompanyCandidatesCsv(req.currentUser!.companyId, {
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="candidates-export.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  } catch (err) {
    next(err);
  }
};

export const compareApplications: RequestHandler = async (req, res, next) => {
  try {
    const raw = typeof req.query.ids === 'string' ? req.query.ids.split(',') : [];
    const data = await pipelineService.compareCompanyApplications(req.currentUser!.companyId, raw);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const getCandidatePhoto: RequestHandler = async (req, res, next) => {
  try {
    const buffer = await pipelineService.getApplicantPhotoForStaff(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

export const listApplicationMessages: RequestHandler = async (req, res, next) => {
  try {
    const data = await messageService.listMessagesForStaff(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const postApplicationMessage: RequestHandler = async (req, res, next) => {
  try {
    const input = createApplicationMessageSchema.parse(req.body);
    const message = await messageService.postMessageForStaff(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input.body,
    );
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
};

export const reportApplicationMessage: RequestHandler = async (req, res, next) => {
  try {
    const input = reportApplicationMessageSchema.parse(req.body);
    const message = await messageService.reportMessageForStaff(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      String(req.params.messageId),
      input.reason,
    );
    res.json({ message });
  } catch (err) {
    next(err);
  }
};

export const listCompanyReferrals: RequestHandler = async (req, res, next) => {
  try {
    const data = await referralService.listCompanyReferrals(req.currentUser!.companyId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

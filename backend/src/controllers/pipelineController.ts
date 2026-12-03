import fs from 'node:fs';
import path from 'node:path';
import type { RequestHandler } from 'express';
import { ApplicationStatusSchema, transitionApplicationSchema } from '@ats/shared';
import * as candidateService from '../services/candidateService.js';
import * as pipelineService from '../services/pipelineService.js';
import { notFound } from '../utils/errors.js';

export const listApplications: RequestHandler = async (req, res, next) => {
  try {
    const statusParsed = ApplicationStatusSchema.safeParse(req.query.status);
    const result = await pipelineService.listStaffApplications(req.currentUser!.companyId, {
      jobId: typeof req.query.jobId === 'string' ? req.query.jobId : undefined,
      status: statusParsed.success ? statusParsed.data : undefined,
      includeClosed: req.query.includeClosed === 'true',
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
      sortBy: typeof req.query.sortBy === 'string' ? req.query.sortBy : undefined,
      sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
      page: Number(req.query.page ?? 1) || 1,
      pageSize: Number(req.query.pageSize ?? 20) || 20,
    });
    res.json(result);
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
    const fullPath = path.join(candidateService.getUploadsRoot(), resume.storageKey);
    if (!fs.existsSync(fullPath)) {
      throw notFound('Resume file not found');
    }

    res.setHeader('Content-Type', resume.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${resume.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    fs.createReadStream(fullPath).pipe(res);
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

export const getCandidatePhoto: RequestHandler = async (req, res, next) => {
  try {
    const fullPath = await pipelineService.getApplicantPhotoForStaff(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    next(err);
  }
};

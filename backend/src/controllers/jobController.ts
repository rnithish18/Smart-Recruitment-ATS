import type { RequestHandler } from 'express';
import {
  EmploymentTypeSchema,
  JobStatusSchema,
  WorkModeSchema,
  createJobSchema,
  csvJobImportCommitSchema,
  csvJobImportPreviewSchema,
  updateJobSchema,
} from '@ats/shared';
import * as jobImportService from '../services/jobImportService.js';
import * as jobService from '../services/jobService.js';
import { buildJobFeedData } from '../services/publicApiService.js';

export const listPublicJobs: RequestHandler = async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const department =
      typeof req.query.department === 'string' ? req.query.department : undefined;
    const location = typeof req.query.location === 'string' ? req.query.location : undefined;
    const wm = WorkModeSchema.safeParse(req.query.workMode);
    const et = EmploymentTypeSchema.safeParse(req.query.employmentType);
    const rawSalaryMin = req.query.salaryMin !== undefined ? Number(req.query.salaryMin) : NaN;
    const rawSalaryMax = req.query.salaryMax !== undefined ? Number(req.query.salaryMax) : NaN;
    const rawExpMin = req.query.expMin !== undefined ? Number(req.query.expMin) : NaN;
    const rawExpMax = req.query.expMax !== undefined ? Number(req.query.expMax) : NaN;
    const sortParam =
      req.query.sort === 'closingSoon' || req.query.sort === 'bestMatch'
        ? req.query.sort
        : 'newest';
    const page = Number(req.query.page ?? 1) || 1;
    const pageSize = Number(req.query.pageSize ?? 20) || 20;

    const result = await jobService.listPublicJobs({
      q,
      department,
      location,
      workMode: wm.success ? wm.data : undefined,
      employmentType: et.success ? et.data : undefined,
      ...(Number.isFinite(rawSalaryMin) && rawSalaryMin >= 0 ? { salaryMin: rawSalaryMin } : {}),
      ...(Number.isFinite(rawSalaryMax) && rawSalaryMax >= 0 ? { salaryMax: rawSalaryMax } : {}),
      ...(Number.isFinite(rawExpMin) && rawExpMin >= 0 ? { expMin: rawExpMin } : {}),
      ...(Number.isFinite(rawExpMax) && rawExpMax >= 0 ? { expMax: rawExpMax } : {}),
      sort: sortParam,
      candidateId: req.currentUser?.role === 'CANDIDATE' ? req.currentUser.id : undefined,
      page,
      pageSize,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getPublicJob: RequestHandler = async (req, res, next) => {
  try {
    const job = await jobService.getPublicJobBySlug(String(req.params.slug));
    res.json({ job });
  } catch (err) {
    next(err);
  }
};

export const listJobs: RequestHandler = async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const statusParsed = JobStatusSchema.safeParse(req.query.status);
    const includeArchived = req.query.includeArchived === 'true';
    const page = Number(req.query.page ?? 1) || 1;
    const pageSize = Number(req.query.pageSize ?? 20) || 20;

    const result = await jobService.listStaffJobs(req.currentUser!.companyId, {
      q,
      status: statusParsed.success ? statusParsed.data : undefined,
      includeArchived,
      page,
      pageSize,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getJob: RequestHandler = async (req, res, next) => {
  try {
    const job = await jobService.getStaffJobById(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json({ job });
  } catch (err) {
    next(err);
  }
};

export const createJob: RequestHandler = async (req, res, next) => {
  try {
    const input = createJobSchema.parse(req.body);
    const job = await jobService.createStaffJob(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json({ job });
  } catch (err) {
    next(err);
  }
};

export const updateJob: RequestHandler = async (req, res, next) => {
  try {
    const input = updateJobSchema.parse(req.body);
    const job = await jobService.updateStaffJob(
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

export const publishJob: RequestHandler = async (req, res, next) => {
  try {
    const job = await jobService.publishStaffJob(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ job });
  } catch (err) {
    next(err);
  }
};

export const closeJob: RequestHandler = async (req, res, next) => {
  try {
    const job = await jobService.closeStaffJob(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ job });
  } catch (err) {
    next(err);
  }
};

export const archiveJob: RequestHandler = async (req, res, next) => {
  try {
    const job = await jobService.archiveStaffJob(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ job });
  } catch (err) {
    next(err);
  }
};

export const submitApproval: RequestHandler = async (req, res, next) => {
  try {
    const job = await jobService.submitJobForApproval(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ job });
  } catch (err) {
    next(err);
  }
};

export const getPublicJobFeedJson: RequestHandler = async (_req, res, next) => {
  try {
    const { jsonFeed } = await buildJobFeedData();
    res.setHeader('Content-Type', 'application/feed+json; charset=utf-8');
    res.json(jsonFeed);
  } catch (err) {
    next(err);
  }
};

export const getPublicJobFeedXml: RequestHandler = async (_req, res, next) => {
  try {
    const { rssXml } = await buildJobFeedData();
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.send(rssXml);
  } catch (err) {
    next(err);
  }
};

export const previewJobCsvImport: RequestHandler = (req, res, next) => {
  try {
    const input = csvJobImportPreviewSchema.parse(req.body);
    const preview = jobImportService.previewJobCsvImport(input.csvText);
    res.json(preview);
  } catch (err) {
    next(err);
  }
};

export const commitJobCsvImport: RequestHandler = async (req, res, next) => {
  try {
    const input = csvJobImportCommitSchema.parse(req.body);
    const result = await jobImportService.commitJobCsvImport(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input.csvText,
      input.skipInvalid,
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

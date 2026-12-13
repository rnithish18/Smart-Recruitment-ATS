import type { RequestHandler } from 'express';
import {
  createAssessmentSchema,
  createReferenceRequestSchema,
  saveTalentPoolEntrySchema,
  submitAssessmentSchema,
  submitReferenceResponseSchema,
  talentPoolOptInSchema,
} from '@ats/shared';
import { z } from 'zod';
import * as assessmentService from '../services/assessmentService.js';
import * as referenceService from '../services/referenceService.js';
import * as talentPoolService from '../services/talentPoolService.js';

const togglePublishSchema = z.object({ isPublished: z.boolean() }).strict();

export const updateMyTalentPoolOptIn: RequestHandler = async (req, res, next) => {
  try {
    const input = talentPoolOptInSchema.parse(req.body);
    const result = await talentPoolService.updateCandidateTalentPoolOptIn(
      req.currentUser!.id,
      input.talentPoolOptIn,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const listCompanyTalentPool: RequestHandler = async (req, res, next) => {
  try {
    const data = await talentPoolService.listCompanyTalentPoolEntries(req.currentUser!.companyId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const discoverOptedInTalentPool: RequestHandler = async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const data = await talentPoolService.listOptedInCandidatesForStaff(
      req.currentUser!.companyId,
      q,
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const saveToTalentPool: RequestHandler = async (req, res, next) => {
  try {
    const input = saveTalentPoolEntrySchema.parse(req.body);
    const entry = await talentPoolService.saveCandidateToTalentPool(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
};

export const removeFromTalentPool: RequestHandler = async (req, res, next) => {
  try {
    const result = await talentPoolService.removeTalentPoolEntry(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const listCompanyAssessments: RequestHandler = async (req, res, next) => {
  try {
    const data = await assessmentService.listCompanyAssessments(req.currentUser!.companyId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const createAssessment: RequestHandler = async (req, res, next) => {
  try {
    const input = createAssessmentSchema.parse(req.body);
    const assessment = await assessmentService.createCompanyAssessment(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json({ assessment });
  } catch (err) {
    next(err);
  }
};

export const toggleAssessmentPublish: RequestHandler = async (req, res, next) => {
  try {
    const input = togglePublishSchema.parse(req.body);
    const assessment = await assessmentService.toggleCompanyAssessmentPublish(
      req.currentUser!.companyId,
      String(req.params.id),
      input.isPublished,
    );
    res.json({ assessment });
  } catch (err) {
    next(err);
  }
};

export const listMyAssessments: RequestHandler = async (req, res, next) => {
  try {
    const data = await assessmentService.listCandidateAssessments(req.currentUser!.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const submitMyAssessment: RequestHandler = async (req, res, next) => {
  try {
    const input = submitAssessmentSchema.parse(req.body);
    const submission = await assessmentService.submitCandidateAssessment(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.status(201).json({ submission });
  } catch (err) {
    next(err);
  }
};

export const listApplicationReferenceRequests: RequestHandler = async (req, res, next) => {
  try {
    const data = await referenceService.listApplicationReferences(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const createApplicationReferenceRequest: RequestHandler = async (req, res, next) => {
  try {
    const input = createReferenceRequestSchema.parse(req.body);
    const result = await referenceService.createReferenceRequest(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const cancelReferenceRequest: RequestHandler = async (req, res, next) => {
  try {
    const result = await referenceService.cancelReferenceRequest(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ request: result });
  } catch (err) {
    next(err);
  }
};

export const getPublicReferencePrompt: RequestHandler = async (req, res, next) => {
  try {
    const reference = await referenceService.getPublicReferencePrompt(String(req.params.token));
    res.json({ reference });
  } catch (err) {
    next(err);
  }
};

export const submitPublicReferenceResponse: RequestHandler = async (req, res, next) => {
  try {
    const input = submitReferenceResponseSchema.parse(req.body);
    const result = await referenceService.submitPublicReferenceResponse(
      String(req.params.token),
      input,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

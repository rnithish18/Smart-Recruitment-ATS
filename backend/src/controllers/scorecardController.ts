import type { RequestHandler } from 'express';
import { putJobRubricSchema, upsertInterviewScorecardSchema } from '@ats/shared';
import * as scorecardService from '../services/scorecardService.js';

export const getJobRubric: RequestHandler = async (req, res, next) => {
  try {
    const rubric = await scorecardService.getJobRubric(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json(rubric);
  } catch (err) {
    next(err);
  }
};

export const putJobRubric: RequestHandler = async (req, res, next) => {
  try {
    const input = putJobRubricSchema.parse(req.body);
    const rubric = await scorecardService.putJobRubric(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json(rubric);
  } catch (err) {
    next(err);
  }
};

export const listApplicationScorecards: RequestHandler = async (req, res, next) => {
  try {
    const result = await scorecardService.listApplicationScorecards(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const exportApplicationScorecardsCsv: RequestHandler = async (req, res, next) => {
  try {
    const csv = await scorecardService.exportApplicationScorecardsCsv(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="interview-scorecards.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(csv);
  } catch (err) {
    next(err);
  }
};

export const listInterviewScorecards: RequestHandler = async (req, res, next) => {
  try {
    const result = await scorecardService.listInterviewScorecards(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const upsertInterviewScorecard: RequestHandler = async (req, res, next) => {
  try {
    const input = upsertInterviewScorecardSchema.parse(req.body);
    const scorecard = await scorecardService.upsertInterviewScorecard(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ scorecard });
  } catch (err) {
    next(err);
  }
};

export const updateScorecardById: RequestHandler = async (req, res, next) => {
  try {
    const input = upsertInterviewScorecardSchema.parse(req.body);
    const scorecard = await scorecardService.updateScorecardById(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.feedbackId),
      input,
    );
    res.json({ scorecard });
  } catch (err) {
    next(err);
  }
};

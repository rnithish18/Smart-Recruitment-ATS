import type { RequestHandler } from 'express';
import {
  InterviewStatusSchema,
  cancelInterviewSchema,
  createInterviewSchema,
  interviewFeedbackSchema,
  rescheduleInterviewSchema,
  shareInterviewSummarySchema,
  updateInterviewChecklistSchema,
} from '@ats/shared';
import * as interviewService from '../services/interviewService.js';

export const listStaff: RequestHandler = async (req, res, next) => {
  try {
    const result = await interviewService.listCompanyStaff(req.currentUser!.companyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const listInterviews: RequestHandler = async (req, res, next) => {
  try {
    const statusParsed = InterviewStatusSchema.safeParse(req.query.status);
    const result = await interviewService.listCompanyInterviews(req.currentUser!.companyId, {
      status: statusParsed.success ? statusParsed.data : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      page: Number(req.query.page ?? 1) || 1,
      pageSize: Number(req.query.pageSize ?? 50) || 50,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getInterview: RequestHandler = async (req, res, next) => {
  try {
    const interview = await interviewService.getCompanyInterview(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json({ interview });
  } catch (err) {
    next(err);
  }
};

export const createInterview: RequestHandler = async (req, res, next) => {
  try {
    const input = createInterviewSchema.parse(req.body);
    const interview = await interviewService.scheduleInterview(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json({ interview });
  } catch (err) {
    next(err);
  }
};

export const updateInterview: RequestHandler = async (req, res, next) => {
  try {
    const input = rescheduleInterviewSchema.parse(req.body);
    const interview = await interviewService.rescheduleInterview(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ interview });
  } catch (err) {
    next(err);
  }
};

export const cancelInterview: RequestHandler = async (req, res, next) => {
  try {
    const input = cancelInterviewSchema.parse(req.body);
    const interview = await interviewService.cancelInterview(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input.reason,
    );
    res.json({ interview });
  } catch (err) {
    next(err);
  }
};

export const completeInterview: RequestHandler = async (req, res, next) => {
  try {
    const interview = await interviewService.completeInterview(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ interview });
  } catch (err) {
    next(err);
  }
};

export const submitFeedback: RequestHandler = async (req, res, next) => {
  try {
    const input = interviewFeedbackSchema.parse(req.body);
    const feedback = await interviewService.submitInterviewFeedback(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.status(201).json({ feedback });
  } catch (err) {
    next(err);
  }
};

export const updateSharedSummary: RequestHandler = async (req, res, next) => {
  try {
    const input = shareInterviewSummarySchema.parse(req.body);
    const interview = await interviewService.updateInterviewSharedSummary(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ interview });
  } catch (err) {
    next(err);
  }
};

export const listMyInterviews: RequestHandler = async (req, res, next) => {
  try {
    const result = await interviewService.listCandidateInterviews(req.currentUser!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const updateMyChecklist: RequestHandler = async (req, res, next) => {
  try {
    const input = updateInterviewChecklistSchema.parse(req.body);
    const checklist = await interviewService.updateCandidateInterviewChecklist(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ checklist });
  } catch (err) {
    next(err);
  }
};

export const downloadMyInterviewIcs: RequestHandler = async (req, res, next) => {
  try {
    const ics = await interviewService.getCandidateInterviewIcs(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${ics.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(ics.content);
  } catch (err) {
    next(err);
  }
};

export const downloadStaffInterviewIcs: RequestHandler = async (req, res, next) => {
  try {
    const ics = await interviewService.getStaffInterviewIcs(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${ics.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(ics.content);
  } catch (err) {
    next(err);
  }
};

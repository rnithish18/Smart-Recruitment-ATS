import type { RequestHandler } from 'express';
import {
  chooseInterviewSlotSchema,
  createInterviewSlotBatchSchema,
  requestNewInterviewSlotsSchema,
} from '@ats/shared';
import * as interviewSlotService from '../services/interviewSlotService.js';

export const listCompanySlotBatches: RequestHandler = async (req, res, next) => {
  try {
    const result = await interviewSlotService.listCompanySlotBatches(req.currentUser!.companyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const proposeInterviewSlots: RequestHandler = async (req, res, next) => {
  try {
    const input = createInterviewSlotBatchSchema.parse(req.body);
    const batch = await interviewSlotService.proposeInterviewSlots(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json({ batch });
  } catch (err) {
    next(err);
  }
};

export const cancelInterviewSlotBatch: RequestHandler = async (req, res, next) => {
  try {
    const result = await interviewSlotService.cancelInterviewSlotBatch(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.batchId),
    );
    res.json({ batch: result });
  } catch (err) {
    next(err);
  }
};

export const listCandidateSlotBatches: RequestHandler = async (req, res, next) => {
  try {
    const result = await interviewSlotService.listCandidateSlotBatches(req.currentUser!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const chooseCandidateInterviewSlot: RequestHandler = async (req, res, next) => {
  try {
    const input = chooseInterviewSlotSchema.parse(req.body);
    const result = await interviewSlotService.chooseCandidateInterviewSlot(
      req.currentUser!.id,
      String(req.params.batchId),
      input,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const requestNewCandidateInterviewSlots: RequestHandler = async (req, res, next) => {
  try {
    const input = requestNewInterviewSlotsSchema.parse(req.body);
    const result = await interviewSlotService.requestNewCandidateInterviewSlots(
      req.currentUser!.id,
      String(req.params.batchId),
      input,
    );
    res.json({ batch: result });
  } catch (err) {
    next(err);
  }
};

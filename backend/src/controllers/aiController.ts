import type { RequestHandler } from 'express';
import {
  aiCoverLetterDraftSchema,
  aiJobDescriptionDraftSchema,
  aiMockInterviewSchema,
  aiResumeSuggestionsSchema,
} from '@ats/shared';
import * as aiAssistService from '../services/aiAssistService.js';

export const resumeSuggestions: RequestHandler = async (req, res, next) => {
  try {
    const input = aiResumeSuggestionsSchema.parse(req.body);
    const result = await aiAssistService.generateResumeSuggestions(req.currentUser!.id, input);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const coverLetterDraft: RequestHandler = async (req, res, next) => {
  try {
    const input = aiCoverLetterDraftSchema.parse(req.body);
    const result = await aiAssistService.generateCoverLetterDraft(req.currentUser!.id, input);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const mockInterviewQuestions: RequestHandler = async (req, res, next) => {
  try {
    const input = aiMockInterviewSchema.parse(req.body);
    const result = await aiAssistService.generateMockInterviewQuestions(req.currentUser!.id, input);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const hrJobDescriptionDraft: RequestHandler = async (req, res, next) => {
  try {
    const input = aiJobDescriptionDraftSchema.parse(req.body);
    const result = await aiAssistService.generateHrJobDescriptionDraft(
      req.currentUser!.companyId,
      input,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

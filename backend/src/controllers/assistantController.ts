import type { RequestHandler } from 'express';
import { assistantPromptSchema } from '@ats/shared';
import * as assistantService from '../services/assistantService.js';

export const listMessages: RequestHandler = async (req, res, next) => {
  try {
    const messages = await assistantService.listAssistantMessages(req.currentUser!.id);
    res.json({ data: messages });
  } catch (err) {
    next(err);
  }
};

export const postMessage: RequestHandler = async (req, res, next) => {
  try {
    const input = assistantPromptSchema.parse(req.body);
    const result = await assistantService.sendAssistantMessage(req.currentUser!.id, input);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const deleteMessages: RequestHandler = async (req, res, next) => {
  try {
    const deletedCount = await assistantService.deleteAllAssistantMessages(req.currentUser!.id);
    res.json({ deletedCount });
  } catch (err) {
    next(err);
  }
};

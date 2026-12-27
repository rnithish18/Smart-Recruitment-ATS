import type { RequestHandler } from 'express';
import {
  createMessageTemplateSchema,
  previewApplicationMessageTemplateSchema,
  updateMessageTemplateSchema,
} from '@ats/shared';
import * as messageTemplateService from '../services/messageTemplateService.js';

export const listTemplates: RequestHandler = async (req, res, next) => {
  try {
    const result = await messageTemplateService.listMessageTemplates(
      req.currentUser!.companyId,
      req.currentUser!.id,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const createTemplate: RequestHandler = async (req, res, next) => {
  try {
    const input = createMessageTemplateSchema.parse(req.body);
    const result = await messageTemplateService.createMessageTemplate(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const updateTemplate: RequestHandler = async (req, res, next) => {
  try {
    const input = updateMessageTemplateSchema.parse(req.body);
    const result = await messageTemplateService.updateMessageTemplate(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const deleteTemplate: RequestHandler = async (req, res, next) => {
  try {
    const result = await messageTemplateService.deleteMessageTemplate(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const previewForApplication: RequestHandler = async (req, res, next) => {
  try {
    const input = previewApplicationMessageTemplateSchema.parse(req.body);
    const result = await messageTemplateService.previewApplicationMessageTemplate(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

import { Router } from 'express';
import {
  createMessageTemplateSchema,
  previewApplicationMessageTemplateSchema,
  updateMessageTemplateSchema,
} from '@ats/shared';
import * as messageTemplateController from '../controllers/messageTemplateController.js';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const messageTemplateRouter = Router();

messageTemplateRouter.get(
  '/message-templates',
  requireRole('HR', 'ADMIN'),
  messageTemplateController.listTemplates,
);

messageTemplateRouter.post(
  '/message-templates',
  requireRole('HR', 'ADMIN'),
  validateBody(createMessageTemplateSchema),
  messageTemplateController.createTemplate,
);

messageTemplateRouter.patch(
  '/message-templates/:id',
  requireRole('HR', 'ADMIN'),
  validateBody(updateMessageTemplateSchema),
  messageTemplateController.updateTemplate,
);

messageTemplateRouter.delete(
  '/message-templates/:id',
  requireRole('HR', 'ADMIN'),
  messageTemplateController.deleteTemplate,
);

messageTemplateRouter.post(
  '/applications/:id/message-templates/preview',
  requireRole('HR', 'ADMIN'),
  validateBody(previewApplicationMessageTemplateSchema),
  messageTemplateController.previewForApplication,
);

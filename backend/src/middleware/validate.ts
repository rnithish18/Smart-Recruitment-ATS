import type { RequestHandler } from 'express';
import { z } from 'zod';
import { badRequest } from '../utils/errors.js';

export function flattenZodError(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  const flat = z.flattenError(error);
  for (const [key, messages] of Object.entries(flat.fieldErrors)) {
    const msgList = messages as string[] | undefined;
    if (msgList && msgList.length > 0 && msgList[0]) {
      fields[key] = msgList[0];
    }
  }
  if (flat.formErrors.length > 0 && flat.formErrors[0]) {
    fields._form = flat.formErrors[0];
  }
  return fields;
}

export function validateBody<T>(schema: z.ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(badRequest('Invalid input', flattenZodError(result.error)));
    }
    req.body = result.data;
    next();
  };
}

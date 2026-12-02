import type { RequestHandler } from 'express';
import type { ZodSchema } from 'zod';
import { badRequest } from '../utils/errors.js';

export function validateBody<T>(schema: ZodSchema<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const fields: Record<string, string> = {};
      const flat = result.error.flatten();
      for (const [key, messages] of Object.entries(flat.fieldErrors)) {
        const msgList = messages as string[] | undefined;
        if (msgList && msgList.length > 0 && msgList[0]) {
          fields[key] = msgList[0];
        }
      }
      if (flat.formErrors.length > 0 && flat.formErrors[0]) {
        fields._form = flat.formErrors[0];
      }
      return next(badRequest('Invalid input', fields));
    }
    req.body = result.data;
    next();
  };
}

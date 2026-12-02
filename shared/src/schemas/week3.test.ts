import { describe, expect, it } from 'vitest';
import { offerTemplateSchema } from './week3.js';

describe('Offer template placeholder validation', () => {
  it('accepts allowlisted placeholders', () => {
    const res = offerTemplateSchema.safeParse({
      name: 'Standard Offer',
      body: 'Hello {{candidate_name}}, welcome to {{company_name}} as {{job_title}} for {{currency}} {{salary}} starting {{start_date}} ({{offer_date}}).',
    });
    expect(res.success).toBe(true);
  });

  it('rejects unknown placeholders', () => {
    const res = offerTemplateSchema.safeParse({
      name: 'Bad Offer',
      body: 'Hello {{candidate_name}}, your secret is {{secret_token}} and more text here.',
    });
    expect(res.success).toBe(false);
  });

  it('rejects template code expressions', () => {
    const res = offerTemplateSchema.safeParse({
      name: 'Injection Offer',
      body: 'Hello {{candidate_name}}, ${process.env.SESSION_SECRET} extra characters.',
    });
    expect(res.success).toBe(false);
  });
});

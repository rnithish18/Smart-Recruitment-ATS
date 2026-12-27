import { describe, expect, it } from 'vitest';
import {
  analyzeTemplatePlaceholders,
  createMessageTemplateSchema,
  escapeTemplateValue,
  MAX_MESSAGE_TEMPLATE_BODY_LENGTH,
  MAX_MESSAGE_TEMPLATE_NAME_LENGTH,
  MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH,
  renderMessageTemplate,
  STARTER_MESSAGE_TEMPLATES,
  updateMessageTemplateSchema,
} from './messageTemplates.js';

describe('Message templates schemas and safe rendering', () => {
  it('validates starter templates contain no AI, score, or ranking language and fit length caps', () => {
    expect(STARTER_MESSAGE_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    for (const tpl of STARTER_MESSAGE_TEMPLATES) {
      expect(createMessageTemplateSchema.safeParse(tpl).success).toBe(true);
      expect(`${tpl.name} ${tpl.subject} ${tpl.body}`).not.toMatch(/\bAI\b/);
      expect(`${tpl.name} ${tpl.subject} ${tpl.body}`).not.toContain('!');
      expect(`${tpl.name} ${tpl.subject} ${tpl.body}`).not.toMatch(
        /\b(score|percent|percentile|rank|ranking|top\s+\d)\b/i,
      );
    }
  });

  it('rejects oversized name, subject, body, multi-line subject, empty updates, and code injection tokens', () => {
    expect(
      createMessageTemplateSchema.safeParse({
        name: 'A',
        subject: 'Sub',
        body: 'Valid body text',
      }).success,
    ).toBe(false);

    expect(
      createMessageTemplateSchema.safeParse({
        name: 'n'.repeat(MAX_MESSAGE_TEMPLATE_NAME_LENGTH + 1),
        subject: 'Valid subject',
        body: 'Valid body text',
      }).success,
    ).toBe(false);

    expect(
      createMessageTemplateSchema.safeParse({
        name: 'Valid template',
        subject: 's'.repeat(MAX_MESSAGE_TEMPLATE_SUBJECT_LENGTH + 1),
        body: 'Valid body text',
      }).success,
    ).toBe(false);

    expect(
      createMessageTemplateSchema.safeParse({
        name: 'Valid template',
        subject: 'Line 1\nLine 2',
        body: 'Valid body text',
      }).success,
    ).toBe(false);

    expect(
      createMessageTemplateSchema.safeParse({
        name: 'Valid template',
        subject: 'Valid subject',
        body: 'b'.repeat(MAX_MESSAGE_TEMPLATE_BODY_LENGTH + 1),
      }).success,
    ).toBe(false);

    expect(
      createMessageTemplateSchema.safeParse({
        name: 'Injection attempt',
        subject: 'Hello ${process.env.SECRET}',
        body: 'Body text here',
      }).success,
    ).toBe(false);

    expect(
      createMessageTemplateSchema.safeParse({
        name: 'Handlebars attempt',
        subject: 'Hello {{candidate_name}}',
        body: 'Body text here',
      }).success,
    ).toBe(false);

    expect(updateMessageTemplateSchema.safeParse({}).success).toBe(false);
    expect(
      createMessageTemplateSchema.safeParse({
        name: 'Valid',
        subject: 'Valid subject',
        body: 'Valid message body',
        extraField: true,
      }).success,
    ).toBe(false);
  });

  it('escapes HTML/markup and curly braces inside candidate values and never re-expands nested tokens', () => {
    const escaped = escapeTemplateValue('<script>alert("xss")</script> & {company_name}');
    expect(escaped).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#123;company_name&#125;',
    );

    const rendered = renderMessageTemplate(
      {
        subject: 'Interview for {job_title}',
        body: 'Hello {candidate_name}, welcome to {company_name}. Slot: {interview_time}.',
      },
      {
        candidate_name: 'Asha <img src=x onerror="alert(1)"> {company_name}',
        job_title: 'Backend & API Engineer',
        company_name: 'Tidewell Labs',
        interview_time: '27 Dec 2026, 11:00 IST',
      },
    );

    expect(rendered.unknownPlaceholders).toEqual([]);
    expect(rendered.missingPlaceholders).toEqual([]);
    expect(rendered.warnings).toEqual([]);
    expect(rendered.renderedBody).not.toContain('<img');
    expect(rendered.renderedBody).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(rendered.renderedBody).toContain('&#123;company_name&#125;');
    expect(rendered.renderedBody).toContain('27 Dec 2026, 11:00 IST');
    expect(rendered.renderedSubject).toBe('Interview for Backend &amp; API Engineer');
    expect(rendered.chatDraft).toContain(rendered.renderedSubject);
    expect(rendered.chatDraft).toContain(rendered.renderedBody);
    expect(rendered.stageNoteDraft.length).toBeLessThanOrEqual(1000);
  });

  it('warns on unknown, missing, and unmatched placeholders and never leaves raw braces in output', () => {
    const analysis = analyzeTemplatePlaceholders(
      'Update for {candidate_name} {unknown_tag',
      'Next step: {unknown_field} at {interview_time}.',
    );
    expect(analysis.unknownPlaceholders).toEqual(['unknown_field']);
    expect(analysis.hasUnmatchedBraces).toBe(true);

    const rendered = renderMessageTemplate(
      {
        subject: 'Update for {candidate_name} {unclosed',
        body: 'Hello {candidate_name}, field {unknown_field}, time {interview_time}.',
      },
      {
        candidate_name: 'Vikram Kulkarni',
        interview_time: null,
      },
    );

    expect(rendered.unknownPlaceholders).toEqual(['unknown_field']);
    expect(rendered.missingPlaceholders).toEqual(['interview_time']);
    expect(rendered.hasUnmatchedBraces).toBe(true);
    expect(rendered.warnings.map((w) => w.code)).toEqual([
      'UNKNOWN_PLACEHOLDER',
      'MISSING_VALUE',
      'MALFORMED_BRACES',
    ]);

    for (const field of [
      rendered.renderedSubject,
      rendered.renderedBody,
      rendered.chatDraft,
      rendered.stageNoteDraft,
    ]) {
      expect(field).not.toContain('{');
      expect(field).not.toContain('}');
    }
  });
});

import { z } from 'zod';

export interface AssistantActionLink {
  label: string;
  to: string;
}

export interface AssistantMessageDto {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  actions: AssistantActionLink[];
  isAiGenerated?: boolean;
  aiDisclaimer?: string | null;
  createdAt: string;
}

export const SUGGESTED_ASSISTANT_PROMPTS: readonly string[] = [
  'What is my application status?',
  'Which jobs match my skills best?',
  'What skills am I missing?',
  'Where am I on onboarding?',
  'Prepare for my interview',
];

export const assistantPromptSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, 'Enter a question for the Career assistant')
      .max(500, 'Question must be at most 500 characters'),
    jobId: z.string().uuid('Invalid job identifier').optional(),
    applicationId: z.string().uuid('Invalid application identifier').optional(),
    useAi: z.boolean().optional(),
    aiConsent: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.useAi && val.aiConsent !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['aiConsent'],
        message: 'Explicit user consent is required to use the AI model',
      });
    }
  });

export type AssistantPromptInput = z.infer<typeof assistantPromptSchema>;

const ALLOWED_CANDIDATE_ROUTE_PATTERNS: readonly RegExp[] = [
  /^\/jobs$/,
  /^\/jobs\/[a-z0-9-]+$/i,
  /^\/candidate$/,
  /^\/candidate\/profile(?:#[a-z0-9-]+)?$/i,
  /^\/candidate\/saved-jobs$/,
  /^\/candidate\/applications$/,
  /^\/candidate\/applications\/[0-9a-f-]{36}$/i,
  /^\/candidate\/interviews$/,
  /^\/candidate\/offers\/[0-9a-f-]{36}$/i,
  /^\/candidate\/onboarding$/,
  /^\/candidate\/career(?:\?tab=[a-z-]+)?$/i,
  /^\/candidate\/practice(?:\?jobId=[0-9a-f-]{36})?$/i,
];

/**
 * Verifies an assistant navigation route strictly matches our candidate-safe internal whitelist.
 */
export function isWhitelistedCandidateRoute(to: string): boolean {
  const trimmed = to.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return false;
  }
  return ALLOWED_CANDIDATE_ROUTE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Filters assistant action links to strictly safe, whitelisted candidate routes.
 */
export function sanitizeAssistantActions(actions: AssistantActionLink[]): AssistantActionLink[] {
  const seen = new Set<string>();
  const safe: AssistantActionLink[] = [];
  for (const action of actions) {
    const label = action.label.trim().slice(0, 60);
    const to = action.to.trim();
    if (!label || !isWhitelistedCandidateRoute(to) || seen.has(to)) continue;
    seen.add(to);
    safe.push({ label, to });
    if (safe.length >= 4) break;
  }
  return safe;
}

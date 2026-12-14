import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}

const KNOWN_DEV_SESSION_SECRETS = new Set([
  'replace-with-at-least-32-character-random-secret',
  'ci-session-secret-must-be-at-least-32-chars-long',
  'dev-session-secret-change-in-production-now',
]);

export function isInsecureSessionSecret(secret: string): boolean {
  const normalized = secret.trim().toLowerCase();
  if (normalized.length < 32) return true;
  if (KNOWN_DEV_SESSION_SECRETS.has(normalized)) return true;
  if (/^(.)\1+$/.test(normalized)) return true;
  if (
    normalized.includes('replace-with') ||
    normalized.includes('change_me') ||
    normalized.includes('changeme') ||
    normalized.includes('dev-secret') ||
    normalized.includes('default-secret')
  ) {
    return true;
  }
  return false;
}

const booleanStringSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0', ''])])
  .optional()
  .transform((val) => val === true || val === 'true' || val === '1');

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  TEST_DATABASE_URL: z.string().optional(),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  PUBLIC_URL: z.string().url('PUBLIC_URL must be a valid URL').optional(),
  APP_URL: z.string().url('APP_URL must be a valid URL').default('http://localhost:5173'),
  ALLOWED_ORIGINS: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(3001),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).optional(),
  UPLOAD_DRIVER: z.enum(['local', 'database']).default('local'),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().max(25).optional(),
  MAIL_MODE: z.enum(['smtp', 'simulated']).default('simulated'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_SECURE: booleanStringSchema,
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().email().default('no-reply@tidewell-ats.local'),
  DATA_RETENTION_DAYS: z.coerce.number().int().min(30).max(3650).default(365),
  PRIVACY_CONTACT_EMAIL: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().email().default('privacy@tidewell-ats.local'),
  ),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_CALLBACK_URL: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().url('GOOGLE_CALLBACK_URL must be a valid URL').optional(),
  ),
  SOCKET_PUBLIC_URL: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().url('SOCKET_PUBLIC_URL must be a valid URL').optional(),
  ),
  DEMO_MODE: booleanStringSchema,
  AI_PROVIDER: z.enum(['none', 'openai', 'gemini']).default('none'),
  AI_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().optional().default(''),
  AI_BASE_URL: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().url('AI_BASE_URL must be a valid URL').optional(),
  ),
});

export type AppEnv = ReturnType<typeof parseEnv>;

export function parseEnv(rawInput: Record<string, string | undefined>) {
  const parsed = rawEnvSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid environment configuration: ${JSON.stringify(fieldErrors)}`);
  }

  const data = parsed.data;
  if (data.NODE_ENV === 'production' && isInsecureSessionSecret(data.SESSION_SECRET)) {
    throw new Error(
      'Invalid environment configuration: SESSION_SECRET must not be a dev/placeholder default in production',
    );
  }

  const publicUrl = (data.PUBLIC_URL ?? data.APP_URL).replace(/\/+$/, '');
  const rawOrigins = data.ALLOWED_ORIGINS
    ? data.ALLOWED_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [publicUrl];

  const allowedOrigins = rawOrigins.map((entry) => {
    try {
      return new URL(entry).origin;
    } catch {
      throw new Error(`Invalid ALLOWED_ORIGINS entry: "${entry}"`);
    }
  });

  const trustProxy = data.TRUST_PROXY ?? (data.NODE_ENV === 'production' ? 2 : 1);
  const maxUploadMb = data.MAX_UPLOAD_MB ?? (data.NODE_ENV === 'production' ? 4 : 5);
  const googleAuthEnabled = Boolean(
    data.GOOGLE_CLIENT_ID.trim() && data.GOOGLE_CLIENT_SECRET.trim(),
  );
  const googleCallbackUrl = (
    data.GOOGLE_CALLBACK_URL ?? `${publicUrl}/api/auth/google/callback`
  ).replace(/\/+$/, '');
  const rawSocketUrl =
    data.SOCKET_PUBLIC_URL ??
    (typeof rawInput.RENDER_EXTERNAL_URL === 'string' && rawInput.RENDER_EXTERNAL_URL.trim()
      ? rawInput.RENDER_EXTERNAL_URL.trim()
      : '');
  const socketUrl = rawSocketUrl.replace(/\/+$/, '');

  const aiApiKey = data.AI_API_KEY.trim();
  const aiEnabled = data.AI_PROVIDER !== 'none' && Boolean(aiApiKey);
  const aiProvider = aiEnabled ? data.AI_PROVIDER : ('none' as const);

  return {
    ...data,
    PUBLIC_URL: publicUrl,
    APP_URL: publicUrl,
    ALLOWED_ORIGINS: allowedOrigins,
    TRUST_PROXY: trustProxy,
    MAX_UPLOAD_MB: maxUploadMb,
    GOOGLE_AUTH_ENABLED: googleAuthEnabled,
    GOOGLE_CALLBACK_URL: googleCallbackUrl,
    SOCKET_PUBLIC_URL: socketUrl,
    AI_PROVIDER: aiProvider,
    AI_API_KEY: aiApiKey,
    AI_MODEL: data.AI_MODEL.trim(),
    AI_BASE_URL: data.AI_BASE_URL?.trim() ?? '',
    AI_ENABLED: aiEnabled,
  };
}

let resolvedEnv: AppEnv;
try {
  resolvedEnv = parseEnv(process.env);
} catch (err) {
  console.error(err instanceof Error ? err.message : 'Invalid environment configuration');
  process.exit(1);
}

export const env = resolvedEnv;

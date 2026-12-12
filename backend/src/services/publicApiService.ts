import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import type { ApiKeyScope, CreateApiKeyInput } from '@ats/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { forbidden, notFound, unauthorized } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function listCompanyApiKeys(companyId: string | null) {
  if (!companyId) throw forbidden();
  const keys = await prisma.apiKey.findMany({
    where: { companyId },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      scopes: true,
      rateLimitPerMin: true,
      lastUsedAt: true,
      revokedAt: true,
      expiresAt: true,
      createdAt: true,
      creator: { select: { fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return keys.map((k) => ({
    id: k.id,
    name: k.name,
    keyPrefix: k.keyPrefix,
    scopes: k.scopes as ApiKeyScope[],
    rateLimitPerMin: k.rateLimitPerMin,
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    revokedAt: k.revokedAt?.toISOString() ?? null,
    expiresAt: k.expiresAt?.toISOString() ?? null,
    createdAt: k.createdAt.toISOString(),
    createdByName: k.creator.fullName,
  }));
}

export async function createCompanyApiKey(
  companyId: string | null,
  actorId: string,
  input: CreateApiKeyInput,
) {
  if (!companyId) throw forbidden();

  const secretSuffix = crypto.randomBytes(24).toString('hex');
  const rawKey = `ats_pk_${secretSuffix}`;
  const keyPrefix = rawKey.slice(0, 15);
  const keyHash = hashApiKey(rawKey);
  const uniqueScopes = Array.from(new Set(input.scopes));
  const expiresAt =
    typeof input.expiresInDays === 'number'
      ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.apiKey.create({
      data: {
        companyId,
        createdBy: actorId,
        name: input.name.trim(),
        keyPrefix,
        keyHash,
        scopes: uniqueScopes,
        rateLimitPerMin: input.rateLimitPerMin,
        expiresAt,
      },
    });

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'API_KEY_CREATED',
        entityType: 'api_key',
        entityId: row.id,
        details: { name: row.name, keyPrefix: row.keyPrefix, scopes: uniqueScopes },
      },
    });

    return row;
  });

  // Raw API key is returned once upon creation and never persisted or printed
  return {
    apiKey: {
      id: created.id,
      name: created.name,
      keyPrefix: created.keyPrefix,
      scopes: created.scopes as ApiKeyScope[],
      rateLimitPerMin: created.rateLimitPerMin,
      lastUsedAt: null,
      revokedAt: null,
      expiresAt: created.expiresAt?.toISOString() ?? null,
      createdAt: created.createdAt.toISOString(),
    },
    rawKey,
  };
}

export async function revokeCompanyApiKey(
  companyId: string | null,
  actorId: string,
  keyId: string,
) {
  if (!companyId) throw forbidden();
  if (!UUID_REGEX.test(keyId)) throw notFound('API key not found');

  const existing = await prisma.apiKey.findFirst({ where: { id: keyId, companyId } });
  if (!existing) throw notFound('API key not found');

  const updated = existing.revokedAt
    ? existing
    : await prisma.$transaction(async (tx) => {
        const row = await tx.apiKey.update({
          where: { id: existing.id },
          data: { revokedAt: new Date() },
        });
        await tx.activityLog.create({
          data: {
            companyId,
            actorId,
            action: 'API_KEY_REVOKED',
            entityType: 'api_key',
            entityId: row.id,
            details: { name: row.name, keyPrefix: row.keyPrefix },
          },
        });
        return row;
      });

  return {
    id: updated.id,
    revokedAt: updated.revokedAt?.toISOString() ?? null,
  };
}

declare module 'express-serve-static-core' {
  interface Request {
    publicApiKey?: {
      id: string;
      companyId: string;
      scopes: string[];
      rateLimitPerMin: number;
    };
  }
}

const keyRateBuckets = new Map<string, number[]>();

export function resetPublicApiRateLimits(): void {
  keyRateBuckets.clear();
}

function checkKeyRateLimit(keyId: string, limitPerMin: number, nowMs = Date.now()) {
  const cutoff = nowMs - 60_000;
  const timestamps = (keyRateBuckets.get(keyId) ?? []).filter((ts) => ts > cutoff);
  if (timestamps.length >= limitPerMin) {
    keyRateBuckets.set(keyId, timestamps);
    const oldest = timestamps[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + 60_000 - nowMs) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }
  timestamps.push(nowMs);
  keyRateBuckets.set(keyId, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, limitPerMin - timestamps.length),
    retryAfterSec: 0,
  };
}

function extractRawApiKey(req: Parameters<RequestHandler>[0]): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const headerKey = req.headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }
  return null;
}

export function requireApiKeyScope(requiredScope: ApiKeyScope): RequestHandler {
  return async (req, res, next) => {
    try {
      const rawKey = extractRawApiKey(req);
      if (!rawKey) {
        return next(unauthorized('Missing API key (use Authorization: Bearer or X-Api-Key)'));
      }

      const keyHash = hashApiKey(rawKey);
      const record = await prisma.apiKey.findUnique({
        where: { keyHash },
        select: {
          id: true,
          companyId: true,
          scopes: true,
          rateLimitPerMin: true,
          revokedAt: true,
          expiresAt: true,
        },
      });

      const now = new Date();
      if (!record || record.revokedAt || (record.expiresAt && record.expiresAt <= now)) {
        return next(unauthorized('Invalid, revoked, or expired API key'));
      }

      if (!record.scopes.includes(requiredScope)) {
        return next(forbidden(`API key is missing required scope: ${requiredScope}`));
      }

      const limitResult = checkKeyRateLimit(record.id, record.rateLimitPerMin);
      res.setHeader('X-RateLimit-Limit', String(record.rateLimitPerMin));
      res.setHeader('X-RateLimit-Remaining', String(limitResult.remaining));
      if (!limitResult.allowed) {
        res.setHeader('Retry-After', String(limitResult.retryAfterSec));
        res.status(429).json({
          error: {
            code: 'RATE_LIMITED',
            message: 'API key rate limit exceeded. Wait before retrying.',
          },
        });
        return;
      }

      req.publicApiKey = {
        id: record.id,
        companyId: record.companyId,
        scopes: record.scopes,
        rateLimitPerMin: record.rateLimitPerMin,
      };

      void prisma.apiKey
        .update({
          where: { id: record.id },
          data: { lastUsedAt: now },
        })
        .catch(() => undefined);

      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function listScopedPublicApiJobs(
  companyId: string,
  page = 1,
  pageSize = 20,
) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(50, Math.max(1, pageSize));
  const now = new Date();
  const where = {
    companyId,
    status: 'PUBLISHED' as const,
    OR: [{ closingAt: null }, { closingAt: { gt: now } }],
  };

  const [total, jobs] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      include: { company: { select: { name: true, slug: true } } },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
    }),
  ]);

  const baseUrl = env.PUBLIC_URL.replace(/\/+$/, '');
  return {
    data: jobs.map((j) => ({
      id: j.id,
      slug: j.slug,
      title: j.title,
      department: j.department,
      location: j.location,
      workMode: j.workMode,
      employmentType: j.employmentType,
      skills: j.skills,
      minExperienceYears: j.minExperienceYears,
      salaryMin: j.salaryMin,
      salaryMax: j.salaryMax,
      salaryCurrency: j.salaryCurrency,
      openingsCount: j.openingsCount,
      publishedAt: j.publishedAt?.toISOString() ?? null,
      closingAt: j.closingAt?.toISOString() ?? null,
      companyName: j.company.name,
      url: `${baseUrl}/jobs/${encodeURIComponent(j.slug)}`,
    })),
    page: safePage,
    pageSize: safePageSize,
    total,
  };
}

export async function getScopedPublicApiJob(companyId: string, slug: string) {
  const now = new Date();
  const j = await prisma.job.findFirst({
    where: {
      companyId,
      slug,
      status: 'PUBLISHED',
      OR: [{ closingAt: null }, { closingAt: { gt: now } }],
    },
    include: { company: { select: { name: true } } },
  });
  if (!j) throw notFound('Job not found');
  const baseUrl = env.PUBLIC_URL.replace(/\/+$/, '');
  return {
    id: j.id,
    slug: j.slug,
    title: j.title,
    department: j.department,
    location: j.location,
    workMode: j.workMode,
    employmentType: j.employmentType,
    description: j.description,
    requirements: j.requirements,
    skills: j.skills,
    minExperienceYears: j.minExperienceYears,
    salaryMin: j.salaryMin,
    salaryMax: j.salaryMax,
    salaryCurrency: j.salaryCurrency,
    openingsCount: j.openingsCount,
    publishedAt: j.publishedAt?.toISOString() ?? null,
    closingAt: j.closingAt?.toISOString() ?? null,
    companyName: j.company.name,
    url: `${baseUrl}/jobs/${encodeURIComponent(j.slug)}`,
  };
}

export async function buildJobFeedData(companyId?: string) {
  const now = new Date();
  const baseUrl = env.PUBLIC_URL.replace(/\/+$/, '');
  const jobs = await prisma.job.findMany({
    where: {
      ...(companyId ? { companyId } : {}),
      status: 'PUBLISHED',
      OR: [{ closingAt: null }, { closingAt: { gt: now } }],
    },
    include: { company: { select: { name: true } } },
    orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
    take: 100,
  });

  const feedTitle = companyId && jobs[0] ? `${jobs[0].company.name} Open Positions` : 'Smart Recruitment ATS Open Positions';
  const items = jobs.map((j) => {
    const jobUrl = `${baseUrl}/jobs/${encodeURIComponent(j.slug)}`;
    const summary = `${j.company.name} · ${j.department} · ${j.location} (${j.workMode.toLowerCase()})`;
    return {
      id: j.id,
      url: jobUrl,
      title: j.title,
      summary,
      content_text: `${summary}\n\n${j.description}\n\nRequirements:\n${j.requirements}`.slice(0, 1200),
      date_published: (j.publishedAt ?? j.createdAt).toISOString(),
      tags: j.skills,
      authors: [{ name: j.company.name }],
      _ats: {
        slug: j.slug,
        companyName: j.company.name,
        department: j.department,
        location: j.location,
        workMode: j.workMode,
        employmentType: j.employmentType,
        openingsCount: j.openingsCount,
      },
    };
  });

  return {
    jsonFeed: {
      version: 'https://jsonfeed.org/version/1.1',
      title: feedTitle,
      home_page_url: `${baseUrl}/jobs`,
      feed_url: companyId ? `${baseUrl}/api/v1/feed.json` : `${baseUrl}/api/public/feed.json`,
      items,
    },
    rssXml: [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0">',
      '  <channel>',
      `    <title>${escapeXml(feedTitle)}</title>`,
      `    <link>${escapeXml(`${baseUrl}/jobs`)}</link>`,
      '    <description>Published open roles</description>',
      ...items.map(
        (item) =>
          `    <item>\n      <guid isPermaLink="false">${escapeXml(item.id)}</guid>\n      <title>${escapeXml(item.title)}</title>\n      <link>${escapeXml(item.url)}</link>\n      <description>${escapeXml(item.summary)}</description>\n      <pubDate>${new Date(item.date_published).toUTCString()}</pubDate>\n    </item>`,
      ),
      '  </channel>',
      '</rss>',
    ].join('\n'),
  };
}

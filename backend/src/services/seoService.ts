import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getBaseUrl(): string {
  return env.PUBLIC_URL.replace(/\/+$/, '');
}

export function buildRobotsTxt(): string {
  const baseUrl = getBaseUrl();
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /jobs',
    'Allow: /jobs/',
    'Allow: /privacy',
    'Disallow: /admin',
    'Disallow: /hr',
    'Disallow: /candidate',
    'Disallow: /api',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

export async function buildSitemapXml(): Promise<string> {
  const baseUrl = getBaseUrl();
  const now = new Date();
  const openPublishedJobs = await prisma.job.findMany({
    where: {
      status: 'PUBLISHED',
      OR: [{ closingAt: null }, { closingAt: { gt: now } }],
    },
    select: {
      slug: true,
      updatedAt: true,
    },
    orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
    take: 500,
  });

  const urls: Array<{ loc: string; lastmod?: string; changefreq: string; priority: string }> = [
    { loc: `${baseUrl}/`, changefreq: 'daily', priority: '0.8' },
    { loc: `${baseUrl}/jobs`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/privacy`, changefreq: 'monthly', priority: '0.4' },
    ...openPublishedJobs.map((job) => ({
      loc: `${baseUrl}/jobs/${encodeURIComponent(job.slug)}`,
      lastmod: job.updatedAt.toISOString(),
      changefreq: 'daily',
      priority: '0.7',
    })),
  ];

  const entries = urls
    .map((u) => {
      const lastmodTag = u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeXml(u.loc)}</loc>${lastmodTag}\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

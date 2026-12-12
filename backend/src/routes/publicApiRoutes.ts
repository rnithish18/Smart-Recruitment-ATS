import { Router } from 'express';
import * as publicApiService from '../services/publicApiService.js';

export const publicApiRouter = Router();

publicApiRouter.get(
  '/jobs',
  publicApiService.requireApiKeyScope('jobs:read'),
  async (req, res, next) => {
    try {
      const page = Number(req.query.page ?? 1) || 1;
      const pageSize = Number(req.query.pageSize ?? 20) || 20;
      const result = await publicApiService.listScopedPublicApiJobs(
        req.publicApiKey!.companyId,
        page,
        pageSize,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

publicApiRouter.get(
  '/jobs/:slug',
  publicApiService.requireApiKeyScope('jobs:read'),
  async (req, res, next) => {
    try {
      const job = await publicApiService.getScopedPublicApiJob(
        req.publicApiKey!.companyId,
        String(req.params.slug),
      );
      res.json({ job });
    } catch (err) {
      next(err);
    }
  },
);

publicApiRouter.get(
  '/feed.json',
  publicApiService.requireApiKeyScope('feed:read'),
  async (req, res, next) => {
    try {
      const { jsonFeed } = await publicApiService.buildJobFeedData(req.publicApiKey!.companyId);
      res.setHeader('Content-Type', 'application/feed+json; charset=utf-8');
      res.json(jsonFeed);
    } catch (err) {
      next(err);
    }
  },
);

publicApiRouter.get(
  '/feed.rss',
  publicApiService.requireApiKeyScope('feed:read'),
  async (req, res, next) => {
    try {
      const { rssXml } = await publicApiService.buildJobFeedData(req.publicApiKey!.companyId);
      res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
      res.send(rssXml);
    } catch (err) {
      next(err);
    }
  },
);

publicApiRouter.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Public API v1 endpoints are strictly read-only',
      },
    });
    return;
  }
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Public API endpoint not found',
    },
  });
});

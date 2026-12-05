import type { Request, Response, NextFunction } from 'express';
import { buildRobotsTxt, buildSitemapXml } from '../services/seoService.js';

export function getRobotsTxt(_req: Request, res: Response) {
  res
    .status(200)
    .type('text/plain; charset=utf-8')
    .setHeader('Cache-Control', 'public, max-age=3600')
    .send(buildRobotsTxt());
}

export async function getSitemapXml(_req: Request, res: Response, next: NextFunction) {
  try {
    const xml = await buildSitemapXml();
    res
      .status(200)
      .type('application/xml; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=300')
      .send(xml);
  } catch (err) {
    next(err);
  }
}

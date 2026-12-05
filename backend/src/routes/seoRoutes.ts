import { Router } from 'express';
import { getRobotsTxt, getSitemapXml } from '../controllers/seoController.js';

export const seoRouter = Router();

seoRouter.get('/robots.txt', getRobotsTxt);
seoRouter.get('/sitemap.xml', getSitemapXml);

import type { RequestHandler } from 'express';
import {
  getAdminOverview,
  getCandidateOverview,
  getHrDashboard,
} from '../services/dashboardService.js';

export const candidateOverview: RequestHandler = async (req, res, next) => {
  try {
    const data = await getCandidateOverview(req.currentUser!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const hrDashboard: RequestHandler = async (req, res, next) => {
  try {
    const data = await getHrDashboard(req.currentUser!.companyId);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const adminOverview: RequestHandler = async (req, res, next) => {
  try {
    const data = await getAdminOverview(req.currentUser!.companyId);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

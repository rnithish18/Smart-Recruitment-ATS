import type { RequestHandler } from 'express';
import {
  updateAccessibilityPreferencesSchema,
  updateInAppNotificationPreferencesSchema,
  updateLanguageSchema,
  updateNotificationPreferencesSchema,
  updateSidebarSchema,
  updateThemeSchema,
} from '@ats/shared';
import { issueSocketToken } from '../services/socketService.js';
import * as userAccountService from '../services/userAccountService.js';

export const getNotificationPrefs: RequestHandler = async (req, res, next) => {
  try {
    const data = await userAccountService.getNotificationPreferences(req.currentUser!.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const putNotificationPrefs: RequestHandler = async (req, res, next) => {
  try {
    const input = updateNotificationPreferencesSchema.parse(req.body);
    const data = await userAccountService.updateNotificationPreferences(req.currentUser!.id, input);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const getInAppNotificationPrefs: RequestHandler = async (req, res, next) => {
  try {
    const data = await userAccountService.getInAppNotificationPreferences(req.currentUser!.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const putInAppNotificationPrefs: RequestHandler = async (req, res, next) => {
  try {
    const input = updateInAppNotificationPreferencesSchema.parse(req.body);
    const data = await userAccountService.updateInAppNotificationPreferences(
      req.currentUser!.id,
      input,
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const patchTheme: RequestHandler = async (req, res, next) => {
  try {
    const input = updateThemeSchema.parse(req.body);
    const result = await userAccountService.updateUserThemePreference(
      req.currentUser!.id,
      input.themePreference,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const patchSidebar: RequestHandler = async (req, res, next) => {
  try {
    const input = updateSidebarSchema.parse(req.body);
    const result = await userAccountService.updateUserSidebarPreference(
      req.currentUser!.id,
      input.collapsed,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const patchLanguage: RequestHandler = async (req, res, next) => {
  try {
    const input = updateLanguageSchema.parse(req.body);
    const result = await userAccountService.updateUserLanguagePreference(
      req.currentUser!.id,
      input.language,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getAccessibilityPrefs: RequestHandler = async (req, res, next) => {
  try {
    const result = await userAccountService.getUserAccessibilityPreferences(req.currentUser!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const patchAccessibilityPrefs: RequestHandler = async (req, res, next) => {
  try {
    const input = updateAccessibilityPreferencesSchema.parse(req.body);
    const result = await userAccountService.updateUserAccessibilityPreferences(
      req.currentUser!.id,
      input,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const postRealtimeToken: RequestHandler = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(issueSocketToken(req.currentUser!));
};

export const listNotifications: RequestHandler = async (req, res, next) => {
  try {
    const result = await userAccountService.listInAppNotifications(
      req.currentUser!.id,
      Number(req.query.page ?? 1) || 1,
      Number(req.query.pageSize ?? 20) || 20,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const markNotificationRead: RequestHandler = async (req, res, next) => {
  try {
    const notification = await userAccountService.markInAppNotificationRead(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ notification });
  } catch (err) {
    next(err);
  }
};

export const markAllNotificationsRead: RequestHandler = async (req, res, next) => {
  try {
    const result = await userAccountService.markAllInAppNotificationsRead(req.currentUser!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

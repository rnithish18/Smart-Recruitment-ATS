import { Router } from 'express';
import {
  updateAccessibilityPreferencesSchema,
  updateInAppNotificationPreferencesSchema,
  updateLanguageSchema,
  updateNotificationPreferencesSchema,
  updateSidebarSchema,
  updateThemeSchema,
} from '@ats/shared';
import * as userController from '../controllers/userController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const userRouter = Router();

userRouter.get(
  '/me/notification-preferences',
  requireAuth,
  userController.getNotificationPrefs,
);
userRouter.put(
  '/me/notification-preferences',
  requireAuth,
  validateBody(updateNotificationPreferencesSchema),
  userController.putNotificationPrefs,
);
userRouter.get(
  '/me/in-app-notification-preferences',
  requireAuth,
  userController.getInAppNotificationPrefs,
);
userRouter.put(
  '/me/in-app-notification-preferences',
  requireAuth,
  validateBody(updateInAppNotificationPreferencesSchema),
  userController.putInAppNotificationPrefs,
);
userRouter.patch(
  '/me/theme',
  requireAuth,
  validateBody(updateThemeSchema),
  userController.patchTheme,
);
userRouter.patch(
  '/me/sidebar',
  requireAuth,
  validateBody(updateSidebarSchema),
  userController.patchSidebar,
);
userRouter.patch(
  '/me/language',
  requireAuth,
  validateBody(updateLanguageSchema),
  userController.patchLanguage,
);
userRouter.get('/me/accessibility', requireAuth, userController.getAccessibilityPrefs);
userRouter.patch(
  '/me/accessibility',
  requireAuth,
  validateBody(updateAccessibilityPreferencesSchema),
  userController.patchAccessibilityPrefs,
);
userRouter.post('/realtime/token', requireAuth, userController.postRealtimeToken);

userRouter.get('/notifications', requireAuth, userController.listNotifications);
userRouter.post(
  '/notifications/read-all',
  requireAuth,
  userController.markAllNotificationsRead,
);
userRouter.patch('/notifications/:id/read', requireAuth, userController.markNotificationRead);

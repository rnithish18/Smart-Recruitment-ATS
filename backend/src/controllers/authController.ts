import type { RequestHandler } from 'express';
import { changePasswordSchema, loginSchema, registerSchema } from '@ats/shared';
import { generateToken } from '../middleware/csrf.js';
import {
  authenticateUser,
  changeUserPassword,
  registerCandidate,
} from '../services/authService.js';

export const getCsrf: RequestHandler = (req, res, next) => {
  const token = generateToken(req);
  req.session.save((err) => {
    if (err) return next(err);
    res.json({ csrfToken: token });
  });
};

export const getMe: RequestHandler = (req, res) => {
  res.json({ user: req.currentUser });
};

export const register: RequestHandler = async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const user = await registerCandidate(input);

    req.session.regenerate((err) => {
      if (err) return next(err);
      const now = Date.now();
      req.session.userId = user.id;
      req.session.loginAt = now;
      req.session.lastActivityAt = now;
      const csrfToken = generateToken(req, true);
      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        res.status(201).json({ user, csrfToken });
      });
    });
  } catch (err) {
    next(err);
  }
};

export const login: RequestHandler = async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await authenticateUser(input);

    req.session.regenerate((err) => {
      if (err) return next(err);
      const now = Date.now();
      req.session.userId = user.id;
      req.session.loginAt = now;
      req.session.lastActivityAt = now;
      const csrfToken = generateToken(req, true);
      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        res.json({ user, csrfToken });
      });
    });
  } catch (err) {
    next(err);
  }
};

export const logout: RequestHandler = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('ats.sid');
    res.status(204).send();
  });
};

export const changePassword: RequestHandler = async (req, res, next) => {
  try {
    const input = changePasswordSchema.parse(req.body);
    const user = await changeUserPassword(req.currentUser!.id, input);
    res.json({ user });
  } catch (err) {
    next(err);
  }
};

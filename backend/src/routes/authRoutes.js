import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import {
  changeUserPassword,
  getUserProfile,
  loginUser,
  logoutAllSessions,
  logoutSession,
  refreshSession,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
  updateUserProfile,
} from '../services/authService.js';

const router = Router();

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const result = await registerUser(req.body || {});
    res.status(201).json({ success: true, data: result });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const result = await loginUser(req.body || {});
    res.json({ success: true, data: result });
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const result = refreshSession(req.body || {});
    res.json({ success: true, data: result });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const result = logoutSession(req.body || {});
    res.json({ success: true, data: result });
  })
);

router.post(
  '/logout-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = logoutAllSessions(req.user.userId);
    res.json({ success: true, data: result });
  })
);

router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const result = await requestPasswordReset(req.body?.email);
    res.json({ success: true, data: result });
  })
);

router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const result = await resetPasswordWithToken(req.body || {});
    res.json({ success: true, data: result });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = getUserProfile(req.user.userId);
    res.json({ success: true, data: user });
  })
);

router.put(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = updateUserProfile(req.user.userId, req.body || {});
    res.json({ success: true, data: user });
  })
);

router.put(
  '/me/password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await changeUserPassword(req.user.userId, req.body || {});
    res.json({ success: true, data: result });
  })
);

export default router;

import { Router } from 'express';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { getAllSettings, updateSettings } from '../services/settingsService.js';
import { sendTestEmail } from '../services/mailService.js';
import { listUsersForAdmin, updateUserAdminFlags } from '../services/adminService.js';
import { listMcpAuditLogs } from '../services/mcpTokenService.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const settings = getAllSettings({ includeSecrets: false });
    res.json({ success: true, data: settings });
  })
);

router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const updated = updateSettings(req.body || {}, req.user.userId);
    res.json({ success: true, data: updated });
  })
);

router.post(
  '/settings/test-email',
  asyncHandler(async (req, res) => {
    const to = String(req.body?.to || '').trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      throw new AppError(400, 'Please provide a valid recipient email address', 'VALIDATION_ERROR');
    }
    const result = await sendTestEmail(to);
    res.json({ success: true, data: result });
  })
);

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const users = listUsersForAdmin();
    res.json({ success: true, data: users });
  })
);

router.patch(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const updated = updateUserAdminFlags(req.user.userId, Number(req.params.id), req.body || {});
    res.json({ success: true, data: updated });
  })
);

router.get(
  '/mcp-audit',
  asyncHandler(async (req, res) => {
    const logs = listMcpAuditLogs({ limit: Number(req.query.limit || 50) });
    res.json({ success: true, data: logs });
  })
);

export default router;

import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { createNote, deleteNote, getNoteById, listNotes, updateNote } from '../services/noteService.js';
import {
  deleteJournalEntry,
  getJournalEntryByDate,
  listJournalEntries,
  upsertJournalEntry,
} from '../services/journalService.js';
import { listFocusSessions, recordFocusSession } from '../services/focusService.js';
import { getDashboardSummary, getProductivityAnalytics } from '../services/analyticsService.js';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService.js';
import { getUserGamificationSummary } from '../services/gamificationService.js';
import {
  createMcpToken,
  deleteMcpToken,
  listMcpAuditLogs,
  listMcpTokens,
  updateMcpToken,
} from '../services/mcpTokenService.js';
import { getRawSetting } from '../services/settingsService.js';

const router = Router();

// Public non-sensitive feature flags for landing/login/app bootstrap
router.get('/public-config', (_req, res) => {
  res.json({
    success: true,
    data: {
      allowRegistration: Boolean(getRawSetting('allow_registration')),
      gamificationEnabled: Boolean(getRawSetting('gamification_enabled')),
      defaultTheme: getRawSetting('default_theme') || 'dark',
      defaultFocusMinutes: Number(getRawSetting('default_focus_minutes') || 25),
      defaultBreakMinutes: Number(getRawSetting('default_break_minutes') || 5),
      mcpEnabled: Boolean(getRawSetting('mcp_enabled')),
      mcpAllowWrites: Boolean(getRawSetting('mcp_allow_writes')),
      mcpAllowBulk: Boolean(getRawSetting('mcp_allow_bulk')),
      mcpAllowDeletes: Boolean(getRawSetting('mcp_allow_deletes')),
      aiPlannerEnabled: Boolean(getRawSetting('ai_planner_enabled')),
      systemBanner: getRawSetting('system_banner') || '',
      maintenanceMode: Boolean(getRawSetting('maintenance_mode')),
    },
  });
});

router.use(requireAuth);

// Dashboard & Analytics
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({ success: true, data: getDashboardSummary(req.user.userId, tz) });
  })
);

router.get(
  '/analytics',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    const range = req.query.range === 'month' ? 'month' : 'week';
    res.json({ success: true, data: getProductivityAnalytics(req.user.userId, { range, timezone: tz }) });
  })
);

router.get(
  '/gamification',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: getUserGamificationSummary(req.user.userId) });
  })
);

// Notes
router.get(
  '/notes',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: listNotes(req.user.userId, {
        search: req.query.search,
        category: req.query.category,
        tag: req.query.tag,
        pinnedOnly: req.query.pinned === 'true',
      }),
    });
  })
);

router.get(
  '/notes/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: getNoteById(req.user.userId, Number(req.params.id)) });
  })
);

router.post(
  '/notes',
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: createNote(req.user.userId, req.body || {}) });
  })
);

router.put(
  '/notes/:id',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: updateNote(req.user.userId, Number(req.params.id), req.body || {}),
    });
  })
);

router.delete(
  '/notes/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteNote(req.user.userId, Number(req.params.id)) });
  })
);

// Journal
router.get(
  '/journal',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: listJournalEntries(req.user.userId, {
        search: req.query.search,
        limit: Number(req.query.limit || 60),
      }),
    });
  })
);

router.get(
  '/journal/:date',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: getJournalEntryByDate(req.user.userId, req.params.date),
    });
  })
);

router.put(
  '/journal/:date',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({
      success: true,
      data: upsertJournalEntry(
        req.user.userId,
        { ...(req.body || {}), entryDate: req.params.date },
        tz
      ),
    });
  })
);

router.delete(
  '/journal/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteJournalEntry(req.user.userId, Number(req.params.id)) });
  })
);

// Focus Timer
router.get(
  '/focus/sessions',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: listFocusSessions(req.user.userId, { limit: Number(req.query.limit || 50) }),
    });
  })
);

router.post(
  '/focus/sessions',
  asyncHandler(async (req, res) => {
    res.status(201).json({
      success: true,
      data: recordFocusSession(req.user.userId, req.body || {}),
    });
  })
);

// Notifications
router.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    const data = await listNotifications(req.user.userId, tz);
    res.json({ success: true, data });
  })
);

router.patch(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: markAllNotificationsRead(req.user.userId) });
  })
);

router.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: markNotificationRead(req.user.userId, Number(req.params.id)) });
  })
);

router.delete(
  '/notifications/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteNotification(req.user.userId, Number(req.params.id)) });
  })
);

// User MCP Tokens & Personal AI Audit Log
router.get(
  '/mcp-tokens',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: listMcpTokens(req.user.userId) });
  })
);

router.post(
  '/mcp-tokens',
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: createMcpToken(req.user.userId, req.body || {}) });
  })
);

router.patch(
  '/mcp-tokens/:id',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: updateMcpToken(req.user.userId, Number(req.params.id), req.body || {}),
    });
  })
);

router.delete(
  '/mcp-tokens/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteMcpToken(req.user.userId, Number(req.params.id)) });
  })
);

router.get(
  '/mcp-tokens/audit',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: listMcpAuditLogs({ userId: req.user.userId, limit: Number(req.query.limit || 50) }),
    });
  })
);

export default router;

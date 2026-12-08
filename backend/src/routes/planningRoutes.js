import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { createEvent, deleteEvent, getEventById, listEvents, updateEvent } from '../services/eventService.js';
import { createHabit, deleteHabit, getHabitById, listHabits, toggleHabitLog, updateHabit } from '../services/habitService.js';
import {
  addMilestone,
  createGoal,
  deleteGoal,
  deleteMilestone,
  getGoalById,
  listGoals,
  updateGoal,
  updateMilestone,
} from '../services/goalService.js';

const router = Router();
router.use(requireAuth);

// Events
router.get(
  '/events',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: listEvents(req.user.userId, { start: req.query.start, end: req.query.end }),
    });
  })
);

router.get(
  '/events/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: getEventById(req.user.userId, Number(req.params.id)) });
  })
);

router.post(
  '/events',
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: createEvent(req.user.userId, req.body || {}) });
  })
);

router.put(
  '/events/:id',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: updateEvent(req.user.userId, Number(req.params.id), req.body || {}),
    });
  })
);

router.delete(
  '/events/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteEvent(req.user.userId, Number(req.params.id)) });
  })
);

// Habits
router.get(
  '/habits',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({ success: true, data: listHabits(req.user.userId, tz) });
  })
);

router.get(
  '/habits/:id',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({ success: true, data: getHabitById(req.user.userId, Number(req.params.id), tz) });
  })
);

router.post(
  '/habits',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.status(201).json({ success: true, data: createHabit(req.user.userId, req.body || {}, tz) });
  })
);

router.put(
  '/habits/:id',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({
      success: true,
      data: updateHabit(req.user.userId, Number(req.params.id), req.body || {}, tz),
    });
  })
);

router.delete(
  '/habits/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteHabit(req.user.userId, Number(req.params.id)) });
  })
);

router.post(
  '/habits/:id/logs',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({
      success: true,
      data: toggleHabitLog(req.user.userId, Number(req.params.id), req.body || {}, tz),
    });
  })
);

// Goals & Milestones
router.get(
  '/goals',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: listGoals(req.user.userId, { status: req.query.status, search: req.query.search }),
    });
  })
);

router.get(
  '/goals/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: getGoalById(req.user.userId, Number(req.params.id)) });
  })
);

router.post(
  '/goals',
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: createGoal(req.user.userId, req.body || {}) });
  })
);

router.put(
  '/goals/:id',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: updateGoal(req.user.userId, Number(req.params.id), req.body || {}),
    });
  })
);

router.delete(
  '/goals/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteGoal(req.user.userId, Number(req.params.id)) });
  })
);

router.post(
  '/goals/:id/milestones',
  asyncHandler(async (req, res) => {
    res.status(201).json({
      success: true,
      data: addMilestone(req.user.userId, Number(req.params.id), req.body || {}),
    });
  })
);

router.put(
  '/milestones/:milestoneId',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: updateMilestone(req.user.userId, Number(req.params.milestoneId), req.body || {}),
    });
  })
);

router.delete(
  '/milestones/:milestoneId',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: deleteMilestone(req.user.userId, Number(req.params.milestoneId)),
    });
  })
);

export default router;

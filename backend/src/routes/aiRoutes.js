import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import {
  applyDailySchedule,
  applyGoalPlan,
  generateDailySchedule,
  generateGoalPlan,
  generateWeeklyReview,
} from '../services/aiService.js';

const router = Router();
router.use(requireAuth);

router.post(
  '/goal-plan',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    const plan = await generateGoalPlan(req.user.userId, req.body || {}, tz);
    res.json({ success: true, data: plan });
  })
);

router.post(
  '/goal-plan/apply',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    const result = applyGoalPlan(req.user.userId, req.body || {}, tz);
    res.status(201).json({ success: true, data: result });
  })
);

router.post(
  '/daily-schedule',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    const schedule = generateDailySchedule(req.user.userId, req.body || {}, tz);
    res.json({ success: true, data: schedule });
  })
);

router.post(
  '/daily-schedule/apply',
  asyncHandler(async (req, res) => {
    const result = applyDailySchedule(req.user.userId, req.body?.blocks || []);
    res.status(201).json({ success: true, data: result });
  })
);

router.get(
  '/weekly-review',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    const review = generateWeeklyReview(req.user.userId, tz);
    res.json({ success: true, data: review });
  })
);

export default router;

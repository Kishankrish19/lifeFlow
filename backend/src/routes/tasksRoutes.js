import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../services/categoryService.js';
import {
  addSubtask,
  createTask,
  deleteSubtask,
  deleteTask,
  getRecommendedNextTasks,
  getTaskById,
  listTasks,
  toggleTaskCompletion,
  updateSubtask,
  updateTask,
} from '../services/taskService.js';

const router = Router();
router.use(requireAuth);

// Categories
router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: listCategories(req.user.userId) });
  })
);

router.post(
  '/categories',
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: createCategory(req.user.userId, req.body || {}) });
  })
);

router.put(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: updateCategory(req.user.userId, Number(req.params.id), req.body || {}),
    });
  })
);

router.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteCategory(req.user.userId, Number(req.params.id)) });
  })
);

// Tasks
router.get(
  '/tasks',
  asyncHandler(async (req, res) => {
    const tasks = listTasks(req.user.userId, {
      status: req.query.status,
      priority: req.query.priority,
      categoryId: req.query.categoryId,
      goalId: req.query.goalId,
      dueDate: req.query.dueDate,
      search: req.query.search,
    });
    res.json({ success: true, data: tasks });
  })
);

router.get(
  '/tasks/recommended',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({ success: true, data: getRecommendedNextTasks(req.user.userId, tz, Number(req.query.limit || 5)) });
  })
);

router.get(
  '/tasks/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: getTaskById(req.user.userId, Number(req.params.id)) });
  })
);

router.post(
  '/tasks',
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: createTask(req.user.userId, req.body || {}) });
  })
);

router.put(
  '/tasks/:id',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({
      success: true,
      data: updateTask(req.user.userId, Number(req.params.id), req.body || {}, tz),
    });
  })
);

router.patch(
  '/tasks/:id/toggle',
  asyncHandler(async (req, res) => {
    const tz = req.headers['x-timezone'] || req.user.timezone;
    res.json({
      success: true,
      data: toggleTaskCompletion(req.user.userId, Number(req.params.id), tz),
    });
  })
);

router.delete(
  '/tasks/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: deleteTask(req.user.userId, Number(req.params.id)) });
  })
);

// Subtasks
router.post(
  '/tasks/:id/subtasks',
  asyncHandler(async (req, res) => {
    res.status(201).json({
      success: true,
      data: addSubtask(req.user.userId, Number(req.params.id), req.body || {}),
    });
  })
);

router.put(
  '/subtasks/:subtaskId',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: updateSubtask(req.user.userId, Number(req.params.subtaskId), req.body || {}),
    });
  })
);

router.delete(
  '/subtasks/:subtaskId',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: deleteSubtask(req.user.userId, Number(req.params.subtaskId)),
    });
  })
);

export default router;

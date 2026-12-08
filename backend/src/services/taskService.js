import { getDb } from '../config/db.js';
import { decrypt, decryptJson, encrypt, encryptJson } from './cryptoService.js';
import { awardPoints, evaluateTaskAchievements } from './gamificationService.js';
import { AppError } from '../utils/errors.js';
import { computeNextRecurrenceDate, getTodayInTimezone, nowIso } from '../utils/dates.js';

function mapSubtask(row) {
  return {
    subtaskId: row.subtask_id,
    taskId: row.task_id,
    title: decrypt(row.title_enc),
    isCompleted: Boolean(row.is_completed),
    sortOrder: row.sort_order,
  };
}

function mapTask(row, subtasks = [], categoryMap = new Map(), goalMap = new Map()) {
  const category = row.category_id ? categoryMap.get(row.category_id) || null : null;
  const goal = row.goal_id ? goalMap.get(row.goal_id) || null : null;
  return {
    taskId: row.task_id,
    categoryId: row.category_id,
    categoryName: category?.name || null,
    categoryColor: category?.color || null,
    goalId: row.goal_id,
    goalName: goal?.goalName || null,
    title: decrypt(row.title_enc),
    description: decrypt(row.description_enc) || '',
    priority: row.priority,
    status: row.status,
    dueDate: row.due_date,
    dueTime: row.due_time,
    estimatedMinutes: row.estimated_minutes || 30,
    recurrenceRule: decryptJson(row.recurrence_rule_enc, { type: 'none' }),
    subtasks,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function loadLookups(userId) {
  const db = getDb();
  const catRows = db.prepare('SELECT * FROM categories WHERE user_id = ?').all(userId);
  const goalRows = db.prepare('SELECT goal_id, goal_name_enc FROM goals WHERE user_id = ?').all(userId);
  const categoryMap = new Map(
    catRows.map((c) => [c.category_id, { name: decrypt(c.category_name_enc), color: c.color }])
  );
  const goalMap = new Map(goalRows.map((g) => [g.goal_id, { goalName: decrypt(g.goal_name_enc) }]));
  return { categoryMap, goalMap };
}

function verifyForeignOwnership(userId, categoryId, goalId) {
  const db = getDb();
  if (categoryId) {
    const c = db
      .prepare('SELECT category_id FROM categories WHERE category_id = ? AND user_id = ?')
      .get(categoryId, userId);
    if (!c) throw new AppError(400, 'Selected category does not exist', 'INVALID_CATEGORY');
  }
  if (goalId) {
    const g = db
      .prepare('SELECT goal_id FROM goals WHERE goal_id = ? AND user_id = ?')
      .get(goalId, userId);
    if (!g) throw new AppError(400, 'Selected goal does not exist', 'INVALID_GOAL');
  }
}

export function listTasks(userId, filters = {}) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY due_date IS NULL, due_date ASC, created_at DESC')
    .all(userId);
  const subtaskRows = db
    .prepare('SELECT * FROM task_subtasks WHERE user_id = ? ORDER BY sort_order ASC, subtask_id ASC')
    .all(userId);

  const subtasksByTask = new Map();
  for (const s of subtaskRows) {
    if (!subtasksByTask.has(s.task_id)) subtasksByTask.set(s.task_id, []);
    subtasksByTask.get(s.task_id).push(mapSubtask(s));
  }

  const { categoryMap, goalMap } = loadLookups(userId);
  let tasks = rows.map((r) => mapTask(r, subtasksByTask.get(r.task_id) || [], categoryMap, goalMap));

  if (filters.status && filters.status !== 'all') {
    tasks = tasks.filter((t) => t.status === filters.status);
  }
  if (filters.priority && filters.priority !== 'all') {
    tasks = tasks.filter((t) => t.priority === filters.priority);
  }
  if (filters.categoryId) {
    tasks = tasks.filter((t) => Number(t.categoryId) === Number(filters.categoryId));
  }
  if (filters.goalId) {
    tasks = tasks.filter((t) => Number(t.goalId) === Number(filters.goalId));
  }
  if (filters.dueDate) {
    tasks = tasks.filter((t) => t.dueDate === filters.dueDate);
  }
  if (filters.search) {
    const q = filters.search.toLowerCase();
    tasks = tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.categoryName && t.categoryName.toLowerCase().includes(q))
    );
  }
  return tasks;
}

export function getTaskById(userId, taskId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM tasks WHERE task_id = ? AND user_id = ?').get(taskId, userId);
  if (!row) throw new AppError(404, 'Task not found', 'NOT_FOUND');

  const subtasks = db
    .prepare('SELECT * FROM task_subtasks WHERE task_id = ? AND user_id = ? ORDER BY sort_order ASC, subtask_id ASC')
    .all(taskId, userId)
    .map(mapSubtask);

  const { categoryMap, goalMap } = loadLookups(userId);
  return mapTask(row, subtasks, categoryMap, goalMap);
}

export function createTask(
  userId,
  {
    title,
    description = '',
    priority = 'Medium',
    status = 'Pending',
    categoryId = null,
    goalId = null,
    dueDate = null,
    dueTime = null,
    estimatedMinutes = 30,
    recurrenceRule = { type: 'none' },
    subtasks = [],
  }
) {
  if (!title || !String(title).trim()) {
    throw new AppError(400, 'Task title is required', 'VALIDATION_ERROR');
  }
  verifyForeignOwnership(userId, categoryId, goalId);

  const validPriority = ['High', 'Medium', 'Low'].includes(priority) ? priority : 'Medium';
  const validStatus = ['Pending', 'In Progress', 'Completed'].includes(status) ? status : 'Pending';
  const now = nowIso();
  const completedAt = validStatus === 'Completed' ? now : null;
  const db = getDb();

  const info = db
    .prepare(`
      INSERT INTO tasks (
        user_id, category_id, goal_id, title_enc, description_enc, priority, status,
        due_date, due_time, estimated_minutes, recurrence_rule_enc, completed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      categoryId || null,
      goalId || null,
      encrypt(String(title).trim()),
      encrypt(String(description || '')),
      validPriority,
      validStatus,
      dueDate || null,
      dueTime || null,
      Math.max(5, Number(estimatedMinutes || 30)),
      encryptJson(recurrenceRule || { type: 'none' }),
      completedAt,
      now,
      now
    );

  const taskId = Number(info.lastInsertRowid);
  if (Array.isArray(subtasks) && subtasks.length > 0) {
    const stmt = db.prepare(
      'INSERT INTO task_subtasks (task_id, user_id, title_enc, is_completed, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    subtasks.forEach((s, idx) => {
      const sTitle = typeof s === 'string' ? s : s?.title;
      if (sTitle && String(sTitle).trim()) {
        stmt.run(taskId, userId, encrypt(String(sTitle).trim()), s?.isCompleted ? 1 : 0, idx);
      }
    });
  }

  return getTaskById(userId, taskId);
}

export function updateTask(userId, taskId, updates, timezone = 'UTC') {
  const existing = getTaskById(userId, taskId);
  const nextCategoryId = updates.categoryId !== undefined ? updates.categoryId || null : existing.categoryId;
  const nextGoalId = updates.goalId !== undefined ? updates.goalId || null : existing.goalId;
  verifyForeignOwnership(userId, nextCategoryId, nextGoalId);

  const nextTitle = updates.title !== undefined ? String(updates.title).trim() : existing.title;
  if (!nextTitle) throw new AppError(400, 'Task title cannot be empty', 'VALIDATION_ERROR');

  const nextDesc = updates.description !== undefined ? String(updates.description) : existing.description;
  const nextPriority = ['High', 'Medium', 'Low'].includes(updates.priority) ? updates.priority : existing.priority;
  const nextStatus = ['Pending', 'In Progress', 'Completed'].includes(updates.status) ? updates.status : existing.status;
  const nextDueDate = updates.dueDate !== undefined ? updates.dueDate || null : existing.dueDate;
  const nextDueTime = updates.dueTime !== undefined ? updates.dueTime || null : existing.dueTime;
  const nextEst =
    updates.estimatedMinutes !== undefined
      ? Math.max(5, Number(updates.estimatedMinutes))
      : existing.estimatedMinutes;
  const nextRecurrence = updates.recurrenceRule !== undefined ? updates.recurrenceRule : existing.recurrenceRule;

  const now = nowIso();
  const becameCompleted = nextStatus === 'Completed' && existing.status !== 'Completed';
  const completedAt =
    nextStatus === 'Completed' ? existing.completedAt || now : null;

  const db = getDb();
  db.prepare(`
    UPDATE tasks
    SET category_id = ?, goal_id = ?, title_enc = ?, description_enc = ?, priority = ?, status = ?,
        due_date = ?, due_time = ?, estimated_minutes = ?, recurrence_rule_enc = ?, completed_at = ?, updated_at = ?
    WHERE task_id = ? AND user_id = ?
  `).run(
    nextCategoryId,
    nextGoalId,
    encrypt(nextTitle),
    encrypt(nextDesc),
    nextPriority,
    nextStatus,
    nextDueDate,
    nextDueTime,
    nextEst,
    encryptJson(nextRecurrence || { type: 'none' }),
    completedAt,
    now,
    taskId,
    userId
  );

  let nextRecurringTask = null;
  if (becameCompleted) {
    awardPoints(userId, 10);
    evaluateTaskAchievements(userId);

    const ruleType = nextRecurrence?.type || 'none';
    if (ruleType !== 'none') {
      const nextDate = computeNextRecurrenceDate(nextDueDate, nextRecurrence, timezone);
      if (nextDate) {
        nextRecurringTask = createTask(userId, {
          title: nextTitle,
          description: nextDesc,
          priority: nextPriority,
          status: 'Pending',
          categoryId: nextCategoryId,
          goalId: nextGoalId,
          dueDate: nextDate,
          dueTime: nextDueTime,
          estimatedMinutes: nextEst,
          recurrenceRule: nextRecurrence,
          subtasks: existing.subtasks.map((s) => ({ title: s.title, isCompleted: false })),
        });
      }
    }
  }

  return {
    task: getTaskById(userId, taskId),
    nextRecurringTask,
  };
}

export function toggleTaskCompletion(userId, taskId, timezone = 'UTC') {
  const existing = getTaskById(userId, taskId);
  const nextStatus = existing.status === 'Completed' ? 'Pending' : 'Completed';
  return updateTask(userId, taskId, { status: nextStatus }, timezone);
}

export function deleteTask(userId, taskId) {
  const db = getDb();
  const res = db.prepare('DELETE FROM tasks WHERE task_id = ? AND user_id = ?').run(taskId, userId);
  if (res.changes === 0) throw new AppError(404, 'Task not found', 'NOT_FOUND');
  return { deleted: true };
}

export function addSubtask(userId, taskId, { title }) {
  getTaskById(userId, taskId);
  if (!title || !String(title).trim()) {
    throw new AppError(400, 'Subtask title is required', 'VALIDATION_ERROR');
  }
  const db = getDb();
  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM task_subtasks WHERE task_id = ?')
    .get(taskId).maxOrder;
  db.prepare(
    'INSERT INTO task_subtasks (task_id, user_id, title_enc, is_completed, sort_order) VALUES (?, ?, ?, 0, ?)'
  ).run(taskId, userId, encrypt(String(title).trim()), maxOrder + 1);
  return getTaskById(userId, taskId);
}

export function updateSubtask(userId, subtaskId, updates) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM task_subtasks WHERE subtask_id = ? AND user_id = ?')
    .get(subtaskId, userId);
  if (!row) throw new AppError(404, 'Subtask not found', 'NOT_FOUND');

  const nextTitle = updates.title !== undefined ? String(updates.title).trim() : decrypt(row.title_enc);
  const nextCompleted =
    updates.isCompleted !== undefined
      ? updates.isCompleted
        ? 1
        : 0
      : updates.toggle
        ? row.is_completed
          ? 0
          : 1
        : row.is_completed;

  db.prepare('UPDATE task_subtasks SET title_enc = ?, is_completed = ? WHERE subtask_id = ? AND user_id = ?').run(
    encrypt(nextTitle),
    nextCompleted,
    subtaskId,
    userId
  );
  return getTaskById(userId, row.task_id);
}

export function deleteSubtask(userId, subtaskId) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM task_subtasks WHERE subtask_id = ? AND user_id = ?')
    .get(subtaskId, userId);
  if (!row) throw new AppError(404, 'Subtask not found', 'NOT_FOUND');
  db.prepare('DELETE FROM task_subtasks WHERE subtask_id = ? AND user_id = ?').run(subtaskId, userId);
  return getTaskById(userId, row.task_id);
}

/** Smart task prioritization scoring using deadline, priority, duration, and status. */
export function getRecommendedNextTasks(userId, timezone = 'UTC', limit = 5) {
  const today = getTodayInTimezone(timezone);
  const pending = listTasks(userId).filter((t) => t.status !== 'Completed');

  const priorityWeights = { High: 40, Medium: 20, Low: 8 };
  const scored = pending.map((task) => {
    let score = priorityWeights[task.priority] || 15;
    if (task.status === 'In Progress') score += 15;
    if (task.dueDate) {
      if (task.dueDate < today) score += 50;
      else if (task.dueDate === today) score += 35;
      else {
        const diffDays = Math.ceil(
          (new Date(`${task.dueDate}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86400000
        );
        if (diffDays <= 3) score += 22;
        else if (diffDays <= 7) score += 10;
      }
    }
    // Slight boost for quick wins under 30 min
    if ((task.estimatedMinutes || 30) <= 25) score += 6;
    return { ...task, priorityScore: score };
  });

  scored.sort((a, b) => b.priorityScore - a.priorityScore);
  return scored.slice(0, limit);
}

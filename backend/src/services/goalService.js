import { getDb } from '../config/db.js';
import { decrypt, encrypt } from './cryptoService.js';
import { evaluateGoalAchievements, awardPoints } from './gamificationService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

function mapMilestone(row) {
  return {
    milestoneId: row.milestone_id,
    goalId: row.goal_id,
    title: decrypt(row.title_enc),
    status: row.status,
    dueDate: row.due_date,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function mapGoal(row, milestones = [], linkedTasksCount = 0) {
  return {
    goalId: row.goal_id,
    goalName: decrypt(row.goal_name_enc),
    description: decrypt(row.description_enc) || '',
    horizon: row.horizon,
    targetDate: row.target_date,
    progress: row.progress,
    status: row.status,
    milestones,
    linkedTasksCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function recalculateGoalProgress(userId, goalId) {
  const db = getDb();
  const goalRow = db
    .prepare('SELECT * FROM goals WHERE goal_id = ? AND user_id = ?')
    .get(goalId, userId);
  if (!goalRow) return null;

  const milestones = db
    .prepare('SELECT status FROM milestones WHERE goal_id = ? AND user_id = ?')
    .all(goalId, userId);

  if (milestones.length === 0) {
    return goalRow.progress;
  }

  const completed = milestones.filter((m) => m.status === 'completed').length;
  const progress = Math.round((completed / milestones.length) * 100);
  const nextStatus = progress === 100 ? 'completed' : goalRow.status === 'completed' ? 'active' : goalRow.status;

  db.prepare('UPDATE goals SET progress = ?, status = ?, updated_at = ? WHERE goal_id = ? AND user_id = ?').run(
    progress,
    nextStatus,
    nowIso(),
    goalId,
    userId
  );

  if (nextStatus === 'completed' && goalRow.status !== 'completed') {
    awardPoints(userId, 50);
    evaluateGoalAchievements(userId);
  }
  return progress;
}

export function listGoals(userId, { status, search } = {}) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId);

  const milestonesRows = db
    .prepare('SELECT * FROM milestones WHERE user_id = ? ORDER BY sort_order ASC, milestone_id ASC')
    .all(userId);
  const taskCounts = db
    .prepare('SELECT goal_id, COUNT(*) AS cnt FROM tasks WHERE user_id = ? AND goal_id IS NOT NULL GROUP BY goal_id')
    .all(userId);

  const milestonesByGoal = new Map();
  for (const m of milestonesRows) {
    if (!milestonesByGoal.has(m.goal_id)) milestonesByGoal.set(m.goal_id, []);
    milestonesByGoal.get(m.goal_id).push(mapMilestone(m));
  }
  const countMap = new Map(taskCounts.map((t) => [t.goal_id, t.cnt]));

  let result = rows.map((r) => mapGoal(r, milestonesByGoal.get(r.goal_id) || [], countMap.get(r.goal_id) || 0));
  if (status && status !== 'all') {
    result = result.filter((g) => g.status === status);
  }
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(
      (g) => g.goalName.toLowerCase().includes(q) || g.description.toLowerCase().includes(q)
    );
  }
  return result;
}

export function getGoalById(userId, goalId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM goals WHERE goal_id = ? AND user_id = ?').get(goalId, userId);
  if (!row) throw new AppError(404, 'Goal not found', 'NOT_FOUND');

  const milestones = db
    .prepare('SELECT * FROM milestones WHERE goal_id = ? AND user_id = ? ORDER BY sort_order ASC, milestone_id ASC')
    .all(goalId, userId)
    .map(mapMilestone);
  const cnt = db
    .prepare('SELECT COUNT(*) AS cnt FROM tasks WHERE goal_id = ? AND user_id = ?')
    .get(goalId, userId).cnt;

  return mapGoal(row, milestones, cnt);
}

export function createGoal(
  userId,
  { goalName, description = '', horizon = 'short_term', targetDate = null, milestones = [] }
) {
  if (!goalName || !String(goalName).trim()) {
    throw new AppError(400, 'Goal name is required', 'VALIDATION_ERROR');
  }
  const db = getDb();
  const now = nowIso();
  const validHorizon = horizon === 'long_term' ? 'long_term' : 'short_term';

  const info = db
    .prepare(`
      INSERT INTO goals (user_id, goal_name_enc, description_enc, horizon, target_date, progress, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, 'active', ?, ?)
    `)
    .run(
      userId,
      encrypt(String(goalName).trim()),
      encrypt(String(description || '')),
      validHorizon,
      targetDate || null,
      now,
      now
    );

  const goalId = Number(info.lastInsertRowid);
  if (Array.isArray(milestones) && milestones.length > 0) {
    const stmt = db.prepare(`
      INSERT INTO milestones (goal_id, user_id, title_enc, status, due_date, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    milestones.forEach((m, idx) => {
      const title = typeof m === 'string' ? m : m?.title;
      if (title && String(title).trim()) {
        stmt.run(
          goalId,
          userId,
          encrypt(String(title).trim()),
          m?.status === 'completed' ? 'completed' : 'pending',
          m?.dueDate || null,
          idx,
          now
        );
      }
    });
    recalculateGoalProgress(userId, goalId);
  }

  return getGoalById(userId, goalId);
}

export function updateGoal(userId, goalId, updates) {
  const existing = getGoalById(userId, goalId);
  const db = getDb();

  const nextName = updates.goalName !== undefined ? String(updates.goalName).trim() : existing.goalName;
  if (!nextName) throw new AppError(400, 'Goal name cannot be empty', 'VALIDATION_ERROR');

  const nextDesc = updates.description !== undefined ? String(updates.description) : existing.description;
  const nextHorizon = updates.horizon === 'long_term' || updates.horizon === 'short_term' ? updates.horizon : existing.horizon;
  const nextTarget = updates.targetDate !== undefined ? updates.targetDate : existing.targetDate;
  const nextStatus = ['active', 'completed', 'paused'].includes(updates.status) ? updates.status : existing.status;
  const nextProgress =
    updates.progress !== undefined && existing.milestones.length === 0
      ? Math.max(0, Math.min(100, Number(updates.progress)))
      : nextStatus === 'completed' && existing.milestones.length === 0
        ? 100
        : existing.progress;

  db.prepare(`
    UPDATE goals
    SET goal_name_enc = ?, description_enc = ?, horizon = ?, target_date = ?, progress = ?, status = ?, updated_at = ?
    WHERE goal_id = ? AND user_id = ?
  `).run(
    encrypt(nextName),
    encrypt(nextDesc),
    nextHorizon,
    nextTarget || null,
    nextProgress,
    nextStatus,
    nowIso(),
    goalId,
    userId
  );

  if (nextStatus === 'completed' && existing.status !== 'completed') {
    awardPoints(userId, 50);
    evaluateGoalAchievements(userId);
  }

  return getGoalById(userId, goalId);
}

export function deleteGoal(userId, goalId) {
  const db = getDb();
  const res = db.prepare('DELETE FROM goals WHERE goal_id = ? AND user_id = ?').run(goalId, userId);
  if (res.changes === 0) throw new AppError(404, 'Goal not found', 'NOT_FOUND');
  return { deleted: true };
}

export function addMilestone(userId, goalId, { title, dueDate = null }) {
  getGoalById(userId, goalId);
  if (!title || !String(title).trim()) {
    throw new AppError(400, 'Milestone title is required', 'VALIDATION_ERROR');
  }
  const db = getDb();
  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM milestones WHERE goal_id = ?')
    .get(goalId).maxOrder;

  db.prepare(`
    INSERT INTO milestones (goal_id, user_id, title_enc, status, due_date, sort_order, created_at)
    VALUES (?, ?, ?, 'pending', ?, ?, ?)
  `).run(goalId, userId, encrypt(String(title).trim()), dueDate || null, maxOrder + 1, nowIso());

  recalculateGoalProgress(userId, goalId);
  return getGoalById(userId, goalId);
}

export function updateMilestone(userId, milestoneId, updates) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM milestones WHERE milestone_id = ? AND user_id = ?')
    .get(milestoneId, userId);
  if (!row) throw new AppError(404, 'Milestone not found', 'NOT_FOUND');

  const nextTitle = updates.title !== undefined ? String(updates.title).trim() : decrypt(row.title_enc);
  if (!nextTitle) throw new AppError(400, 'Milestone title cannot be empty', 'VALIDATION_ERROR');

  const nextStatus =
    updates.status === 'completed' || updates.status === 'pending'
      ? updates.status
      : updates.toggle
        ? row.status === 'completed'
          ? 'pending'
          : 'completed'
        : row.status;
  const nextDue = updates.dueDate !== undefined ? updates.dueDate : row.due_date;

  db.prepare('UPDATE milestones SET title_enc = ?, status = ?, due_date = ? WHERE milestone_id = ? AND user_id = ?').run(
    encrypt(nextTitle),
    nextStatus,
    nextDue || null,
    milestoneId,
    userId
  );

  recalculateGoalProgress(userId, row.goal_id);
  return getGoalById(userId, row.goal_id);
}

export function deleteMilestone(userId, milestoneId) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM milestones WHERE milestone_id = ? AND user_id = ?')
    .get(milestoneId, userId);
  if (!row) throw new AppError(404, 'Milestone not found', 'NOT_FOUND');

  db.prepare('DELETE FROM milestones WHERE milestone_id = ? AND user_id = ?').run(milestoneId, userId);
  recalculateGoalProgress(userId, row.goal_id);
  return getGoalById(userId, row.goal_id);
}

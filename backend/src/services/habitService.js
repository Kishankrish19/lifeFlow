import { getDb } from '../config/db.js';
import { decrypt, decryptJson, encrypt, encryptJson } from './cryptoService.js';
import { awardPoints, evaluateHabitAchievements } from './gamificationService.js';
import { AppError } from '../utils/errors.js';
import { addDaysToDateStr, getDayOfWeekInTimezone, getTodayInTimezone, nowIso } from '../utils/dates.js';

const ALL_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function isScheduledForDate(habit, dateStr, timezone) {
  if (habit.frequency === 'daily') return true;
  if (habit.frequency === 'selected_days') {
    const days = Array.isArray(habit.selectedDays) ? habit.selectedDays : [];
    const dow = getDayOfWeekInTimezone(timezone, dateStr);
    return days.includes(dow);
  }
  return true; // weekly is evaluated by week
}

function computeStreaks(habit, completedDatesSet, timezone) {
  const today = getTodayInTimezone(timezone);
  let currentStreak = 0;
  let bestStreak = 0;

  if (habit.frequency === 'weekly') {
    // Count consecutive weeks (Sun..Sat or rolling 7-day buckets) with >= 1 completion
    let weekOffset = 0;
    let streakBroken = false;
    let running = 0;
    for (let w = 0; w < 52; w += 1) {
      let anyInWeek = false;
      for (let d = 0; d < 7; d += 1) {
        const dt = addDaysToDateStr(today, -(w * 7 + d));
        if (completedDatesSet.has(dt)) {
          anyInWeek = true;
          break;
        }
      }
      if (anyInWeek) {
        running += 1;
        if (running > bestStreak) bestStreak = running;
        if (!streakBroken) currentStreak = running;
      } else {
        if (w === 0) {
          // Current week not yet finished doesn't break streak until yesterday's week check
          continue;
        }
        streakBroken = true;
        running = 0;
      }
      weekOffset += 1;
    }
    return { currentStreak, bestStreak };
  }

  // Daily or selected_days: scan backwards 180 days for current streak, and forward for best streak
  let scanDate = today;
  // Allow today to be uncompleted yet without breaking yesterday's streak
  if (!completedDatesSet.has(today)) {
    scanDate = addDaysToDateStr(today, -1);
  }

  for (let i = 0; i < 365; i += 1) {
    const d = addDaysToDateStr(scanDate, -i);
    if (!isScheduledForDate(habit, d, timezone)) continue;
    if (completedDatesSet.has(d)) {
      currentStreak += 1;
    } else {
      break;
    }
  }

  let running = 0;
  for (let i = 364; i >= 0; i -= 1) {
    const d = addDaysToDateStr(today, -i);
    if (!isScheduledForDate(habit, d, timezone)) continue;
    if (completedDatesSet.has(d)) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  if (currentStreak > bestStreak) bestStreak = currentStreak;
  return { currentStreak, bestStreak };
}

function mapHabit(row, logs, timezone) {
  const habit = {
    habitId: row.habit_id,
    goalId: row.goal_id,
    habitName: decrypt(row.habit_name_enc),
    description: decrypt(row.description_enc) || '',
    frequency: row.frequency,
    selectedDays: decryptJson(row.selected_days_enc, []),
    reminderTime: row.reminder_time,
    activeStatus: Boolean(row.active_status),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  const completedDates = logs.filter((l) => l.status === 'completed').map((l) => l.completion_date);
  const completedSet = new Set(completedDates);
  const today = getTodayInTimezone(timezone);
  const { currentStreak, bestStreak } = computeStreaks(habit, completedSet, timezone);

  // Weekly & monthly consistency rates
  let weekScheduled = 0;
  let weekDone = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = addDaysToDateStr(today, -i);
    if (isScheduledForDate(habit, d, timezone)) {
      weekScheduled += 1;
      if (completedSet.has(d)) weekDone += 1;
    }
  }

  let monthScheduled = 0;
  let monthDone = 0;
  for (let i = 0; i < 30; i += 1) {
    const d = addDaysToDateStr(today, -i);
    if (isScheduledForDate(habit, d, timezone)) {
      monthScheduled += 1;
      if (completedSet.has(d)) monthDone += 1;
    }
  }

  return {
    ...habit,
    completedToday: completedSet.has(today),
    currentStreak,
    bestStreak,
    weeklyRate: habit.frequency === 'weekly' ? (weekDone > 0 ? 100 : 0) : weekScheduled ? Math.round((weekDone / weekScheduled) * 100) : 0,
    monthlyRate: monthScheduled ? Math.round((monthDone / monthScheduled) * 100) : 0,
    completedDates: completedDates.sort(),
  };
}

export function listHabits(userId, timezone = 'UTC') {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC').all(userId);
  const logRows = db
    .prepare('SELECT habit_id, completion_date, status FROM habit_logs WHERE user_id = ? ORDER BY completion_date DESC')
    .all(userId);

  const logsByHabit = new Map();
  for (const log of logRows) {
    if (!logsByHabit.has(log.habit_id)) logsByHabit.set(log.habit_id, []);
    logsByHabit.get(log.habit_id).push(log);
  }

  return rows.map((r) => mapHabit(r, logsByHabit.get(r.habit_id) || [], timezone));
}

export function getHabitById(userId, habitId, timezone = 'UTC') {
  const db = getDb();
  const row = db.prepare('SELECT * FROM habits WHERE habit_id = ? AND user_id = ?').get(habitId, userId);
  if (!row) throw new AppError(404, 'Habit not found', 'NOT_FOUND');
  const logs = db
    .prepare('SELECT habit_id, completion_date, status FROM habit_logs WHERE habit_id = ? AND user_id = ?')
    .all(habitId, userId);
  return mapHabit(row, logs, timezone);
}

export function createHabit(
  userId,
  {
    habitName,
    description = '',
    frequency = 'daily',
    selectedDays = [],
    reminderTime = null,
    goalId = null,
    activeStatus = true,
  },
  timezone = 'UTC'
) {
  if (!habitName || !String(habitName).trim()) {
    throw new AppError(400, 'Habit name is required', 'VALIDATION_ERROR');
  }
  const validFreq = ['daily', 'weekly', 'selected_days'].includes(frequency) ? frequency : 'daily';
  const cleanDays = Array.isArray(selectedDays)
    ? selectedDays.filter((d) => ALL_DAYS.includes(d))
    : [];
  if (validFreq === 'selected_days' && cleanDays.length === 0) {
    throw new AppError(400, 'Select at least one day for selected_days frequency', 'VALIDATION_ERROR');
  }

  const db = getDb();
  if (goalId) {
    const g = db.prepare('SELECT goal_id FROM goals WHERE goal_id = ? AND user_id = ?').get(goalId, userId);
    if (!g) throw new AppError(400, 'Linked goal not found', 'INVALID_GOAL');
  }

  const now = nowIso();
  const info = db
    .prepare(`
      INSERT INTO habits (
        user_id, goal_id, habit_name_enc, description_enc, frequency, selected_days_enc,
        reminder_time, active_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      goalId || null,
      encrypt(String(habitName).trim()),
      encrypt(String(description || '')),
      validFreq,
      encryptJson(cleanDays),
      reminderTime || null,
      activeStatus ? 1 : 0,
      now,
      now
    );

  return getHabitById(userId, info.lastInsertRowid, timezone);
}

export function updateHabit(userId, habitId, updates, timezone = 'UTC') {
  const existing = getHabitById(userId, habitId, timezone);
  const db = getDb();

  const nextName = updates.habitName !== undefined ? String(updates.habitName).trim() : existing.habitName;
  if (!nextName) throw new AppError(400, 'Habit name cannot be empty', 'VALIDATION_ERROR');

  const nextDesc = updates.description !== undefined ? String(updates.description) : existing.description;
  const nextFreq = ['daily', 'weekly', 'selected_days'].includes(updates.frequency)
    ? updates.frequency
    : existing.frequency;
  const nextDays = updates.selectedDays !== undefined
    ? updates.selectedDays.filter((d) => ALL_DAYS.includes(d))
    : existing.selectedDays;
  const nextReminder = updates.reminderTime !== undefined ? updates.reminderTime || null : existing.reminderTime;
  const nextActive = updates.activeStatus !== undefined ? (updates.activeStatus ? 1 : 0) : existing.activeStatus ? 1 : 0;
  const nextGoalId = updates.goalId !== undefined ? updates.goalId || null : existing.goalId;

  db.prepare(`
    UPDATE habits
    SET goal_id = ?, habit_name_enc = ?, description_enc = ?, frequency = ?, selected_days_enc = ?,
        reminder_time = ?, active_status = ?, updated_at = ?
    WHERE habit_id = ? AND user_id = ?
  `).run(
    nextGoalId,
    encrypt(nextName),
    encrypt(nextDesc),
    nextFreq,
    encryptJson(nextDays),
    nextReminder,
    nextActive,
    nowIso(),
    habitId,
    userId
  );

  return getHabitById(userId, habitId, timezone);
}

export function deleteHabit(userId, habitId) {
  const db = getDb();
  const res = db.prepare('DELETE FROM habits WHERE habit_id = ? AND user_id = ?').run(habitId, userId);
  if (res.changes === 0) throw new AppError(404, 'Habit not found', 'NOT_FOUND');
  return { deleted: true };
}

export function toggleHabitLog(userId, habitId, { date, status = 'completed' } = {}, timezone = 'UTC') {
  getHabitById(userId, habitId, timezone);
  const targetDate = date || getTodayInTimezone(timezone);
  const db = getDb();

  const existing = db
    .prepare('SELECT log_id, status FROM habit_logs WHERE habit_id = ? AND user_id = ? AND completion_date = ?')
    .get(habitId, userId, targetDate);

  let action;
  if (existing && status === 'toggle') {
    db.prepare('DELETE FROM habit_logs WHERE log_id = ?').run(existing.log_id);
    action = 'removed';
  } else if (existing && status === 'completed' && date === undefined) {
    // Toggle off when clicking today without explicit force
    db.prepare('DELETE FROM habit_logs WHERE log_id = ?').run(existing.log_id);
    action = 'removed';
  } else if (existing) {
    db.prepare('UPDATE habit_logs SET status = ? WHERE log_id = ?').run(status === 'skipped' ? 'skipped' : 'completed', existing.log_id);
    action = 'updated';
  } else {
    db.prepare(
      'INSERT INTO habit_logs (habit_id, user_id, completion_date, status, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(habitId, userId, targetDate, status === 'skipped' ? 'skipped' : 'completed', nowIso());
    action = 'logged';
    awardPoints(userId, 5);
  }

  const updatedHabit = getHabitById(userId, habitId, timezone);
  if (action === 'logged') {
    evaluateHabitAchievements(userId, updatedHabit.bestStreak);
  }
  return { action, habit: updatedHabit };
}

import { getDb } from '../config/db.js';
import { decrypt, encrypt } from './cryptoService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

function mapEvent(row) {
  return {
    eventId: row.event_id,
    taskId: row.task_id,
    title: decrypt(row.title_enc),
    description: decrypt(row.description_enc) || '',
    startTime: row.start_time,
    endTime: row.end_time,
    reminderMinutesBefore: row.reminder_minutes_before,
    reminderAt: row.reminder_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function computeReminderAt(startTimeIso, minutesBefore) {
  const start = new Date(startTimeIso);
  if (Number.isNaN(start.getTime())) return null;
  const mins = Number(minutesBefore ?? 15);
  if (mins < 0) return null;
  return new Date(start.getTime() - mins * 60 * 1000).toISOString();
}

export function listEvents(userId, { start, end } = {}) {
  const db = getDb();
  let query = 'SELECT * FROM events WHERE user_id = ?';
  const params = [userId];
  if (start) {
    query += ' AND end_time >= ?';
    params.push(start);
  }
  if (end) {
    query += ' AND start_time <= ?';
    params.push(end);
  }
  query += ' ORDER BY start_time ASC';
  return db.prepare(query).all(...params).map(mapEvent);
}

export function getEventById(userId, eventId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM events WHERE event_id = ? AND user_id = ?').get(eventId, userId);
  if (!row) throw new AppError(404, 'Event not found', 'NOT_FOUND');
  return mapEvent(row);
}

export function createEvent(
  userId,
  { title, description = '', startTime, endTime, taskId = null, reminderMinutesBefore = 15 }
) {
  if (!title || !String(title).trim()) {
    throw new AppError(400, 'Event title is required', 'VALIDATION_ERROR');
  }
  if (!startTime || !endTime) {
    throw new AppError(400, 'Start time and end time are required', 'VALIDATION_ERROR');
  }
  if (new Date(endTime) <= new Date(startTime)) {
    throw new AppError(400, 'End time must be after start time', 'VALIDATION_ERROR');
  }

  const db = getDb();
  if (taskId) {
    const task = db.prepare('SELECT task_id FROM tasks WHERE task_id = ? AND user_id = ?').get(taskId, userId);
    if (!task) throw new AppError(400, 'Linked task not found', 'INVALID_TASK');
  }

  const now = nowIso();
  const mins = Number(reminderMinutesBefore ?? 15);
  const reminderAt = computeReminderAt(startTime, mins);

  const info = db
    .prepare(`
      INSERT INTO events (
        user_id, task_id, title_enc, description_enc, start_time, end_time,
        reminder_minutes_before, reminder_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      taskId || null,
      encrypt(String(title).trim()),
      encrypt(String(description || '')),
      new Date(startTime).toISOString(),
      new Date(endTime).toISOString(),
      mins,
      reminderAt,
      now,
      now
    );

  return getEventById(userId, info.lastInsertRowid);
}

export function updateEvent(userId, eventId, updates) {
  const existing = getEventById(userId, eventId);
  const db = getDb();

  const nextTitle = updates.title !== undefined ? String(updates.title).trim() : existing.title;
  if (!nextTitle) throw new AppError(400, 'Event title cannot be empty', 'VALIDATION_ERROR');

  const nextDesc = updates.description !== undefined ? String(updates.description) : existing.description;
  const nextStart = updates.startTime ? new Date(updates.startTime).toISOString() : existing.startTime;
  const nextEnd = updates.endTime ? new Date(updates.endTime).toISOString() : existing.endTime;
  if (new Date(nextEnd) <= new Date(nextStart)) {
    throw new AppError(400, 'End time must be after start time', 'VALIDATION_ERROR');
  }

  const nextTaskId = updates.taskId !== undefined ? updates.taskId || null : existing.taskId;
  if (nextTaskId) {
    const task = db.prepare('SELECT task_id FROM tasks WHERE task_id = ? AND user_id = ?').get(nextTaskId, userId);
    if (!task) throw new AppError(400, 'Linked task not found', 'INVALID_TASK');
  }

  const nextMins =
    updates.reminderMinutesBefore !== undefined
      ? Number(updates.reminderMinutesBefore)
      : existing.reminderMinutesBefore;
  const reminderAt = computeReminderAt(nextStart, nextMins);

  db.prepare(`
    UPDATE events
    SET task_id = ?, title_enc = ?, description_enc = ?, start_time = ?, end_time = ?,
        reminder_minutes_before = ?, reminder_at = ?, updated_at = ?
    WHERE event_id = ? AND user_id = ?
  `).run(
    nextTaskId,
    encrypt(nextTitle),
    encrypt(nextDesc),
    nextStart,
    nextEnd,
    nextMins,
    reminderAt,
    nowIso(),
    eventId,
    userId
  );

  return getEventById(userId, eventId);
}

export function deleteEvent(userId, eventId) {
  const db = getDb();
  const res = db.prepare('DELETE FROM events WHERE event_id = ? AND user_id = ?').run(eventId, userId);
  if (res.changes === 0) throw new AppError(404, 'Event not found', 'NOT_FOUND');
  return { deleted: true };
}

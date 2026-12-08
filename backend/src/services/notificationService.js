import { getDb } from '../config/db.js';
import { decrypt, encrypt } from './cryptoService.js';
import { listTasks } from './taskService.js';
import { listEvents } from './eventService.js';
import { listGoals } from './goalService.js';
import { listHabits } from './habitService.js';
import { getUserProfile } from './authService.js';
import { isSmtpConfigured, sendReminderEmail } from './mailService.js';
import { addDaysToDateStr, getTodayInTimezone, nowIso } from '../utils/dates.js';

function mapNotification(row) {
  return {
    notificationId: row.notification_id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    title: decrypt(row.title_enc),
    message: decrypt(row.message_enc),
    readStatus: Boolean(row.read_status),
    scheduledAt: row.scheduled_at,
    createdAt: row.created_at,
  };
}

function upsertNotification(userId, { entityType, entityId, sourceKey, title, message, scheduledAt }) {
  const db = getDb();
  const existing = db
    .prepare('SELECT notification_id FROM notifications WHERE user_id = ? AND source_key = ?')
    .get(userId, sourceKey);
  if (existing) return null;

  const info = db
    .prepare(`
      INSERT INTO notifications (user_id, entity_type, entity_id, source_key, title_enc, message_enc, read_status, scheduled_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `)
    .run(userId, entityType, entityId || null, sourceKey, encrypt(title), encrypt(message), scheduledAt || null, nowIso());

  return Number(info.lastInsertRowid);
}

/**
 * Evaluates live task deadlines, upcoming events within reminder window,
 * overdue tasks, uncompleted habits, and approaching goal deadlines.
 */
export async function syncNotifications(userId, timezone = 'UTC') {
  const profile = getUserProfile(userId);
  const prefs = profile.notificationPrefs || {};
  if (prefs.inAppReminders === false) return;

  const today = getTodayInTimezone(timezone);
  const soonDate = addDaysToDateStr(today, 2);
  const now = new Date();
  const createdIds = [];

  if (prefs.overdueAlerts !== false) {
    const tasks = listTasks(userId);
    for (const t of tasks) {
      if (t.status !== 'Completed' && t.dueDate && t.dueDate < today) {
        const id = upsertNotification(userId, {
          entityType: 'task',
          entityId: t.taskId,
          sourceKey: `overdue_task_${t.taskId}_${t.dueDate}`,
          title: `Overdue Task: ${t.title}`,
          message: `Due date was ${t.dueDate}. Consider rescheduling or completing it.`,
          scheduledAt: t.dueDate,
        });
        if (id) createdIds.push({ id, title: `Overdue Task: ${t.title}`, message: `Was due ${t.dueDate}` });
      } else if (t.status !== 'Completed' && t.dueDate === today) {
        const id = upsertNotification(userId, {
          entityType: 'task',
          entityId: t.taskId,
          sourceKey: `due_today_${t.taskId}_${today}`,
          title: `Task Due Today: ${t.title}`,
          message: `Priority: ${t.priority}${t.dueTime ? ` at ${t.dueTime}` : ''}.`,
          scheduledAt: today,
        });
        if (id) createdIds.push({ id, title: `Task Due Today: ${t.title}`, message: `Priority ${t.priority}` });
      }
    }
  }

  const events = listEvents(userId);
  for (const ev of events) {
    if (!ev.reminderAt) continue;
    const remTime = new Date(ev.reminderAt);
    const startTime = new Date(ev.startTime);
    if (remTime <= now && startTime >= new Date(now.getTime() - 3600 * 1000)) {
      const id = upsertNotification(userId, {
        entityType: 'event',
        entityId: ev.eventId,
        sourceKey: `event_rem_${ev.eventId}_${ev.reminderAt}`,
        title: `Upcoming Event: ${ev.title}`,
        message: `Starts at ${new Date(ev.startTime).toLocaleString()}.`,
        scheduledAt: ev.reminderAt,
      });
      if (id) createdIds.push({ id, title: `Upcoming Event: ${ev.title}`, message: `Starts at ${ev.startTime}` });
    }
  }

  if (prefs.goalDeadlineAlerts !== false) {
    const goals = listGoals(userId, { status: 'active' });
    for (const g of goals) {
      if (g.targetDate && g.targetDate >= today && g.targetDate <= soonDate) {
        const id = upsertNotification(userId, {
          entityType: 'goal',
          entityId: g.goalId,
          sourceKey: `goal_due_${g.goalId}_${g.targetDate}`,
          title: `Goal Deadline Approaching: ${g.goalName}`,
          message: `Target date is ${g.targetDate} (${g.progress}% complete).`,
          scheduledAt: g.targetDate,
        });
        if (id) createdIds.push({ id, title: `Goal Deadline: ${g.goalName}`, message: `Target ${g.targetDate}` });
      }
    }
  }

  if (prefs.habitReminders !== false) {
    const habits = listHabits(userId, timezone).filter((h) => h.activeStatus && !h.completedToday && h.reminderTime);
    for (const h of habits) {
      const id = upsertNotification(userId, {
        entityType: 'habit',
        entityId: h.habitId,
        sourceKey: `habit_rem_${h.habitId}_${today}`,
        title: `Habit Reminder: ${h.habitName}`,
        message: `Scheduled around ${h.reminderTime}. Keep your ${h.currentStreak}-day streak going!`,
        scheduledAt: `${today}T${h.reminderTime}`,
      });
      if (id) createdIds.push({ id, title: `Habit Reminder: ${h.habitName}`, message: `Scheduled ${h.reminderTime}` });
    }
  }

  if (prefs.emailReminders && isSmtpConfigured() && createdIds.length > 0) {
    // Send at most the newest alert email to avoid flooding
    const latest = createdIds[0];
    try {
      await sendReminderEmail({
        to: profile.email,
        name: profile.name,
        title: latest.title,
        message: latest.message,
      });
    } catch {
      // Do not fail in-app notification sync if SMTP fails transiently
    }
  }
}

export async function listNotifications(userId, timezone = 'UTC') {
  await syncNotifications(userId, timezone);
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY read_status ASC, created_at DESC LIMIT 100')
    .all(userId);
  const items = rows.map(mapNotification);
  const unreadCount = items.filter((n) => !n.readStatus).length;
  return { items, unreadCount };
}

export function markNotificationRead(userId, notificationId) {
  const db = getDb();
  db.prepare('UPDATE notifications SET read_status = 1 WHERE notification_id = ? AND user_id = ?').run(
    notificationId,
    userId
  );
  return { updated: true };
}

export function markAllNotificationsRead(userId) {
  const db = getDb();
  db.prepare('UPDATE notifications SET read_status = 1 WHERE user_id = ? AND read_status = 0').run(userId);
  return { updated: true };
}

export function deleteNotification(userId, notificationId) {
  const db = getDb();
  db.prepare('DELETE FROM notifications WHERE notification_id = ? AND user_id = ?').run(
    notificationId,
    userId
  );
  return { deleted: true };
}

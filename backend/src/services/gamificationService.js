import { getDb } from '../config/db.js';
import { getRawSetting } from './settingsService.js';
import { nowIso } from '../utils/dates.js';

export const ACHIEVEMENTS = [
  {
    key: 'first_step',
    name: 'First Step',
    description: 'Complete your first task.',
    points: 20,
  },
  {
    key: 'consistent_learner',
    name: 'Consistent Learner',
    description: 'Maintain a 7-day habit streak.',
    points: 50,
  },
  {
    key: 'goal_getter',
    name: 'Goal Getter',
    description: 'Complete your first goal.',
    points: 75,
  },
  {
    key: 'productivity_star',
    name: 'Productivity Star',
    description: 'Complete 50 tasks.',
    points: 150,
  },
  {
    key: 'deep_focus',
    name: 'Deep Focus',
    description: 'Complete 5 focus timer sessions.',
    points: 40,
  },
];

export function awardPoints(userId, points) {
  if (!getRawSetting('gamification_enabled')) return;
  const db = getDb();
  const user = db.prepare('SELECT gamification_enabled FROM users WHERE user_id = ?').get(userId);
  if (!user || !user.gamification_enabled) return;
  db.prepare('UPDATE users SET points = points + ? WHERE user_id = ?').run(points, userId);
}

export function unlockAchievement(userId, key) {
  if (!getRawSetting('gamification_enabled')) return null;
  const db = getDb();
  const user = db.prepare('SELECT gamification_enabled FROM users WHERE user_id = ?').get(userId);
  if (!user || !user.gamification_enabled) return null;

  const def = ACHIEVEMENTS.find((a) => a.key === key);
  if (!def) return null;

  const existing = db
    .prepare('SELECT id FROM user_achievements WHERE user_id = ? AND achievement_key = ?')
    .get(userId, key);
  if (existing) return null;

  db.prepare(
    'INSERT INTO user_achievements (user_id, achievement_key, unlocked_at) VALUES (?, ?, ?)'
  ).run(userId, key, nowIso());
  awardPoints(userId, def.points);
  return def;
}

export function evaluateTaskAchievements(userId) {
  const db = getDb();
  const completedCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE user_id = ? AND status = 'Completed'")
    .get(userId).cnt;

  const unlocked = [];
  if (completedCount >= 1) {
    const a = unlockAchievement(userId, 'first_step');
    if (a) unlocked.push(a);
  }
  if (completedCount >= 50) {
    const a = unlockAchievement(userId, 'productivity_star');
    if (a) unlocked.push(a);
  }
  return unlocked;
}

export function evaluateGoalAchievements(userId) {
  const db = getDb();
  const completedCount = db
    .prepare("SELECT COUNT(*) AS cnt FROM goals WHERE user_id = ? AND status = 'completed'")
    .get(userId).cnt;
  if (completedCount >= 1) {
    return unlockAchievement(userId, 'goal_getter');
  }
  return null;
}

export function evaluateHabitAchievements(userId, bestStreak) {
  if (bestStreak >= 7) {
    return unlockAchievement(userId, 'consistent_learner');
  }
  return null;
}

export function evaluateFocusAchievements(userId) {
  const db = getDb();
  const cnt = db
    .prepare("SELECT COUNT(*) AS cnt FROM focus_sessions WHERE user_id = ? AND session_type = 'focus' AND completed = 1")
    .get(userId).cnt;
  if (cnt >= 5) {
    return unlockAchievement(userId, 'deep_focus');
  }
  return null;
}

export function getUserGamificationSummary(userId) {
  const db = getDb();
  const user = db.prepare('SELECT points, gamification_enabled FROM users WHERE user_id = ?').get(userId);
  const rows = db
    .prepare('SELECT achievement_key, unlocked_at FROM user_achievements WHERE user_id = ?')
    .all(userId);
  const unlockedMap = new Map(rows.map((r) => [r.achievement_key, r.unlocked_at]));

  return {
    enabled: Boolean(getRawSetting('gamification_enabled') && user?.gamification_enabled),
    points: user?.points || 0,
    achievements: ACHIEVEMENTS.map((a) => ({
      ...a,
      unlocked: unlockedMap.has(a.key),
      unlockedAt: unlockedMap.get(a.key) || null,
    })),
  };
}

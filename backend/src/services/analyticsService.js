import { listTasks, getRecommendedNextTasks } from './taskService.js';
import { listEvents } from './eventService.js';
import { listHabits } from './habitService.js';
import { listGoals } from './goalService.js';
import { listFocusSessions } from './focusService.js';
import { getUserGamificationSummary } from './gamificationService.js';
import { addDaysToDateStr, getTodayInTimezone } from '../utils/dates.js';

export function getDashboardSummary(userId, timezone = 'UTC') {
  const today = getTodayInTimezone(timezone);
  const tasks = listTasks(userId);
  const events = listEvents(userId);
  const habits = listHabits(userId, timezone);
  const goals = listGoals(userId);
  const focusSessions = listFocusSessions(userId, { limit: 100 });
  const gamification = getUserGamificationSummary(userId);

  const todaysTasks = tasks.filter((t) => t.dueDate === today);
  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const pendingTasks = tasks.filter((t) => t.status !== 'Completed');
  const overdueTasks = pendingTasks.filter((t) => t.dueDate && t.dueDate < today);

  const nowIsoStr = new Date().toISOString();
  const upcomingEvents = events.filter((e) => e.endTime >= nowIsoStr).slice(0, 6);

  const activeHabits = habits.filter((h) => h.activeStatus);
  const activeGoals = goals.filter((g) => g.status === 'active');

  // Last 7 days daily completion trend
  const weeklyTrend = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = addDaysToDateStr(today, -i);
    const completedOnDay = completedTasks.filter(
      (t) => t.completedAt && getTodayInTimezone(timezone, new Date(t.completedAt)) === d
    ).length;
    const focusOnDay = focusSessions
      .filter((s) => s.sessionType === 'focus' && s.completed && getTodayInTimezone(timezone, new Date(s.startedAt)) === d)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
    weeklyTrend.push({
      date: d,
      tasksCompleted: completedOnDay,
      focusMinutes: focusOnDay,
    });
  }

  const weeklyTasksCompleted = weeklyTrend.reduce((acc, x) => acc + x.tasksCompleted, 0);
  const weeklyFocusMinutes = weeklyTrend.reduce((acc, x) => acc + x.focusMinutes, 0);

  return {
    today,
    stats: {
      totalTasks: tasks.length,
      tasksToday: todaysTasks.length,
      completedToday: todaysTasks.filter((t) => t.status === 'Completed').length,
      totalCompleted: completedTasks.length,
      pendingCount: pendingTasks.length,
      overdueCount: overdueTasks.length,
      activeHabitsCount: activeHabits.length,
      habitsCompletedToday: activeHabits.filter((h) => h.completedToday).length,
      activeGoalsCount: activeGoals.length,
      completedGoalsCount: goals.filter((g) => g.status === 'completed').length,
      upcomingEventsCount: upcomingEvents.length,
      weeklyTasksCompleted,
      weeklyFocusHours: Number((weeklyFocusMinutes / 60).toFixed(1)),
    },
    upcomingEvents,
    activeGoals: activeGoals.slice(0, 4),
    habits: activeHabits.slice(0, 6),
    recommendedTasks: getRecommendedNextTasks(userId, timezone, 5),
    weeklyTrend,
    gamification,
  };
}

export function getProductivityAnalytics(userId, { range = 'week', timezone = 'UTC' } = {}) {
  const days = range === 'month' ? 30 : 7;
  const today = getTodayInTimezone(timezone);
  const startDate = addDaysToDateStr(today, -(days - 1));

  const tasks = listTasks(userId);
  const habits = listHabits(userId, timezone);
  const goals = listGoals(userId);
  const focusSessions = listFocusSessions(userId, { limit: 200 });

  const dailySeries = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = addDaysToDateStr(today, -i);
    const completedTasks = tasks.filter(
      (t) => t.status === 'Completed' && t.completedAt && getTodayInTimezone(timezone, new Date(t.completedAt)) === d
    ).length;
    const habitCompletions = habits.filter((h) => h.completedDates.includes(d)).length;
    const focusMinutes = focusSessions
      .filter((s) => s.sessionType === 'focus' && s.completed && getTodayInTimezone(timezone, new Date(s.startedAt)) === d)
      .reduce((acc, s) => acc + s.durationMinutes, 0);

    dailySeries.push({
      date: d,
      tasksCompleted: completedTasks,
      habitCompletions,
      focusMinutes,
    });
  }

  const tasksCompletedInRange = dailySeries.reduce((a, b) => a + b.tasksCompleted, 0);
  const totalFocusMinutes = dailySeries.reduce((a, b) => a + b.focusMinutes, 0);
  const pendingTasks = tasks.filter((t) => t.status !== 'Completed');
  const overdueCount = pendingTasks.filter((t) => t.dueDate && t.dueDate < today).length;

  // Category breakdown
  const categoryMap = new Map();
  for (const t of tasks) {
    const label = t.categoryName || 'Uncategorized';
    if (!categoryMap.has(label)) {
      categoryMap.set(label, { category: label, total: 0, completed: 0, pending: 0 });
    }
    const entry = categoryMap.get(label);
    entry.total += 1;
    if (t.status === 'Completed') entry.completed += 1;
    else entry.pending += 1;
  }

  // Priority breakdown of pending tasks
  const pendingByPriority = {
    High: pendingTasks.filter((t) => t.priority === 'High').length,
    Medium: pendingTasks.filter((t) => t.priority === 'Medium').length,
    Low: pendingTasks.filter((t) => t.priority === 'Low').length,
  };

  const activeHabits = habits.filter((h) => h.activeStatus);
  const avgHabitConsistency = activeHabits.length
    ? Math.round(
        activeHabits.reduce((sum, h) => sum + (range === 'month' ? h.monthlyRate : h.weeklyRate), 0) /
          activeHabits.length
      )
    : 0;

  const avgGoalProgress = goals.length
    ? Math.round(goals.reduce((sum, g) => sum + g.progress, 0) / goals.length)
    : 0;

  return {
    range,
    startDate,
    endDate: today,
    summary: {
      tasksCompleted: tasksCompletedInRange,
      pendingTasks: pendingTasks.length,
      overdueTasks: overdueCount,
      habitConsistencyPercent: avgHabitConsistency,
      goalsCompleted: goals.filter((g) => g.status === 'completed').length,
      totalGoals: goals.length,
      averageGoalProgressPercent: avgGoalProgress,
      focusHours: Number((totalFocusMinutes / 60).toFixed(1)),
      focusSessionsCount: focusSessions.filter(
        (s) =>
          s.sessionType === 'focus' &&
          s.completed &&
          getTodayInTimezone(timezone, new Date(s.startedAt)) >= startDate
      ).length,
    },
    dailySeries,
    categoryBreakdown: Array.from(categoryMap.values()),
    pendingByPriority,
    habitConsistencyDetails: activeHabits.map((h) => ({
      habitId: h.habitId,
      habitName: h.habitName,
      currentStreak: h.currentStreak,
      bestStreak: h.bestStreak,
      rate: range === 'month' ? h.monthlyRate : h.weeklyRate,
    })),
    metricExplanations: {
      tasksCompleted: `Total tasks marked Completed between ${startDate} and ${today}.`,
      habitConsistencyPercent: `Average ${range === 'month' ? '30-day' : '7-day'} completion rate across all active habits respecting each habit's schedule.`,
      focusHours: `Sum of completed Focus Timer sessions (excluding breaks) between ${startDate} and ${today}, divided by 60.`,
      averageGoalProgressPercent: 'Mean milestone-based completion percentage across all your goals.',
    },
  };
}

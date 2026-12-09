import { getAiConfig } from './settingsService.js';
import { createGoal, listGoals } from './goalService.js';
import { createTask, getRecommendedNextTasks, listTasks } from './taskService.js';
import { createEvent, listEvents } from './eventService.js';
import { createHabit, listHabits } from './habitService.js';
import { listJournalEntries } from './journalService.js';
import { getProductivityAnalytics } from './analyticsService.js';
import { AppError } from '../utils/errors.js';
import { addDaysToDateStr, getTodayInTimezone } from '../utils/dates.js';

function assertAiEnabled() {
  const cfg = getAiConfig();
  if (!cfg.enabled) {
    throw new AppError(403, 'In-App AI Planner is currently disabled by the administrator.', 'AI_DISABLED');
  }
  return cfg;
}

async function tryExternalLlmJson(cfg, systemPrompt, userPrompt) {
  if (!cfg || cfg.provider === 'builtin' || !cfg.apiKey) return null;

  try {
    if (cfg.provider === 'openai_compatible') {
      const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      return text ? JSON.parse(text) : null;
    }

    if (cfg.provider === 'gemini') {
      const model = cfg.model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}\n\nRespond strictly with valid JSON.` }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text ? JSON.parse(text) : null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Generates a structured Goal -> Milestones -> Tasks -> Habit preview without saving until approved.
 */
export async function generateGoalPlan(userId, { prompt, days = 7, targetDate = null }, timezone = 'UTC') {
  const cfg = assertAiEnabled();
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) {
    throw new AppError(400, 'Please enter a goal or learning objective to plan.', 'VALIDATION_ERROR');
  }
  const horizonDays = Math.min(60, Math.max(3, Number(days || 7)));
  const today = getTodayInTimezone(timezone);
  const computedTarget = targetDate || addDaysToDateStr(today, horizonDays);

  const llmPlan = await tryExternalLlmJson(
    cfg,
    'You are LifeFlow AI Planner. Return JSON with keys: goalName (string), description (string), horizon ("short_term"|"long_term"), milestones (array of {title, dueDate}), tasks (array of {title, priority: "High"|"Medium"|"Low", dueDate, estimatedMinutes}), suggestedHabit ({habitName, frequency: "daily"}).',
    `Create a practical ${horizonDays}-day execution plan starting ${today} for: ${cleanPrompt}`
  );

  if (llmPlan && llmPlan.goalName && Array.isArray(llmPlan.tasks)) {
    return { source: cfg.provider, targetDate: computedTarget, ...llmPlan };
  }

  // Deterministic offline LifeFlow Intelligence Engine
  const topic = cleanPrompt.replace(/^(i want to|help me|plan to)\s+/i, '').trim();
  const milestones = [
    { title: `Foundation & setup for: ${topic}`, dueDate: addDaysToDateStr(today, Math.max(1, Math.floor(horizonDays * 0.25))) },
    { title: `Core practice & guided exercises`, dueDate: addDaysToDateStr(today, Math.max(2, Math.floor(horizonDays * 0.55))) },
    { title: `Applied mini-project or milestone test`, dueDate: addDaysToDateStr(today, Math.max(3, Math.floor(horizonDays * 0.85))) },
    { title: `Final review & consolidation`, dueDate: computedTarget },
  ];

  const tasks = [];
  const stepCount = Math.min(7, horizonDays);
  const focusTemplates = [
    `Define scope, resources & environment for ${topic}`,
    `Study fundamentals & take structured notes on ${topic}`,
    `Complete hands-on practice session #1 (${topic})`,
    `Mid-point check-in & solve weak areas in ${topic}`,
    `Deep practice & build practical artifact for ${topic}`,
    `Review notes, test retention & refine ${topic}`,
    `Final wrap-up & retrospective on ${topic}`,
  ];

  for (let i = 0; i < stepCount; i += 1) {
    tasks.push({
      title: focusTemplates[i % focusTemplates.length],
      priority: i === 0 || i === stepCount - 1 ? 'High' : 'Medium',
      dueDate: addDaysToDateStr(today, i),
      estimatedMinutes: 45,
    });
  }

  return {
    source: 'builtin',
    goalName: topic.length > 72 ? `${topic.slice(0, 69)}...` : topic,
    description: `AI-structured ${horizonDays}-day execution plan starting ${today}.`,
    horizon: horizonDays > 21 ? 'long_term' : 'short_term',
    targetDate: computedTarget,
    milestones,
    tasks,
    suggestedHabit: {
      habitName: `Daily 30m focus on ${topic.slice(0, 40)}`,
      frequency: 'daily',
    },
  };
}

export function applyGoalPlan(userId, plan, timezone = 'UTC') {
  assertAiEnabled();
  if (!plan?.goalName) {
    throw new AppError(400, 'Approved plan must include goalName', 'VALIDATION_ERROR');
  }

  const createdGoal = createGoal(userId, {
    goalName: plan.goalName,
    description: plan.description || '',
    horizon: plan.horizon || 'short_term',
    targetDate: plan.targetDate || null,
    milestones: Array.isArray(plan.milestones) ? plan.milestones : [],
  });

  const createdTasks = [];
  if (Array.isArray(plan.tasks)) {
    for (const t of plan.tasks.slice(0, 20)) {
      if (!t?.title) continue;
      createdTasks.push(
        createTask(userId, {
          title: t.title,
          priority: t.priority || 'Medium',
          dueDate: t.dueDate || null,
          estimatedMinutes: t.estimatedMinutes || 30,
          goalId: createdGoal.goalId,
        })
      );
    }
  }

  let createdHabit = null;
  if (plan.includeHabit && plan.suggestedHabit?.habitName) {
    createdHabit = createHabit(
      userId,
      {
        habitName: plan.suggestedHabit.habitName,
        frequency: plan.suggestedHabit.frequency || 'daily',
        goalId: createdGoal.goalId,
      },
      timezone
    );
  }

  return { goal: createdGoal, tasks: createdTasks, habit: createdHabit };
}

/**
 * Proposes conflict-free calendar time blocks for top-priority pending tasks on a given date.
 */
export function generateDailySchedule(userId, { date, startHour = 9, endHour = 20 } = {}, timezone = 'UTC') {
  assertAiEnabled();
  const targetDate = date || getTodayInTimezone(timezone);
  const dayStart = new Date(`${targetDate}T00:00:00Z`).toISOString();
  const dayEnd = new Date(`${targetDate}T23:59:59Z`).toISOString();

  const existingEvents = listEvents(userId, { start: dayStart, end: dayEnd });
  const recommended = getRecommendedNextTasks(userId, timezone, 8);

  const busyRanges = existingEvents.map((e) => ({
    startMin: new Date(e.startTime).getUTCHours() * 60 + new Date(e.startTime).getUTCMinutes(),
    endMin: new Date(e.endTime).getUTCHours() * 60 + new Date(e.endTime).getUTCMinutes(),
  }));

  const proposedBlocks = [];
  let cursorMin = Math.max(6, Number(startHour || 9)) * 60;
  const maxMin = Math.min(23, Number(endHour || 20)) * 60;

  for (const task of recommended) {
    const duration = Math.min(120, Math.max(20, Number(task.estimatedMinutes || 30)));
    while (cursorMin + duration <= maxMin) {
      const overlaps = busyRanges.some(
        (b) => !(cursorMin + duration <= b.startMin || cursorMin >= b.endMin)
      );
      if (!overlaps) {
        const sh = String(Math.floor(cursorMin / 60)).padStart(2, '0');
        const sm = String(cursorMin % 60).padStart(2, '0');
        const eh = String(Math.floor((cursorMin + duration) / 60)).padStart(2, '0');
        const em = String((cursorMin + duration) % 60).padStart(2, '0');
        proposedBlocks.push({
          taskId: task.taskId,
          title: task.title,
          priority: task.priority,
          startTime: `${targetDate}T${sh}:${sm}:00.000Z`,
          endTime: `${targetDate}T${eh}:${em}:00.000Z`,
          durationMinutes: duration,
        });
        busyRanges.push({ startMin: cursorMin, endMin: cursorMin + duration + 10 });
        cursorMin += duration + 10;
        break;
      }
      cursorMin += 15;
    }
  }

  return {
    date: targetDate,
    existingEventsCount: existingEvents.length,
    proposedBlocks,
  };
}

export function applyDailySchedule(userId, blocks = []) {
  assertAiEnabled();
  const created = [];
  for (const b of blocks.slice(0, 15)) {
    if (!b?.title || !b?.startTime || !b?.endTime) continue;
    created.push(
      createEvent(userId, {
        title: b.title,
        description: `AI-scheduled task (${b.priority || 'Medium'} priority)`,
        startTime: b.startTime,
        endTime: b.endTime,
        taskId: b.taskId || null,
        reminderMinutesBefore: 15,
      })
    );
  }
  return { scheduledCount: created.length, events: created };
}

export function generateWeeklyReview(userId, timezone = 'UTC') {
  assertAiEnabled();
  const analytics = getProductivityAnalytics(userId, { range: 'week', timezone });
  const goals = listGoals(userId, { status: 'active' });
  const habits = listHabits(userId, timezone).filter((h) => h.activeStatus);
  const tasks = listTasks(userId);
  const today = getTodayInTimezone(timezone);
  const overdue = tasks.filter((t) => t.status !== 'Completed' && t.dueDate && t.dueDate < today);
  const journal = listJournalEntries(userId, { limit: 7 });

  const highlights = [];
  if (analytics.summary.tasksCompleted > 0) {
    highlights.push(`Completed ${analytics.summary.tasksCompleted} tasks over the past 7 days.`);
  }
  if (analytics.summary.focusHours > 0) {
    highlights.push(`Logged ${analytics.summary.focusHours} hours of deep focus.`);
  }
  if (habits.length > 0) {
    const topHabit = [...habits].sort((a, b) => b.currentStreak - a.currentStreak)[0];
    highlights.push(
      `Habit consistency averaged ${analytics.summary.habitConsistencyPercent}% (top streak: "${topHabit.habitName}" at ${topHabit.currentStreak}d).`
    );
  }
  if (journal.length > 0) {
    highlights.push(`Recorded ${journal.length} journal reflections this week.`);
  }

  const recommendations = [];
  if (overdue.length > 0) {
    recommendations.push(`Triage or reschedule ${overdue.length} overdue task(s), starting with "${overdue[0].title}".`);
  }
  if (analytics.summary.habitConsistencyPercent < 70 && habits.length > 0) {
    recommendations.push('Set explicit reminder times on lower-consistency habits to protect your streaks.');
  }
  if (goals.length > 0) {
    const stalled = goals.find((g) => g.progress < 25);
    if (stalled) {
      recommendations.push(`Break down "${stalled.goalName}" (${stalled.progress}%) into smaller tasks this week.`);
    }
  }
  if (recommendations.length === 0) {
    recommendations.push('Momentum looks strong! Consider scheduling a 50-minute deep work block for your top goal.');
  }

  return {
    period: `${analytics.startDate} to ${analytics.endDate}`,
    summary: analytics.summary,
    highlights,
    recommendations,
    overdueTasks: overdue.slice(0, 5),
    recentJournalThemes: journal.slice(0, 5).map((j) => ({
      date: j.entryDate,
      mood: j.mood,
      learned: j.learned,
      accomplished: j.accomplished,
    })),
  };
}

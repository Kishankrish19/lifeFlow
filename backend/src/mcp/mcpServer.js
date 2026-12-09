import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { checkMcpPermission, logMcpAudit } from '../services/mcpTokenService.js';
import { getDashboardSummary, getProductivityAnalytics } from '../services/analyticsService.js';
import {
  addSubtask,
  createTask,
  deleteTask,
  getRecommendedNextTasks,
  listTasks,
  toggleTaskCompletion,
  updateSubtask,
  updateTask,
} from '../services/taskService.js';
import { createEvent, deleteEvent, listEvents, updateEvent } from '../services/eventService.js';
import { createHabit, deleteHabit, listHabits, toggleHabitLog, updateHabit } from '../services/habitService.js';
import {
  addMilestone,
  createGoal,
  deleteGoal,
  listGoals,
  updateGoal,
  updateMilestone,
} from '../services/goalService.js';
import { createNote, deleteNote, listNotes, updateNote } from '../services/noteService.js';
import {
  getJournalEntryByDate,
  listJournalEntries,
  upsertJournalEntry,
} from '../services/journalService.js';
import { listFocusSessions, recordFocusSession } from '../services/focusService.js';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../services/categoryService.js';
import { listNotifications, markNotificationRead } from '../services/notificationService.js';
import {
  applyDailySchedule,
  applyGoalPlan,
  generateDailySchedule,
  generateGoalPlan,
  generateWeeklyReview,
} from '../services/aiService.js';

export function createLifeFlowMcpServer(authContext) {
  const server = new McpServer({
    name: 'lifeflow-mcp',
    version: '2.0.0',
  });

  async function executeTool({
    toolName,
    actionType,
    moduleName,
    summary,
    isBulk = false,
    isDelete = false,
    fn,
  }) {
    const perm = checkMcpPermission(authContext, { actionType, moduleName, isBulk, isDelete });
    if (!perm.allowed) {
      logMcpAudit({
        userId: authContext.userId,
        mcpTokenId: authContext.mcpTokenId,
        toolName,
        actionType,
        moduleName,
        summary: `${summary} (${perm.reason})`,
        status: 'denied',
      });
      return {
        isError: true,
        content: [{ type: 'text', text: `Permission denied: ${perm.reason}` }],
      };
    }

    try {
      const result = await fn();
      logMcpAudit({
        userId: authContext.userId,
        mcpTokenId: authContext.mcpTokenId,
        toolName,
        actionType,
        moduleName,
        summary,
        status: 'success',
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      logMcpAudit({
        userId: authContext.userId,
        mcpTokenId: authContext.mcpTokenId,
        toolName,
        actionType,
        moduleName,
        summary: `${summary} (error: ${err.message})`,
        status: 'error',
      });
      return {
        isError: true,
        content: [{ type: 'text', text: err.message }],
      };
    }
  }

  // ---- READ & ANALYSIS TOOLS ----
  server.registerTool(
    'get_dashboard_overview',
    {
      description: 'Fetch dashboard summary: today tasks, overdue items, upcoming events, habits, active goals, and smart priority queue.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      executeTool({
        toolName: 'get_dashboard_overview',
        actionType: 'read',
        moduleName: 'dashboard',
        summary: 'Fetched dashboard overview',
        fn: () => getDashboardSummary(authContext.userId, authContext.timezone),
      })
  );

  server.registerTool(
    'analyze_productivity',
    {
      description: 'Analyze weekly or monthly productivity metrics, completion rates, category breakdown, habit consistency, goal progress, and focus hours.',
      inputSchema: { range: z.enum(['week', 'month']).optional().default('week') },
      annotations: { readOnlyHint: true },
    },
    async ({ range }) =>
      executeTool({
        toolName: 'analyze_productivity',
        actionType: 'read',
        moduleName: 'analytics',
        summary: `Analyzed ${range || 'week'} productivity`,
        fn: () => getProductivityAnalytics(authContext.userId, { range, timezone: authContext.timezone }),
      })
  );

  server.registerTool(
    'ai_generate_weekly_review',
    {
      description: 'Synthesize a cross-module weekly productivity review with highlights, overdue bottlenecks, journal themes, and recommendations.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      executeTool({
        toolName: 'ai_generate_weekly_review',
        actionType: 'read',
        moduleName: 'analytics',
        summary: 'Generated cross-module weekly review',
        fn: () => generateWeeklyReview(authContext.userId, authContext.timezone),
      })
  );

  server.registerTool(
    'query_categories',
    {
      description: 'List user task categories.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      executeTool({
        toolName: 'query_categories',
        actionType: 'read',
        moduleName: 'categories',
        summary: 'Queried categories',
        fn: () => listCategories(authContext.userId),
      })
  );

  server.registerTool(
    'query_tasks',
    {
      description: 'List and filter tasks by status, priority, categoryId, goalId, dueDate, or search query.',
      inputSchema: {
        status: z.enum(['all', 'Pending', 'In Progress', 'Completed']).optional(),
        priority: z.enum(['all', 'High', 'Medium', 'Low']).optional(),
        categoryId: z.number().int().optional(),
        goalId: z.number().int().optional(),
        dueDate: z.string().optional(),
        search: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      executeTool({
        toolName: 'query_tasks',
        actionType: 'read',
        moduleName: 'tasks',
        summary: `Queried tasks (${JSON.stringify(args)})`,
        fn: () => listTasks(authContext.userId, args),
      })
  );

  server.registerTool(
    'get_recommended_tasks',
    {
      description: 'Return smart-prioritized next tasks scored by deadline urgency, priority, duration, and status.',
      inputSchema: { limit: z.number().int().min(1).max(20).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) =>
      executeTool({
        toolName: 'get_recommended_tasks',
        actionType: 'read',
        moduleName: 'tasks',
        summary: 'Fetched smart prioritized tasks',
        fn: () => getRecommendedNextTasks(authContext.userId, authContext.timezone, limit || 5),
      })
  );

  server.registerTool(
    'query_events',
    {
      description: 'List calendar events optionally filtered by ISO start/end range.',
      inputSchema: { start: z.string().optional(), end: z.string().optional() },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      executeTool({
        toolName: 'query_events',
        actionType: 'read',
        moduleName: 'events',
        summary: 'Queried calendar events',
        fn: () => listEvents(authContext.userId, args),
      })
  );

  server.registerTool(
    'query_habits',
    {
      description: 'List habits along with current streaks, best streaks, weekly/monthly consistency rates, and completion dates.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      executeTool({
        toolName: 'query_habits',
        actionType: 'read',
        moduleName: 'habits',
        summary: 'Queried habits and streaks',
        fn: () => listHabits(authContext.userId, authContext.timezone),
      })
  );

  server.registerTool(
    'query_goals',
    {
      description: 'List personal goals and their milestones.',
      inputSchema: { status: z.enum(['all', 'active', 'completed', 'paused']).optional() },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      executeTool({
        toolName: 'query_goals',
        actionType: 'read',
        moduleName: 'goals',
        summary: 'Queried goals',
        fn: () => listGoals(authContext.userId, args),
      })
  );

  server.registerTool(
    'query_notes',
    {
      description: 'Search and read user notes.',
      inputSchema: { search: z.string().optional(), category: z.string().optional(), tag: z.string().optional() },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      executeTool({
        toolName: 'query_notes',
        actionType: 'read',
        moduleName: 'notes',
        summary: 'Queried notes',
        fn: () => listNotes(authContext.userId, args),
      })
  );

  server.registerTool(
    'query_journal',
    {
      description: 'Fetch a specific journal entry by date (YYYY-MM-DD) or recent journal entries.',
      inputSchema: { date: z.string().optional(), search: z.string().optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ date, search }) =>
      executeTool({
        toolName: 'query_journal',
        actionType: 'read',
        moduleName: 'journal',
        summary: date ? `Read journal for ${date}` : 'Listed recent journal entries',
        fn: () =>
          date
            ? getJournalEntryByDate(authContext.userId, date)
            : listJournalEntries(authContext.userId, { search, limit: 30 }),
      })
  );

  server.registerTool(
    'query_focus_sessions',
    {
      description: 'List recent completed Pomodoro/focus sessions.',
      inputSchema: { limit: z.number().int().min(1).max(100).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) =>
      executeTool({
        toolName: 'query_focus_sessions',
        actionType: 'read',
        moduleName: 'analytics',
        summary: 'Queried focus sessions',
        fn: () => listFocusSessions(authContext.userId, { limit }),
      })
  );

  server.registerTool(
    'query_notifications',
    {
      description: 'Sync and list user reminders/notifications (upcoming events, overdue tasks, habits, goals).',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () =>
      executeTool({
        toolName: 'query_notifications',
        actionType: 'read',
        moduleName: 'notifications',
        summary: 'Queried notifications',
        fn: () => listNotifications(authContext.userId, authContext.timezone),
      })
  );

  // ---- WRITE / ALTER TOOLS ----
  server.registerTool(
    'create_category',
    {
      description: 'Create a task category.',
      inputSchema: { name: z.string().min(1), color: z.string().optional() },
    },
    async (args) =>
      executeTool({
        toolName: 'create_category',
        actionType: 'write',
        moduleName: 'categories',
        summary: `Create category: ${args.name}`,
        fn: () => createCategory(authContext.userId, args),
      })
  );

  server.registerTool(
    'update_category',
    {
      description: 'Update a task category name or color.',
      inputSchema: { categoryId: z.number().int(), name: z.string().optional(), color: z.string().optional() },
    },
    async ({ categoryId, ...updates }) =>
      executeTool({
        toolName: 'update_category',
        actionType: 'write',
        moduleName: 'categories',
        summary: `Update category #${categoryId}`,
        fn: () => updateCategory(authContext.userId, categoryId, updates),
      })
  );

  server.registerTool(
    'delete_category',
    {
      description: 'Delete a category (requires both writes and deletes enabled).',
      inputSchema: { categoryId: z.number().int() },
    },
    async ({ categoryId }) =>
      executeTool({
        toolName: 'delete_category',
        actionType: 'write',
        moduleName: 'categories',
        summary: `Delete category #${categoryId}`,
        isDelete: true,
        fn: () => deleteCategory(authContext.userId, categoryId),
      })
  );

  server.registerTool(
    'create_task',
    {
      description: 'Create a new task for the user.',
      inputSchema: {
        title: z.string().min(1),
        description: z.string().optional(),
        priority: z.enum(['High', 'Medium', 'Low']).optional(),
        dueDate: z.string().optional(),
        dueTime: z.string().optional(),
        estimatedMinutes: z.number().int().optional(),
        categoryId: z.number().int().optional(),
        goalId: z.number().int().optional(),
        subtasks: z.array(z.string()).optional(),
      },
    },
    async (args) =>
      executeTool({
        toolName: 'create_task',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Create task: ${args.title}`,
        fn: () => createTask(authContext.userId, args),
      })
  );

  server.registerTool(
    'update_task',
    {
      description: 'Update an existing task.',
      inputSchema: {
        taskId: z.number().int(),
        title: z.string().optional(),
        description: z.string().optional(),
        priority: z.enum(['High', 'Medium', 'Low']).optional(),
        status: z.enum(['Pending', 'In Progress', 'Completed']).optional(),
        dueDate: z.string().nullable().optional(),
        dueTime: z.string().nullable().optional(),
        categoryId: z.number().int().nullable().optional(),
        goalId: z.number().int().nullable().optional(),
      },
    },
    async ({ taskId, ...updates }) =>
      executeTool({
        toolName: 'update_task',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Update task #${taskId}`,
        fn: () => updateTask(authContext.userId, taskId, updates, authContext.timezone),
      })
  );

  server.registerTool(
    'bulk_update_tasks',
    {
      description: 'Batch-update multiple tasks (requires Admin MCP writes + bulk operations enabled).',
      inputSchema: {
        taskIds: z.array(z.number().int()).min(1).max(25),
        status: z.enum(['Pending', 'In Progress', 'Completed']).optional(),
        priority: z.enum(['High', 'Medium', 'Low']).optional(),
        dueDate: z.string().nullable().optional(),
      },
    },
    async ({ taskIds, ...updates }) =>
      executeTool({
        toolName: 'bulk_update_tasks',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Bulk update ${taskIds.length} tasks`,
        isBulk: true,
        fn: () => taskIds.map((id) => updateTask(authContext.userId, id, updates, authContext.timezone)),
      })
  );

  server.registerTool(
    'toggle_task_completion',
    {
      description: 'Mark a task Completed or Pending (triggers recurring next occurrence if applicable).',
      inputSchema: { taskId: z.number().int() },
    },
    async ({ taskId }) =>
      executeTool({
        toolName: 'toggle_task_completion',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Toggle completion for task #${taskId}`,
        fn: () => toggleTaskCompletion(authContext.userId, taskId, authContext.timezone),
      })
  );

  server.registerTool(
    'add_subtask',
    {
      description: 'Add a checklist subtask to an existing task.',
      inputSchema: { taskId: z.number().int(), title: z.string().min(1) },
    },
    async ({ taskId, title }) =>
      executeTool({
        toolName: 'add_subtask',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Add subtask to task #${taskId}`,
        fn: () => addSubtask(authContext.userId, taskId, { title }),
      })
  );

  server.registerTool(
    'toggle_subtask',
    {
      description: 'Toggle a subtask checklist item.',
      inputSchema: { subtaskId: z.number().int() },
    },
    async ({ subtaskId }) =>
      executeTool({
        toolName: 'toggle_subtask',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Toggle subtask #${subtaskId}`,
        fn: () => updateSubtask(authContext.userId, subtaskId, { toggle: true }),
      })
  );

  server.registerTool(
    'delete_task',
    {
      description: 'Delete a task (requires Admin writes + deletes enabled).',
      inputSchema: { taskId: z.number().int() },
    },
    async ({ taskId }) =>
      executeTool({
        toolName: 'delete_task',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Delete task #${taskId}`,
        isDelete: true,
        fn: () => deleteTask(authContext.userId, taskId),
      })
  );

  server.registerTool(
    'create_event',
    {
      description: 'Schedule a calendar event (ISO startTime and endTime).',
      inputSchema: {
        title: z.string().min(1),
        description: z.string().optional(),
        startTime: z.string(),
        endTime: z.string(),
        taskId: z.number().int().optional(),
        reminderMinutesBefore: z.number().int().optional(),
      },
    },
    async (args) =>
      executeTool({
        toolName: 'create_event',
        actionType: 'write',
        moduleName: 'events',
        summary: `Create event: ${args.title}`,
        fn: () => createEvent(authContext.userId, args),
      })
  );

  server.registerTool(
    'update_event',
    {
      description: 'Update an existing calendar event.',
      inputSchema: {
        eventId: z.number().int(),
        title: z.string().optional(),
        description: z.string().optional(),
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        reminderMinutesBefore: z.number().int().optional(),
      },
    },
    async ({ eventId, ...updates }) =>
      executeTool({
        toolName: 'update_event',
        actionType: 'write',
        moduleName: 'events',
        summary: `Update event #${eventId}`,
        fn: () => updateEvent(authContext.userId, eventId, updates),
      })
  );

  server.registerTool(
    'delete_event',
    {
      description: 'Delete a calendar event (requires Admin writes + deletes enabled).',
      inputSchema: { eventId: z.number().int() },
    },
    async ({ eventId }) =>
      executeTool({
        toolName: 'delete_event',
        actionType: 'write',
        moduleName: 'events',
        summary: `Delete event #${eventId}`,
        isDelete: true,
        fn: () => deleteEvent(authContext.userId, eventId),
      })
  );

  server.registerTool(
    'create_habit',
    {
      description: 'Create a new daily, weekly, or selected-days habit.',
      inputSchema: {
        habitName: z.string().min(1),
        description: z.string().optional(),
        frequency: z.enum(['daily', 'weekly', 'selected_days']).optional(),
        selectedDays: z.array(z.enum(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])).optional(),
        reminderTime: z.string().optional(),
        goalId: z.number().int().optional(),
      },
    },
    async (args) =>
      executeTool({
        toolName: 'create_habit',
        actionType: 'write',
        moduleName: 'habits',
        summary: `Create habit: ${args.habitName}`,
        fn: () => createHabit(authContext.userId, args, authContext.timezone),
      })
  );

  server.registerTool(
    'update_habit',
    {
      description: 'Update an existing habit.',
      inputSchema: {
        habitId: z.number().int(),
        habitName: z.string().optional(),
        description: z.string().optional(),
        frequency: z.enum(['daily', 'weekly', 'selected_days']).optional(),
        reminderTime: z.string().nullable().optional(),
        activeStatus: z.boolean().optional(),
      },
    },
    async ({ habitId, ...updates }) =>
      executeTool({
        toolName: 'update_habit',
        actionType: 'write',
        moduleName: 'habits',
        summary: `Update habit #${habitId}`,
        fn: () => updateHabit(authContext.userId, habitId, updates, authContext.timezone),
      })
  );

  server.registerTool(
    'log_habit',
    {
      description: 'Log or toggle completion for a habit on today or a given YYYY-MM-DD date.',
      inputSchema: { habitId: z.number().int(), date: z.string().optional() },
    },
    async ({ habitId, date }) =>
      executeTool({
        toolName: 'log_habit',
        actionType: 'write',
        moduleName: 'habits',
        summary: `Log habit #${habitId}`,
        fn: () => toggleHabitLog(authContext.userId, habitId, { date, status: 'completed' }, authContext.timezone),
      })
  );

  server.registerTool(
    'delete_habit',
    {
      description: 'Delete a habit (requires Admin writes + deletes enabled).',
      inputSchema: { habitId: z.number().int() },
    },
    async ({ habitId }) =>
      executeTool({
        toolName: 'delete_habit',
        actionType: 'write',
        moduleName: 'habits',
        summary: `Delete habit #${habitId}`,
        isDelete: true,
        fn: () => deleteHabit(authContext.userId, habitId),
      })
  );

  server.registerTool(
    'create_goal',
    {
      description: 'Create a new short-term or long-term goal with optional milestones.',
      inputSchema: {
        goalName: z.string().min(1),
        description: z.string().optional(),
        horizon: z.enum(['short_term', 'long_term']).optional(),
        targetDate: z.string().optional(),
        milestones: z.array(z.string()).optional(),
      },
    },
    async (args) =>
      executeTool({
        toolName: 'create_goal',
        actionType: 'write',
        moduleName: 'goals',
        summary: `Create goal: ${args.goalName}`,
        fn: () => createGoal(authContext.userId, args),
      })
  );

  server.registerTool(
    'update_goal',
    {
      description: 'Update a goal name, description, targetDate, or status.',
      inputSchema: {
        goalId: z.number().int(),
        goalName: z.string().optional(),
        description: z.string().optional(),
        targetDate: z.string().nullable().optional(),
        status: z.enum(['active', 'completed', 'paused']).optional(),
      },
    },
    async ({ goalId, ...updates }) =>
      executeTool({
        toolName: 'update_goal',
        actionType: 'write',
        moduleName: 'goals',
        summary: `Update goal #${goalId}`,
        fn: () => updateGoal(authContext.userId, goalId, updates),
      })
  );

  server.registerTool(
    'add_milestone',
    {
      description: 'Add a new milestone to an existing goal.',
      inputSchema: { goalId: z.number().int(), title: z.string().min(1), dueDate: z.string().optional() },
    },
    async ({ goalId, title, dueDate }) =>
      executeTool({
        toolName: 'add_milestone',
        actionType: 'write',
        moduleName: 'goals',
        summary: `Add milestone to goal #${goalId}`,
        fn: () => addMilestone(authContext.userId, goalId, { title, dueDate }),
      })
  );

  server.registerTool(
    'toggle_milestone',
    {
      description: 'Toggle or set a goal milestone status (automatically recalculates parent goal progress).',
      inputSchema: { milestoneId: z.number().int(), status: z.enum(['pending', 'completed']).optional() },
    },
    async ({ milestoneId, status }) =>
      executeTool({
        toolName: 'toggle_milestone',
        actionType: 'write',
        moduleName: 'goals',
        summary: `Update milestone #${milestoneId}`,
        fn: () => updateMilestone(authContext.userId, milestoneId, status ? { status } : { toggle: true }),
      })
  );

  server.registerTool(
    'delete_goal',
    {
      description: 'Delete a goal (requires Admin writes + deletes enabled).',
      inputSchema: { goalId: z.number().int() },
    },
    async ({ goalId }) =>
      executeTool({
        toolName: 'delete_goal',
        actionType: 'write',
        moduleName: 'goals',
        summary: `Delete goal #${goalId}`,
        isDelete: true,
        fn: () => deleteGoal(authContext.userId, goalId),
      })
  );

  server.registerTool(
    'create_note',
    {
      description: 'Create a note with optional category, tags, and pin status.',
      inputSchema: {
        title: z.string().min(1),
        content: z.string().optional(),
        category: z.string().optional(),
        tags: z.array(z.string()).optional(),
        isPinned: z.boolean().optional(),
      },
    },
    async (args) =>
      executeTool({
        toolName: 'create_note',
        actionType: 'write',
        moduleName: 'notes',
        summary: `Create note: ${args.title}`,
        fn: () => createNote(authContext.userId, args),
      })
  );

  server.registerTool(
    'update_note',
    {
      description: 'Update an existing note.',
      inputSchema: {
        noteId: z.number().int(),
        title: z.string().optional(),
        content: z.string().optional(),
        category: z.string().optional(),
        tags: z.array(z.string()).optional(),
        isPinned: z.boolean().optional(),
      },
    },
    async ({ noteId, ...updates }) =>
      executeTool({
        toolName: 'update_note',
        actionType: 'write',
        moduleName: 'notes',
        summary: `Update note #${noteId}`,
        fn: () => updateNote(authContext.userId, noteId, updates),
      })
  );

  server.registerTool(
    'delete_note',
    {
      description: 'Delete a note (requires Admin writes + deletes enabled).',
      inputSchema: { noteId: z.number().int() },
    },
    async ({ noteId }) =>
      executeTool({
        toolName: 'delete_note',
        actionType: 'write',
        moduleName: 'notes',
        summary: `Delete note #${noteId}`,
        isDelete: true,
        fn: () => deleteNote(authContext.userId, noteId),
      })
  );

  server.registerTool(
    'upsert_journal_entry',
    {
      description: 'Create or update a daily journal reflection entry.',
      inputSchema: {
        entryDate: z.string().optional(),
        accomplished: z.string().optional(),
        learned: z.string().optional(),
        improveNext: z.string().optional(),
        content: z.string().optional(),
        mood: z.string().optional(),
      },
    },
    async (args) =>
      executeTool({
        toolName: 'upsert_journal_entry',
        actionType: 'write',
        moduleName: 'journal',
        summary: `Upsert journal entry for ${args.entryDate || 'today'}`,
        fn: () => upsertJournalEntry(authContext.userId, args, authContext.timezone),
      })
  );

  server.registerTool(
    'mark_notification_read',
    {
      description: 'Mark a notification as read.',
      inputSchema: { notificationId: z.number().int() },
    },
    async ({ notificationId }) =>
      executeTool({
        toolName: 'mark_notification_read',
        actionType: 'write',
        moduleName: 'notifications',
        summary: `Mark notification #${notificationId} read`,
        fn: () => markNotificationRead(authContext.userId, notificationId),
      })
  );

  server.registerTool(
    'record_focus_session',
    {
      description: 'Log a completed focus or break session.',
      inputSchema: {
        taskId: z.number().int().optional(),
        sessionType: z.enum(['focus', 'short_break', 'long_break']).optional(),
        durationMinutes: z.number().int().min(1).max(360),
      },
    },
    async (args) =>
      executeTool({
        toolName: 'record_focus_session',
        actionType: 'write',
        moduleName: 'tasks',
        summary: `Record ${args.durationMinutes}m focus session`,
        fn: () => recordFocusSession(authContext.userId, args),
      })
  );

  // ---- AI ORCHESTRATION MCP TOOLS ----
  server.registerTool(
    'ai_plan_goal_execution',
    {
      description: 'Generate a goal breakdown (milestones, tasks, habit). Set apply=true to persist it immediately (requires write + bulk permissions).',
      inputSchema: {
        prompt: z.string().min(1),
        days: z.number().int().min(3).max(60).optional(),
        apply: z.boolean().optional().default(false),
        includeHabit: z.boolean().optional().default(true),
      },
    },
    async ({ prompt, days, apply, includeHabit }) =>
      executeTool({
        toolName: 'ai_plan_goal_execution',
        actionType: apply ? 'write' : 'read',
        moduleName: 'goals',
        summary: `${apply ? 'Generated and applied' : 'Previewed'} AI goal plan`,
        isBulk: Boolean(apply),
        fn: async () => {
          const plan = await generateGoalPlan(authContext.userId, { prompt, days }, authContext.timezone);
          if (!apply) return { previewOnly: true, plan };
          return { applied: true, result: applyGoalPlan(authContext.userId, { ...plan, includeHabit }, authContext.timezone) };
        },
      })
  );

  server.registerTool(
    'ai_smart_schedule_day',
    {
      description: 'Propose conflict-free calendar blocks for pending high-priority tasks. Set apply=true to schedule them (requires write + bulk permissions).',
      inputSchema: {
        date: z.string().optional(),
        startHour: z.number().int().min(5).max(20).optional(),
        endHour: z.number().int().min(8).max(23).optional(),
        apply: z.boolean().optional().default(false),
      },
    },
    async ({ date, startHour, endHour, apply }) =>
      executeTool({
        toolName: 'ai_smart_schedule_day',
        actionType: apply ? 'write' : 'read',
        moduleName: 'events',
        summary: `${apply ? 'Scheduled' : 'Proposed'} smart daily blocks`,
        isBulk: Boolean(apply),
        fn: () => {
          const proposal = generateDailySchedule(authContext.userId, { date, startHour, endHour }, authContext.timezone);
          if (!apply) return { previewOnly: true, proposal };
          return { applied: true, result: applyDailySchedule(authContext.userId, proposal.proposedBlocks) };
        },
      })
  );

  return server;
}

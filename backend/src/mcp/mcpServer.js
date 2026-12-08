import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { checkMcpPermission, logMcpAudit } from '../services/mcpTokenService.js';
import { getRawSetting } from '../services/settingsService.js';
import { getDashboardSummary, getProductivityAnalytics } from '../services/analyticsService.js';
import {
  createTask,
  deleteTask,
  listTasks,
  toggleTaskCompletion,
  updateTask,
} from '../services/taskService.js';
import { createEvent, listEvents, updateEvent } from '../services/eventService.js';
import { createHabit, listHabits, toggleHabitLog } from '../services/habitService.js';
import {
  createGoal,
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

export function createLifeFlowMcpServer(authContext) {
  const server = new McpServer({
    name: 'lifeflow-mcp',
    version: '1.0.0',
  });

  async function executeTool({ toolName, actionType, moduleName, summary, isDelete = false, fn }) {
    const perm = checkMcpPermission(authContext, { actionType, moduleName });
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

    if (isDelete && !getRawSetting('mcp_allow_deletes')) {
      const reason = 'Destructive deletes via MCP are disabled in Admin Settings.';
      logMcpAudit({
        userId: authContext.userId,
        mcpTokenId: authContext.mcpTokenId,
        toolName,
        actionType,
        moduleName,
        summary: `${summary} (${reason})`,
        status: 'denied',
      });
      return {
        isError: true,
        content: [{ type: 'text', text: `Permission denied: ${reason}` }],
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

  // ---- READ & ANALYZE TOOLS ----
  server.registerTool(
    'get_dashboard_overview',
    {
      description: 'Fetch the user dashboard summary including today tasks, overdue items, upcoming events, habits, active goals, and recommended next tasks.',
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
      inputSchema: {
        range: z.enum(['week', 'month']).optional().default('week'),
      },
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
    'query_tasks',
    {
      description: 'List and filter user tasks by status, priority, or search query.',
      inputSchema: {
        status: z.enum(['all', 'Pending', 'In Progress', 'Completed']).optional(),
        priority: z.enum(['all', 'High', 'Medium', 'Low']).optional(),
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
    'query_events',
    {
      description: 'List calendar events optionally filtered by ISO start/end range.',
      inputSchema: {
        start: z.string().optional(),
        end: z.string().optional(),
      },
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
      inputSchema: {
        status: z.enum(['all', 'active', 'completed', 'paused']).optional(),
      },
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
      inputSchema: {
        search: z.string().optional(),
        category: z.string().optional(),
      },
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
      inputSchema: {
        date: z.string().optional(),
        search: z.string().optional(),
      },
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
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional(),
      },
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

  // ---- WRITE / ALTER TOOLS (Gated by Admin & Token permissions) ----
  server.registerTool(
    'create_task',
    {
      description: 'Create a new task for the user (if MCP write access is permitted).',
      inputSchema: {
        title: z.string().min(1),
        description: z.string().optional(),
        priority: z.enum(['High', 'Medium', 'Low']).optional(),
        dueDate: z.string().optional().describe('YYYY-MM-DD'),
        dueTime: z.string().optional().describe('HH:MM'),
        estimatedMinutes: z.number().int().optional(),
        categoryId: z.number().int().optional(),
        goalId: z.number().int().optional(),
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
      description: 'Update an existing task (title, description, priority, status, dueDate, dueTime, goalId).',
      inputSchema: {
        taskId: z.number().int(),
        title: z.string().optional(),
        description: z.string().optional(),
        priority: z.enum(['High', 'Medium', 'Low']).optional(),
        status: z.enum(['Pending', 'In Progress', 'Completed']).optional(),
        dueDate: z.string().nullable().optional(),
        dueTime: z.string().nullable().optional(),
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
    'toggle_task_completion',
    {
      description: 'Mark a task as Completed or Pending (also triggers recurring next task if applicable).',
      inputSchema: {
        taskId: z.number().int(),
      },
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
    'delete_task',
    {
      description: 'Delete a task (only if both MCP writes and MCP deletes are enabled in Admin Settings).',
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
    'log_habit',
    {
      description: 'Log or toggle completion for a habit on today or a given YYYY-MM-DD date.',
      inputSchema: {
        habitId: z.number().int(),
        date: z.string().optional(),
      },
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
    'toggle_milestone',
    {
      description: 'Toggle or set a goal milestone status (automatically recalculates parent goal progress).',
      inputSchema: {
        milestoneId: z.number().int(),
        status: z.enum(['pending', 'completed']).optional(),
      },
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
      description: 'Delete a note (only if both MCP writes and MCP deletes are enabled in Admin Settings).',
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
        entryDate: z.string().optional().describe('YYYY-MM-DD (defaults to today)'),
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

  return server;
}

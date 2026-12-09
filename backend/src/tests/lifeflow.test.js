import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { closeDatabase, getDb, initDatabase } from '../config/db.js';
import { createApp } from '../app.js';

let app;
let adminToken;
let adminRefresh;
let adminUserId;
let secondToken;
let secondUserId;
let mcpRawToken;
let createdTaskId;

beforeAll(() => {
  process.env.NODE_ENV = 'test';
  initDatabase(':memory:');
  app = createApp();
});

afterAll(() => {
  closeDatabase();
});

describe('LifeFlow Upgraded Full-Stack Verification', () => {
  it('registers first user as admin, encrypts fields in SQLite, and returns JWT access + refresh tokens', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Admin',
      email: 'alice@lifeflow.local',
      password: 'Password123!',
      timezone: 'UTC',
      platform: 'android',
      deviceName: 'Pixel 9',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe('admin');
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();

    adminToken = res.body.data.accessToken;
    adminRefresh = res.body.data.refreshToken;
    adminUserId = res.body.data.user.userId;

    const rawRow = getDb().prepare('SELECT name_enc, email_enc FROM users WHERE user_id = ?').get(adminUserId);
    expect(rawRow.email_enc).not.toContain('alice@lifeflow.local');
    expect(rawRow.name_enc).not.toContain('Alice Admin');
    expect(rawRow.email_enc.split(':').length).toBe(3);
  });

  it('registers second user as standard user', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Bob User',
      email: 'bob@lifeflow.local',
      password: 'Password123!',
      platform: 'ios',
      deviceName: 'iPhone 16',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('user');
    secondToken = res.body.data.accessToken;
    secondUserId = res.body.data.user.userId;
  });

  it('rejects wrong password safely and rotates refresh tokens with reuse detection', async () => {
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@lifeflow.local',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const refreshed = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: adminRefresh,
      platform: 'android',
    });
    expect(refreshed.status).toBe(200);
    const newRefresh = refreshed.body.data.refreshToken;
    expect(newRefresh).not.toBe(adminRefresh);
    adminToken = refreshed.body.data.accessToken;

    const replay = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: adminRefresh,
    });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@lifeflow.local',
      password: 'Password123!',
    });
    expect(relogin.status).toBe(200);
    adminToken = relogin.body.data.accessToken;
    adminRefresh = relogin.body.data.refreshToken;
  });

  it('enforces admin RBAC and encrypts SMTP & external AI API secrets in system_settings', async () => {
    const denied = await request(app)
      .get('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(denied.status).toBe(403);

    const updateRes = await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        smtp_user: 'sender@gmail.com',
        smtp_pass: 'abcd-efgh-ijkl-mnop',
        smtp_from_name: 'LifeFlow Mailer',
        ai_provider: 'builtin',
        ai_api_key: 'sk-test-secret-key-1234',
        mcp_enabled: true,
        mcp_allow_writes: false,
        mcp_allow_bulk: false,
        mcp_allow_deletes: false,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.smtp_user).toBe('sender@gmail.com');
    expect(updateRes.body.data.smtp_pass_configured).toBe(true);
    expect(updateRes.body.data.ai_api_key_configured).toBe(true);
    expect(updateRes.body.data.smtp_pass).toBeUndefined();
    expect(updateRes.body.data.ai_api_key).toBeUndefined();

    const rawPass = getDb()
      .prepare("SELECT setting_value_enc FROM system_settings WHERE setting_key = 'smtp_pass'")
      .get();
    expect(rawPass.setting_value_enc).not.toContain('abcd-efgh-ijkl-mnop');

    const rawAiKey = getDb()
      .prepare("SELECT setting_value_enc FROM system_settings WHERE setting_key = 'ai_api_key'")
      .get();
    expect(rawAiKey.setting_value_enc).not.toContain('sk-test-secret-key-1234');
  });

  it('handles encrypted tasks, subtasks, recurrence, goals, milestones, events, habits, notes, journal, focus & analytics + cross-user isolation', async () => {
    const goalRes = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        goalName: 'Master C++',
        description: 'Learn STL and build project',
        milestones: ['Learn Basics', 'Build Project'],
      });
    expect(goalRes.status).toBe(201);
    const goalId = goalRes.body.data.goalId;
    const firstMilestoneId = goalRes.body.data.milestones[0].milestoneId;

    const milestoneRes = await request(app)
      .put(`/api/v1/milestones/${firstMilestoneId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'completed' });
    expect(milestoneRes.status).toBe(200);
    expect(milestoneRes.body.data.progress).toBe(50);

    const taskRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Practice Algorithms',
        priority: 'High',
        dueDate: '2026-12-10',
        goalId,
        recurrenceRule: { type: 'daily', interval: 1 },
        subtasks: ['Solve 2 problems'],
      });
    expect(taskRes.status).toBe(201);
    createdTaskId = taskRes.body.data.taskId;

    const rawTask = getDb().prepare('SELECT title_enc FROM tasks WHERE task_id = ?').get(createdTaskId);
    expect(rawTask.title_enc).not.toContain('Practice Algorithms');

    const crossGet = await request(app)
      .get(`/api/v1/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${secondToken}`);
    expect(crossGet.status).toBe(404);

    const toggleRes = await request(app)
      .patch(`/api/v1/tasks/${createdTaskId}/toggle`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.data.task.status).toBe('Completed');
    expect(toggleRes.body.data.nextRecurringTask.dueDate).toBe('2026-12-11');

    const habitRes = await request(app)
      .post('/api/v1/habits')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ habitName: 'Daily Coding', frequency: 'daily' });
    expect(habitRes.status).toBe(201);
    const habitId = habitRes.body.data.habitId;

    const logRes = await request(app)
      .post(`/api/v1/habits/${habitId}/logs`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(logRes.status).toBe(200);
    expect(logRes.body.data.habit.currentStreak).toBeGreaterThanOrEqual(1);

    const eventRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Study Session',
        startTime: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        endTime: new Date(Date.now() + 70 * 60 * 1000).toISOString(),
        reminderMinutesBefore: 15,
      });
    expect(eventRes.status).toBe(201);

    const noteRes = await request(app)
      .post('/api/v1/notes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'STL Notes', content: 'Vectors and Maps', category: 'Learning', tags: ['cpp'] });
    expect(noteRes.status).toBe(201);

    const journalRes = await request(app)
      .put('/api/v1/journal/2026-12-08')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accomplished: 'Built LifeFlow API', learned: 'SQLite encryption', mood: 'Focused' });
    expect(journalRes.status).toBe(200);

    const focusRes = await request(app)
      .post('/api/v1/focus/sessions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ taskId: createdTaskId, sessionType: 'focus', durationMinutes: 25 });
    expect(focusRes.status).toBe(201);

    const dashRes = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.stats.totalCompleted).toBeGreaterThanOrEqual(1);

    const analyticsRes = await request(app)
      .get('/api/v1/analytics?range=week')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.summary.focusHours).toBeGreaterThan(0);

    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.items.length).toBeGreaterThanOrEqual(1);
  });

  it('supports In-App AI Planner goal breakdown, daily schedule & weekly review with preview-before-save', async () => {
    const previewRes = await request(app)
      .post('/api/v1/ai/goal-plan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ prompt: 'Learn System Design Fundamentals', days: 5 });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.milestones.length).toBeGreaterThanOrEqual(3);
    expect(previewRes.body.data.tasks.length).toBe(5);

    const applyRes = await request(app)
      .post('/api/v1/ai/goal-plan/apply')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...previewRes.body.data, includeHabit: true });
    expect(applyRes.status).toBe(201);
    expect(applyRes.body.data.goal.goalId).toBeTruthy();
    expect(applyRes.body.data.tasks.length).toBe(5);
    expect(applyRes.body.data.habit).toBeTruthy();

    const schedPreview = await request(app)
      .post('/api/v1/ai/daily-schedule')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ date: '2026-12-15', startHour: 9, endHour: 18 });
    expect(schedPreview.status).toBe(200);
    expect(schedPreview.body.data.proposedBlocks.length).toBeGreaterThanOrEqual(1);

    const schedApply = await request(app)
      .post('/api/v1/ai/daily-schedule/apply')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ blocks: schedPreview.body.data.proposedBlocks.slice(0, 2) });
    expect(schedApply.status).toBe(201);
    expect(schedApply.body.data.scheduledCount).toBeGreaterThanOrEqual(1);

    const reviewRes = await request(app)
      .get('/api/v1/ai/weekly-review')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reviewRes.status).toBe(200);
    expect(Array.isArray(reviewRes.body.data.recommendations)).toBe(true);
  });

  it('enforces granular MCP read/write/bulk/delete permissions and records audit trail', async () => {
    const tokenRes = await request(app)
      .post('/api/v1/mcp-tokens')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'AI Assistant', canWrite: true });
    expect(tokenRes.status).toBe(201);
    mcpRawToken = tokenRes.body.data.rawToken;

    // Read tool succeeds even when writes disabled
    const readRes = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'analyze_productivity', arguments: { range: 'week' } },
      });
    expect(readRes.status).toBe(200);

    // Write tool denied while mcp_allow_writes is false
    const deniedWrite = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'create_task', arguments: { title: 'AI Blocked Task', priority: 'High' } },
      });
    expect(JSON.stringify(deniedWrite.body)).toContain('disabled in Admin Settings');

    // Admin enables writes (but keeps bulk and deletes false)
    await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mcp_allow_writes: true, mcp_allow_bulk: false, mcp_allow_deletes: false });

    const allowedWrite = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'create_task', arguments: { title: 'AI Permitted Task', priority: 'High' } },
      });
    expect(JSON.stringify(allowedWrite.body)).toContain('AI Permitted Task');

    // Bulk tool denied while mcp_allow_bulk is false
    const deniedBulk = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'bulk_update_tasks', arguments: { taskIds: [createdTaskId], priority: 'Low' } },
      });
    expect(JSON.stringify(deniedBulk.body)).toContain('bulk operations are disabled');

    // Delete tool denied while mcp_allow_deletes is false
    const deniedDelete = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'delete_task', arguments: { taskId: createdTaskId } },
      });
    expect(JSON.stringify(deniedDelete.body)).toContain('Destructive deletes via MCP are disabled');

    // Restrict notes from mcp_readable_modules -> reading notes via MCP is denied
    await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mcp_readable_modules: ['tasks', 'events'] });

    const deniedModuleRead = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'query_notes', arguments: {} },
      });
    expect(JSON.stringify(deniedModuleRead.body)).toContain('Read access to \\"notes\\" is disabled');
  });

  it('provides Admin overview telemetry, user session revocation & MCP token governance', async () => {
    const ovRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ovRes.status).toBe(200);
    expect(ovRes.body.data.users.total).toBe(2);
    expect(ovRes.body.data.records.totalEncryptedRecords).toBeGreaterThan(5);
    expect(ovRes.body.data.aiAndMcp.deniedCalls).toBeGreaterThanOrEqual(3);

    const tokensRes = await request(app)
      .get('/api/v1/admin/mcp-tokens')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(tokensRes.status).toBe(200);
    expect(tokensRes.body.data.length).toBeGreaterThanOrEqual(1);

    const revokeUserRes = await request(app)
      .post(`/api/v1/admin/users/${secondUserId}/revoke-sessions`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revokeUserRes.status).toBe(200);
    expect(revokeUserRes.body.data.revokedCount).toBeGreaterThanOrEqual(1);
  });
});

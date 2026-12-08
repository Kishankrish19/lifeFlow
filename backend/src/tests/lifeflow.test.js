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

beforeAll(() => {
  process.env.NODE_ENV = 'test';
  initDatabase(':memory:');
  app = createApp();
});

afterAll(() => {
  closeDatabase();
});

describe('LifeFlow Full-Stack Backend Verification', () => {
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

    // Verify raw SQLite row does NOT contain plaintext email or name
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

    // Rotate valid refresh token
    const refreshed = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: adminRefresh,
      platform: 'android',
    });
    expect(refreshed.status).toBe(200);
    const newRefresh = refreshed.body.data.refreshToken;
    expect(newRefresh).not.toBe(adminRefresh);
    adminToken = refreshed.body.data.accessToken;

    // Replay old refresh token -> reuse detected, revokes family
    const replay = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: adminRefresh,
    });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Re-login cleanly for subsequent tests
    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@lifeflow.local',
      password: 'Password123!',
    });
    expect(relogin.status).toBe(200);
    adminToken = relogin.body.data.accessToken;
    adminRefresh = relogin.body.data.refreshToken;
  });

  it('enforces admin RBAC and encrypts SMTP sender email & app password in system_settings', async () => {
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
        mcp_enabled: true,
        mcp_allow_writes: false,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.smtp_user).toBe('sender@gmail.com');
    expect(updateRes.body.data.smtp_pass_configured).toBe(true);
    // Secret must never be echoed back
    expect(updateRes.body.data.smtp_pass).toBeUndefined();

    // Verify encrypted on disk
    const rawPass = getDb()
      .prepare("SELECT setting_value_enc FROM system_settings WHERE setting_key = 'smtp_pass'")
      .get();
    expect(rawPass.setting_value_enc).not.toContain('abcd-efgh-ijkl-mnop');
  });

  it('handles encrypted tasks, subtasks, recurrence, goals, milestones, events, habits, notes, journal, focus & analytics + cross-user isolation', async () => {
    // Create goal with 2 milestones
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

    // Toggle 1 of 2 milestones -> progress becomes 50%
    const milestoneRes = await request(app)
      .put(`/api/v1/milestones/${firstMilestoneId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'completed' });
    expect(milestoneRes.status).toBe(200);
    expect(milestoneRes.body.data.progress).toBe(50);

    // Create recurring task linked to goal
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
    const taskId = taskRes.body.data.taskId;

    // Verify encrypted in SQLite
    const rawTask = getDb().prepare('SELECT title_enc FROM tasks WHERE task_id = ?').get(taskId);
    expect(rawTask.title_enc).not.toContain('Practice Algorithms');

    // Cross-user isolation: Bob cannot read or modify Alice's task
    const crossGet = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${secondToken}`);
    expect(crossGet.status).toBe(404);

    // Complete recurring task -> spawns next day's task
    const toggleRes = await request(app)
      .patch(`/api/v1/tasks/${taskId}/toggle`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.data.task.status).toBe('Completed');
    expect(toggleRes.body.data.nextRecurringTask.dueDate).toBe('2026-12-11');

    // Create habit & log completion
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

    // Event, Note, Journal, Focus Session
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
      .send({ taskId, sessionType: 'focus', durationMinutes: 25 });
    expect(focusRes.status).toBe(201);

    // Dashboard & Analytics & Notifications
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

  it('supports MCP server read/analyze and permission-gated write operations', async () => {
    // Create MCP token with write capability on user side
    const tokenRes = await request(app)
      .post('/api/v1/mcp-tokens')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'AI Assistant', canWrite: true });
    expect(tokenRes.status).toBe(201);
    mcpRawToken = tokenRes.body.data.rawToken;

    // 1. Read tool succeeds even when admin mcp_allow_writes is false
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

    // 2. Write tool is DENIED while Admin mcp_allow_writes is false
    const deniedWrite = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'create_task',
          arguments: { title: 'AI Created Task', priority: 'High' },
        },
      });
    expect(deniedWrite.status).toBe(200);
    const deniedText = JSON.stringify(deniedWrite.body);
    expect(deniedText).toContain('disabled in Admin Settings');

    // 3. Admin enables mcp_allow_writes -> AI can now create/update tasks like UI!
    await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mcp_allow_writes: true });

    const allowedWrite = await request(app)
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${mcpRawToken}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'create_task',
          arguments: { title: 'AI Permitted Task', priority: 'High' },
        },
      });
    expect(allowedWrite.status).toBe(200);
    expect(JSON.stringify(allowedWrite.body)).toContain('AI Permitted Task');

    // Verify task actually exists in UI REST API
    const tasksAfterMcp = await request(app)
      .get('/api/v1/tasks?search=AI+Permitted')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(tasksAfterMcp.body.data.some((t) => t.title === 'AI Permitted Task')).toBe(true);

    // Verify audit log recorded both denied and success calls
    const auditRes = await request(app)
      .get('/api/v1/mcp-tokens/audit')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.some((l) => l.status === 'denied')).toBe(true);
    expect(auditRes.body.data.some((l) => l.status === 'success' && l.toolName === 'create_task')).toBe(true);
  });
});

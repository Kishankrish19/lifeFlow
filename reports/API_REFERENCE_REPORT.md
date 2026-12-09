# LifeFlow — REST & MCP API Reference Report

**Base URL (Local Dev)**: `http://localhost:5000/api/v1`  
**Interactive Docs**: `http://localhost:5000/api/docs`  
**OpenAPI 3.0 Spec**: `http://localhost:5000/api/v1/openapi.json` (`39` documented paths)

---

## 1. Standard Response Envelope (Web, Android & iOS)

All REST endpoints return a consistent JSON envelope:
```json
{
  "success": true,
  "data": { }
}
```
Error responses:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description"
  }
}
```
Protected endpoints require `Authorization: Bearer <accessToken>` and optionally `X-Timezone: <IANA timezone>`.

---

## 2. Authentication & Profile (`/api/v1/auth`)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register account (`platform`: `web`\|`android`\|`ios`). First user gets `admin`. |
| `POST` | `/auth/login` | Public | Authenticate and receive `accessToken` + `refreshToken`. |
| `POST` | `/auth/refresh` | Public | Rotate `refreshToken` and obtain new token pair (with reuse detection). |
| `POST` | `/auth/logout` | Public | Revoke current `refreshToken`. |
| `POST` | `/auth/logout-all` | Bearer | Revoke all refresh tokens across all devices. |
| `POST` | `/auth/forgot-password` | Public | Send password reset email via Admin-configured SMTP. |
| `POST` | `/auth/reset-password` | Public | Reset password using token. |
| `GET` | `/auth/me` | Bearer | Get authenticated user profile & preferences. |
| `PUT` | `/auth/me` | Bearer | Update name, theme, timezone, avatarUrl, notificationPrefs, gamification. |
| `PUT` | `/auth/me/password` | Bearer | Change account password. |

---

## 3. Core Productivity Endpoints (Bearer Auth)

| Module | Endpoints |
|---|---|
| **Public Config** | `GET /public-config` (public feature flags, theme default, system banner) |
| **Dashboard** | `GET /dashboard` |
| **Categories** | `GET /categories`, `POST /categories`, `PUT /categories/:id`, `DELETE /categories/:id` |
| **Tasks & Subtasks** | `GET /tasks`, `GET /tasks/recommended`, `GET /tasks/:id`, `POST /tasks`, `PUT /tasks/:id`, `PATCH /tasks/:id/toggle`, `DELETE /tasks/:id`, `POST /tasks/:id/subtasks`, `PUT /subtasks/:subtaskId`, `DELETE /subtasks/:subtaskId` |
| **Calendar Events** | `GET /events`, `GET /events/:id`, `POST /events`, `PUT /events/:id`, `DELETE /events/:id` |
| **Habits** | `GET /habits`, `GET /habits/:id`, `POST /habits`, `PUT /habits/:id`, `DELETE /habits/:id`, `POST /habits/:id/logs` |
| **Goals & Milestones** | `GET /goals`, `GET /goals/:id`, `POST /goals`, `PUT /goals/:id`, `DELETE /goals/:id`, `POST /goals/:id/milestones`, `PUT /milestones/:milestoneId`, `DELETE /milestones/:milestoneId` |
| **Notes** | `GET /notes`, `GET /notes/:id`, `POST /notes`, `PUT /notes/:id`, `DELETE /notes/:id` |
| **Daily Journal** | `GET /journal`, `GET /journal/:date`, `PUT /journal/:date`, `DELETE /journal/:id` |
| **Focus Timer** | `GET /focus/sessions`, `POST /focus/sessions` |
| **Analytics** | `GET /analytics?range=week\|month` |
| **Notifications** | `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`, `DELETE /notifications/:id` |
| **Gamification** | `GET /gamification` |
| **User MCP Tokens** | `GET /mcp-tokens`, `POST /mcp-tokens`, `PATCH /mcp-tokens/:id`, `DELETE /mcp-tokens/:id`, `GET /mcp-tokens/audit` |

---

## 4. In-App AI Planner Endpoints (`/api/v1/ai`, Bearer Auth)

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/ai/goal-plan` | Generate preview of milestones, tasks & habit for a goal prompt. |
| `POST` | `/ai/goal-plan/apply` | Persist user-approved goal plan. |
| `POST` | `/ai/daily-schedule` | Propose conflict-free time blocks for pending tasks on a date. |
| `POST` | `/ai/daily-schedule/apply` | Schedule approved blocks into `events`. |
| `GET` | `/ai/weekly-review` | Synthesize weekly cross-module highlights & recommendations. |

---

## 5. Admin Control Center Endpoints (`/api/v1/admin`, Admin Role Required)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/admin/overview` | System telemetry: user counts, encrypted record counts, active sessions, MCP stats. |
| `GET` | `/admin/settings` | Retrieve non-secret settings + `*_configured` flags for secrets. |
| `PUT` | `/admin/settings` | Update SMTP, AI/MCP permissions, JWT TTLs, registration & UX defaults. |
| `POST` | `/admin/settings/test-email` | Send live SMTP verification email via `nodemailer`. |
| `GET` | `/admin/users` | Directory with masked email, role, active status, tasks & session counts. |
| `PATCH` | `/admin/users/:id` | Toggle user `role` or `isActive`. |
| `POST` | `/admin/users/:id/revoke-sessions` | Force-revoke all refresh tokens for a user. |
| `GET` | `/admin/mcp-tokens` | Inspect all issued MCP tokens across users. |
| `DELETE` | `/admin/mcp-tokens/:id` | Revoke any MCP token as admin. |
| `GET` | `/admin/mcp-audit` | Filterable MCP audit logs (`status`, `actionType`, `moduleName`, `limit`). |

---

## 6. MCP Server Tools (`/api/v1/mcp` & `stdio`)

- **Read & Analysis Tools**: `get_dashboard_overview`, `analyze_productivity`, `ai_generate_weekly_review`, `query_categories`, `query_tasks`, `get_recommended_tasks`, `query_events`, `query_habits`, `query_goals`, `query_notes`, `query_journal`, `query_focus_sessions`, `query_notifications`.
- **Write & Orchestration Tools (Permission-Gated)**: `create_category`, `update_category`, `delete_category`, `create_task`, `update_task`, `bulk_update_tasks`, `toggle_task_completion`, `add_subtask`, `toggle_subtask`, `delete_task`, `create_event`, `update_event`, `delete_event`, `create_habit`, `update_habit`, `log_habit`, `delete_habit`, `create_goal`, `update_goal`, `add_milestone`, `toggle_milestone`, `delete_goal`, `create_note`, `update_note`, `delete_note`, `upsert_journal_entry`, `mark_notification_read`, `record_focus_session`, `ai_plan_goal_execution`, `ai_smart_schedule_day`.

# LifeFlow — Development & Architecture Report

**Project**: LifeFlow – Your Personal Life Organizer  
**Date**: 2026-12-09  
**Stack**: React 19 (Vite) • Node.js v24 + Express 5 • Local SQLite (`node:sqlite`, WAL) • AES-256-GCM • JWT Access & Refresh Rotation • `@modelcontextprotocol/sdk`

---

## 1. System Architecture

LifeFlow uses a **Shared Service Layer** so the React Web UI, Android/iOS mobile REST clients, and AI MCP agents all execute the exact same validation, encryption, recurrence, streak, goal-progress, and authorization logic:

```text
React Web App ──────────┐
                        ├──▶ Express REST API (/api/v1/*) ──┐
Android / iOS Apps ─────┘    (JWT Access + Refresh)          ├──▶ Shared Services ──▶ AES-256-GCM ──▶ SQLite
                                                             │    (Tasks, Goals,       + HMAC         (lifeflow.db)
AI Agents (MCP) ───────────▶ MCP Server (stdio / HTTP) ──────┘     Habits, AI, Mail)
                             (MCP Token + Admin Gate)
```

---

## 2. Database & Encryption Design

- **Database Engine**: Local SQLite (`backend/data/lifeflow.db`) initialized via `backend/sql/schema.sql` with `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`.
- **Encryption at Rest (`backend/src/services/cryptoService.js`)**:
  - **AES-256-GCM**: All user-authored content (`users.name`, `users.email`, `tasks`, `task_subtasks`, `categories`, `events`, `habits`, `goals`, `milestones`, `notes`, `journal_entries`, `notifications`, `mcp_tokens.name`, `mcp_audit_logs.summary`) and `system_settings` (including `smtp_pass` and `ai_api_key`) are encrypted with a 32-byte `DATA_ENCRYPTION_KEY`, unique 12-byte IV, and 16-byte authentication tag.
  - **HMAC-SHA256 Blind Index**: `users.email_hmac` enables fast indexed login lookup without storing plaintext emails.
  - **SHA-256 & bcryptjs**: Passwords are hashed with `bcryptjs`; refresh tokens, password reset tokens, and MCP tokens are stored as SHA-256 digests.

---

## 3. Authentication & Mobile Readiness

- **JWT Access + Refresh Rotation (`backend/src/services/authService.js`)**:
  - Short-lived access tokens (`15m` default, configurable in Admin).
  - Long-lived refresh tokens (`7d` default) tied to `jti`, `family_id`, `device_name`, and `platform` (`web` | `android` | `ios`).
  - Automatic token rotation on `POST /api/v1/auth/refresh` with **reuse detection** that revokes the entire token family if a previously rotated refresh token is replayed.
- **OpenAPI 3.0 Spec**: Exposed live at `/api/v1/openapi.json` and `/api/docs` (`39` documented paths).

---

## 4. UI / UX Upgrades Implemented

- **Design System (`frontend/src/styles/theme.css`, `global.css`)**:
  - Typography: `Plus Jakarta Sans`, `Inter`, and `JetBrains Mono`.
  - Midnight Dark & Daylight Light themes with subtle blue/purple gradients, hairline borders, and glassmorphic topbar.
- **Global Productivity Controls**:
  - **Command Palette (`Ctrl+K` / `Cmd+K`)** (`CommandPalette.jsx`) for instant navigation, theme toggle, and task creation.
  - **Toast Notification System** (`ToastContext.jsx`) for non-blocking feedback.
  - **Grouped Sidebar Navigation** + mobile drawer (`Layout.jsx`) + optional Admin announcement banner.
- **Module Upgrades**:
  - **Dashboard (`DashboardPage.jsx`)**: Hero daily progress bar, KPI cards, Smart Priority Queue with one-click Focus Timer launch, 7-day Chart.js trend chart, quick habit check-ins, goals, and upcoming events.
  - **My Tasks (`TasksPage.jsx`)**: Dual **List View + Kanban Board View** (`Pending`, `In Progress`, `Completed`), subtask checklists, recurrence badges, category/priority/status/search filters, and Focus button.
  - **Smart Calendar (`CalendarPage.jsx`)**: Month / Week / Day views with weekday headers, linked task indicators, and click-to-edit event modal.
  - **Focus Timer (`FocusTimerPage.jsx`)**: Animated SVG circular progress ring, presets (`25/5`, `50/10`, `15/3`), custom durations, task linking (`?taskId=...`), and session log.
  - **AI Planner (`AiPlannerPage.jsx`)**: Goal Breakdown preview-before-save, Conflict-Free Smart Daily Scheduler, and Cross-Module Weekly Synthesis.
  - **Luxury Admin Control Center (`AdminPage.jsx`)**: 6-tab executive UI (`Overview`, `AI & MCP Command`, `SMTP Email`, `Security & JWT`, `Users & Sessions`, `UX & Defaults`) with live telemetry, toggle switches, granular per-module AI Read/Write matrix, encrypted SMTP & LLM secret storage, test email sender, and filterable audit inspector.

---

## 5. AI & MCP Governance

- **MCP Transports**: `stdio` (`npm --prefix backend run mcp` with `LIFEFLOW_MCP_TOKEN`) and Streamable HTTP (`POST /api/v1/mcp` with `Authorization: Bearer lf_mcp_...`).
- **Admin Governance (`settingsService.js`, `mcpTokenService.js`)**:
  - Master toggles: `mcp_enabled`, `ai_planner_enabled`, `mcp_allow_writes`, `mcp_allow_bulk`, `mcp_allow_deletes`.
  - Per-module Read & Write matrices across `tasks`, `events`, `habits`, `goals`, `notes`, `journal`, `categories`, and `notifications`.
  - Per-minute rate limit (`mcp_rate_limit_per_min`) and immutable `mcp_audit_logs`.
  - Optional external LLM provider (`builtin` | `openai_compatible` | `gemini`) with encrypted `ai_api_key`.

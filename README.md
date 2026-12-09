# LifeFlow – Personal Life Organizer

A full-stack personal productivity platform combining **Tasks**, **Smart Calendar**, **Habits & Streaks**, **Goals & Milestones**, **Notes**, **Daily Journal**, **Focus Timer**, **Productivity Analytics**, **Notifications**, **Admin Configuration**, and a **Permission-Gated MCP Server** — backed by an **encrypted local SQLite database** and **JWT Access + Refresh Token Rotation** ready for Web, Android, and iOS clients.

---

## Architecture & Security Highlights

- **Local SQLite (`backend/data/lifeflow.db`)**: Zero external database setup using Node.js `node:sqlite` (`WAL` mode, foreign keys enforced).
- **AES-256-GCM Encryption at Rest**: Every user-authored record (`tasks`, `subtasks`, `events`, `habits`, `goals`, `milestones`, `notes`, `journal_entries`, `notifications`, `users.name/email`, and `system_settings` including SMTP App Password) is encrypted before storage using `DATA_ENCRYPTION_KEY`. Email login uses an HMAC-SHA256 blind index (`email_hmac`).
- **JWT Access + Refresh Token Rotation**: Short-lived access tokens (`15m`) + rotated SHA-256 hashed refresh tokens (`7d`) with reuse detection and per-device/platform tracking (`web`, `android`, `ios`).
- **Admin Configuration (`/admin`)**: First registered user (or `ADMIN_EMAIL` in `.env`) becomes `admin`. Configure SMTP sender email, SMTP app password (encrypted), test email delivery, JWT TTLs, registration toggle, and AI/MCP permissions.
- **MCP Server (`stdio` & HTTP `/api/v1/mcp`)**: Shares the exact same service layer as the REST API. Supports read/analysis tools and permission-gated write tools (`create_task`, `update_task`, `toggle_task_completion`, `create_event`, `log_habit`, `toggle_milestone`, `create_note`, `upsert_journal_entry`, etc.) with an audit trail.
- **Mobile-Ready REST API (`/api/v1/*`)**: Consistent JSON envelope `{ success, data, error }`, `Bearer` JWT auth, `X-Timezone` header support, and OpenAPI 3.0 docs at `/api/docs` (`/api/v1/openapi.json`).

---

## Quick Start

### 1. Configure Environment
`backend/.env` is pre-generated for local development (or copy `backend/.env.example` to `backend/.env` and set strong random 64-hex keys for `DATA_ENCRYPTION_KEY` and `BLIND_INDEX_KEY`).

### 2. Install Dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 3. Run Development Servers
In two terminals:
```bash
npm run dev:backend
npm run dev:frontend
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- OpenAPI Swagger Docs: `http://localhost:5000/api/docs`

### 4. Configure SMTP in Admin Page
1. Register your first user at `http://localhost:5173/register` — the first user automatically gets the `admin` role.
2. Open **Admin Config** (`/admin`) in the sidebar.
3. Enter your **Sender Email Address**, **SMTP Host/Port** (e.g., `smtp.gmail.com`, `587`), and **SMTP App Password**, then click **Save All Admin Settings**.
4. Click **Test Email** to verify SMTP delivery.

---

## Using the MCP Server

1. Go to **Settings → MCP Server Tokens** and generate a token (choose Read-Only or Allow Write).
2. If you want AI to alter/update your data, also enable **Allow AI to alter/update user data via MCP** in **Admin Config** (`/admin`).
3. **HTTP MCP endpoint**: `POST http://localhost:5000/api/v1/mcp` with `Authorization: Bearer <your_mcp_token>`.
4. **Stdio MCP command** (for desktop AI clients):
   ```bash
   LIFEFLOW_MCP_TOKEN=<your_mcp_token> npm --prefix backend run mcp
   ```

---

## Running Tests & Project Reports
```bash
npm run test:backend
npm run build:frontend
```

Detailed documentation is available in `reports/`:
- [Development & Architecture Report](reports/DEVELOPMENT_REPORT.md)
- [REST & MCP API Reference Report](reports/API_REFERENCE_REPORT.md)
- [Testing & Verification Report](reports/TESTING_REPORT.md)

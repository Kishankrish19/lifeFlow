export function getOpenApiSpec(baseUrl = 'http://localhost:5000') {
  return {
    openapi: '3.0.3',
    info: {
      title: 'LifeFlow Personal Life Organizer API',
      version: '1.0.0',
      description:
        'REST API for LifeFlow Web, Android, and iOS clients. All user content is encrypted at rest with AES-256-GCM. Authentication uses JWT access tokens and rotatable refresh tokens.',
    },
    servers: [{ url: `${baseUrl}/api/v1` }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/health': { get: { summary: 'Health check', security: [], responses: { 200: { description: 'OK' } } } },
      '/public-config': { get: { summary: 'Public app feature flags', security: [], responses: { 200: { description: 'Config' } } } },
      '/auth/register': { post: { summary: 'Register user (returns accessToken + refreshToken)', security: [], responses: { 201: { description: 'Registered' } } } },
      '/auth/login': { post: { summary: 'Login user (supports platform: web|android|ios)', security: [], responses: { 200: { description: 'Tokens + User' } } } },
      '/auth/refresh': { post: { summary: 'Rotate refresh token and get new access token', security: [], responses: { 200: { description: 'New token pair' } } } },
      '/auth/logout': { post: { summary: 'Revoke current refresh token', security: [], responses: { 200: { description: 'Logged out' } } } },
      '/auth/logout-all': { post: { summary: 'Revoke all refresh tokens for current user', responses: { 200: { description: 'Revoked all' } } } },
      '/auth/forgot-password': { post: { summary: 'Request password reset email via configured SMTP', security: [], responses: { 200: { description: 'Requested' } } } },
      '/auth/reset-password': { post: { summary: 'Reset password using token', security: [], responses: { 200: { description: 'Reset' } } } },
      '/auth/me': {
        get: { summary: 'Get authenticated profile', responses: { 200: { description: 'User profile' } } },
        put: { summary: 'Update profile, theme, timezone, notificationPrefs', responses: { 200: { description: 'Updated profile' } } },
      },
      '/dashboard': { get: { summary: 'Central dashboard summary', responses: { 200: { description: 'Dashboard data' } } } },
      '/categories': {
        get: { summary: 'List task categories', responses: { 200: { description: 'Categories' } } },
        post: { summary: 'Create category', responses: { 201: { description: 'Created' } } },
      },
      '/tasks': {
        get: { summary: 'List/search/filter tasks', responses: { 200: { description: 'Task list' } } },
        post: { summary: 'Create task', responses: { 201: { description: 'Created task' } } },
      },
      '/tasks/recommended': { get: { summary: 'Smart prioritized next tasks', responses: { 200: { description: 'Recommended tasks' } } } },
      '/tasks/{id}': {
        get: { summary: 'Get task', responses: { 200: { description: 'Task' } } },
        put: { summary: 'Update task', responses: { 200: { description: 'Updated' } } },
        delete: { summary: 'Delete task', responses: { 200: { description: 'Deleted' } } },
      },
      '/tasks/{id}/toggle': { patch: { summary: 'Toggle task completion', responses: { 200: { description: 'Toggled' } } } },
      '/events': {
        get: { summary: 'List calendar events', responses: { 200: { description: 'Events' } } },
        post: { summary: 'Create calendar event', responses: { 201: { description: 'Created' } } },
      },
      '/habits': {
        get: { summary: 'List habits with streaks and consistency rates', responses: { 200: { description: 'Habits' } } },
        post: { summary: 'Create habit', responses: { 201: { description: 'Created' } } },
      },
      '/habits/{id}/logs': { post: { summary: 'Record/toggle habit completion log', responses: { 200: { description: 'Logged' } } } },
      '/goals': {
        get: { summary: 'List goals and milestones', responses: { 200: { description: 'Goals' } } },
        post: { summary: 'Create goal', responses: { 201: { description: 'Created' } } },
      },
      '/milestones/{milestoneId}': { put: { summary: 'Update or toggle milestone', responses: { 200: { description: 'Updated' } } } },
      '/notes': {
        get: { summary: 'List/search notes', responses: { 200: { description: 'Notes' } } },
        post: { summary: 'Create note', responses: { 201: { description: 'Created' } } },
      },
      '/journal/{date}': {
        get: { summary: 'Get journal entry for YYYY-MM-DD', responses: { 200: { description: 'Entry' } } },
        put: { summary: 'Upsert journal entry for YYYY-MM-DD', responses: { 200: { description: 'Saved' } } },
      },
      '/focus/sessions': {
        get: { summary: 'List focus timer sessions', responses: { 200: { description: 'Sessions' } } },
        post: { summary: 'Record focus timer session', responses: { 201: { description: 'Recorded' } } },
      },
      '/analytics': { get: { summary: 'Get weekly or monthly productivity analytics', responses: { 200: { description: 'Analytics' } } } },
      '/notifications': { get: { summary: 'Sync and list notifications', responses: { 200: { description: 'Notifications' } } } },
      '/mcp-tokens': {
        get: { summary: 'List user MCP tokens', responses: { 200: { description: 'Tokens' } } },
        post: { summary: 'Create scoped MCP token', responses: { 201: { description: 'Created' } } },
      },
      '/ai/goal-plan': {
        post: { summary: 'AI Planner: preview goal breakdown into milestones, tasks & habit', responses: { 200: { description: 'Plan preview' } } },
      },
      '/ai/goal-plan/apply': {
        post: { summary: 'AI Planner: save approved goal plan', responses: { 201: { description: 'Saved' } } },
      },
      '/ai/daily-schedule': {
        post: { summary: 'AI Planner: propose conflict-free calendar blocks for tasks', responses: { 200: { description: 'Schedule preview' } } },
      },
      '/ai/daily-schedule/apply': {
        post: { summary: 'AI Planner: schedule approved calendar blocks', responses: { 201: { description: 'Scheduled' } } },
      },
      '/ai/weekly-review': {
        get: { summary: 'AI Planner: synthesized cross-module weekly productivity review', responses: { 200: { description: 'Review' } } },
      },
      '/admin/overview': {
        get: { summary: 'Admin: system telemetry, encrypted record counts & AI/MCP metrics', responses: { 200: { description: 'Overview' } } },
      },
      '/admin/settings': {
        get: { summary: 'Admin: get system, AI/MCP & SMTP configuration', responses: { 200: { description: 'Settings' } } },
        put: { summary: 'Admin: update SMTP, AI/MCP, security & app settings', responses: { 200: { description: 'Updated' } } },
      },
      '/admin/settings/test-email': {
        post: { summary: 'Admin: send SMTP test email', responses: { 200: { description: 'Sent' } } },
      },
      '/admin/users': {
        get: { summary: 'Admin: list users with role, active status, tasks & session counts', responses: { 200: { description: 'Users' } } },
      },
      '/admin/users/{id}/revoke-sessions': {
        post: { summary: 'Admin: force-revoke all refresh sessions for a user', responses: { 200: { description: 'Revoked' } } },
      },
      '/admin/mcp-tokens': {
        get: { summary: 'Admin: list all active/revoked MCP tokens', responses: { 200: { description: 'MCP tokens' } } },
      },
      '/admin/mcp-audit': {
        get: { summary: 'Admin: inspect filterable MCP AI audit logs', responses: { 200: { description: 'Audit logs' } } },
      },
    },
  };
}

export function getSwaggerHtml(specUrl = '/api/v1/openapi.json') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>LifeFlow API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({ url: '${specUrl}', dom_id: '#swagger-ui' });
  </script>
</body>
</html>`;
}

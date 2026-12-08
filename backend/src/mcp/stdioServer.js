import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { initDatabase } from '../config/db.js';
import { resolveMcpToken } from '../services/mcpTokenService.js';
import { createLifeFlowMcpServer } from './mcpServer.js';

async function main() {
  initDatabase();
  const rawToken = process.env.LIFEFLOW_MCP_TOKEN;
  if (!rawToken) {
    console.error('LIFEFLOW_MCP_TOKEN environment variable is required to start LifeFlow MCP stdio server.');
    process.exit(1);
  }

  const authContext = resolveMcpToken(rawToken);
  if (!authContext) {
    console.error('Invalid or inactive LIFEFLOW_MCP_TOKEN.');
    process.exit(1);
  }

  const server = createLifeFlowMcpServer(authContext);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('Fatal MCP stdio server error:', err);
  process.exit(1);
});

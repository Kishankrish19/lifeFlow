import { Router } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { resolveMcpToken } from '../services/mcpTokenService.js';
import { getRawSetting } from '../services/settingsService.js';
import { createLifeFlowMcpServer } from '../mcp/mcpServer.js';

const router = Router();

async function handleMcpRequest(req, res) {
  if (!getRawSetting('mcp_enabled')) {
    return res.status(503).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'MCP server is currently disabled by administrator.' },
      id: null,
    });
  }

  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  const rawToken = match ? match[1] : req.headers['x-mcp-token'];
  const authContext = resolveMcpToken(rawToken);

  if (!authContext) {
    return res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Invalid or inactive MCP token.' },
      id: null,
    });
  }

  const server = createLifeFlowMcpServer(authContext);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}

router.post('/', handleMcpRequest);
router.get('/', handleMcpRequest);
router.delete('/', handleMcpRequest);

export default router;

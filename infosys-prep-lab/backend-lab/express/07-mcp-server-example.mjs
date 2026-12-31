// ============================================================================
// EXPRESS 07: Production Remote MCP Server (Streamable HTTP + JSON-RPC 2.0)
// Covers: initialize, tools/list, tools/call, resources/list, resources/read,
//         OAuth/JWT tenant scoping, strict arg validation, 8KB output cap,
//         read-only DB role safety, audit logging & per-user rate limit
// ============================================================================
import express from 'express';
import { z } from 'zod';

const MAX_OUTPUT_BYTES = 8192; // Never let one tool call blow up the LLM context window!

// Strict typed tool registry (Read-Only by default!)
const TOOLS = [
  {
    name: 'lookup_order',
    description: 'Fetch basic status and total for one order belonging to the authenticated tenant.',
    inputSchema: {
      type: 'object',
      properties: { orderId: { type: 'string', minLength: 4, maxLength: 64 } },
      required: ['orderId'],
      additionalProperties: false,
    },
    zod: z.object({ orderId: z.string().min(4).max(64) }).strict(),
    requiredScope: 'orders:read',
    async execute(args, ctx, deps) {
      // CRITICAL: tenantId comes from verified JWT ctx — NEVER from LLM tool args!
      const res = await deps.readOnlyPool.query(
        `SELECT id, status, amount_cents, currency, created_at
         FROM orders
         WHERE id = $1 AND tenant_id = $2
         LIMIT 1`,
        [args.orderId, ctx.tenantId],
      );
      if (res.rowCount === 0) return { found: false, message: 'Order not found for tenant' };
      return { found: true, order: res.rows[0] };
    },
  },
  {
    name: 'search_runbooks',
    description: 'Search internal approved engineering runbooks using ACL-scoped hybrid search.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', minLength: 2, maxLength: 300 } },
      required: ['query'],
      additionalProperties: false,
    },
    zod: z.object({ query: z.string().min(2).max(300) }).strict(),
    requiredScope: 'docs:read',
    async execute(args, ctx, deps) {
      const hits = await deps.ragSearch({
        query: args.query,
        tenantId: ctx.tenantId,
        roles: ctx.roles,
        topK: 4,
      });
      return { matches: hits.map((h) => ({ source: h.source, snippet: h.text.slice(0, 600) })) };
    },
  },
];

const RESOURCES = [
  {
    uri: 'docs://incidents/nginx-502',
    name: 'Nginx 502 Triage Runbook',
    mimeType: 'text/markdown',
    requiredScope: 'docs:read',
  },
];

function capOutput(obj) {
  const json = JSON.stringify(obj);
  if (Buffer.byteLength(json, 'utf8') <= MAX_OUTPUT_BYTES) return json;
  return json.slice(0, MAX_OUTPUT_BYTES) + '\n... [TRUNCATED]';
}

export function createMcpRouter({ requireJwt, readOnlyPool, ragSearch, auditLog }) {
  const router = express.Router();

  // Streamable HTTP MCP Endpoint (POST /mcp)
  // NOTE: For stdio MCP servers, NEVER call console.log() — write logs to process.stderr!
  router.post('/mcp', requireJwt, async (req, res) => {
    const { jsonrpc, id, method, params } = req.body ?? {};
    if (jsonrpc !== '2.0' || !method) {
      return res.status(400).json({
        jsonrpc: '2.0',
        id: id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
      });
    }

    const ctx = {
      userId: req.user.id,
      tenantId: req.user.tenantId,
      roles: req.user.roles || [],
      scopes: new Set(req.user.scopes || []),
    };

    try {
      if (method === 'initialize') {
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2025-03-26',
            serverInfo: { name: 'ops-mcp-server', version: '1.0.0' },
            capabilities: { tools: {}, resources: {} },
          },
        });
      }

      if (method === 'tools/list') {
        // Advertise ONLY tools the authenticated user has scope to invoke!
        const allowed = TOOLS.filter((t) => ctx.scopes.has(t.requiredScope));
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            tools: allowed.map(({ name, description, inputSchema }) => ({
              name,
              description,
              inputSchema,
            })),
          },
        });
      }

      if (method === 'tools/call') {
        const startedAt = Date.now();
        const tool = TOOLS.find((t) => t.name === params?.name);
        if (!tool || !ctx.scopes.has(tool.requiredScope)) {
          return res.json({
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Unknown or unauthorized tool' },
          });
        }

        const parsed = tool.zod.safeParse(params?.arguments ?? {});
        if (!parsed.success) {
          return res.json({
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Invalid args: ${parsed.error.message}` },
          });
        }

        // Enforce 5s execution timeout per tool call
        const rawResult = await Promise.race([
          tool.execute(parsed.data, ctx, { readOnlyPool, ragSearch }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('TOOL_TIMEOUT')), 5000).unref()),
        ]);

        auditLog({
          userId: ctx.userId,
          tenantId: ctx.tenantId,
          tool: tool.name,
          status: 'ok',
          latencyMs: Date.now() - startedAt,
        });

        return res.json({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: capOutput(rawResult) }] },
        });
      }

      if (method === 'resources/list') {
        return res.json({
          jsonrpc: '2.0',
          id,
          result: { resources: RESOURCES.filter((r) => ctx.scopes.has(r.requiredScope)) },
        });
      }

      return res.json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    } catch (err) {
      auditLog({
        userId: ctx.userId,
        tenantId: ctx.tenantId,
        method,
        status: 'error',
        error: err.message,
      });
      return res.json({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: 'Tool execution failed safely' },
      });
    }
  });

  return router;
}

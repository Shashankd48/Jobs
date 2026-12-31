// ============================================================================
// EXPRESS 05: AI-First SSE Streaming Endpoint (Abort, Guardrails & Zod Output)
// Covers: Nginx proxy_buffering off (X-Accel-Buffering: no), req.on('close')
//         abort propagation (stop paying tokens!), PII scrub, budget cap
// ============================================================================
import express from 'express';

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/g;
const INJECTION_RE = /(ignore previous|system prompt|reveal secret|drop table)/i;

export function createAiStreamRouter({ llmClient, ragSearch, tokenLimiter, logger }) {
  const router = express.Router();

  router.post('/stream', async (req, res) => {
    const rawPrompt = String(req.body?.prompt ?? '').trim();
    if (rawPrompt.length < 2 || rawPrompt.length > 4000) {
      return res.status(400).json({ error: 'Prompt must be 2–4000 characters' });
    }

    // 1. Input Guardrails BEFORE spending a single token!
    if (INJECTION_RE.test(rawPrompt)) {
      return res.status(400).json({ error: 'Prompt blocked by safety policy' });
    }
    const sanitizedPrompt = rawPrompt.replace(EMAIL_RE, '[REDACTED_EMAIL]');

    // 2. Per-tenant daily token budget check (prevents runaway $ spend!)
    const allowed = await tokenLimiter.checkTenantBudget(req.user.tenantId, 1500);
    if (!allowed) {
      return res.status(429).json({ error: 'Daily AI token budget exceeded' });
    }

    // 3. Configure SSE headers (X-Accel-Buffering disables Nginx chunk buffering!)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    // 4. CRITICAL: Abort upstream LLM call if user closes tab / clicks "Stop"!
    const abortController = new AbortController();
    const timeout = setTimeout(() => abortController.abort('LLM_TIMEOUT'), 45_000).unref();
    req.on('close', () => {
      if (!res.writableEnded) abortController.abort('CLIENT_DISCONNECTED');
    });

    const writeEvent = (event, data) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      // 5. ACL-scoped Hybrid RAG retrieval BEFORE building prompt
      const chunks = await ragSearch({
        query: sanitizedPrompt,
        tenantId: req.user.tenantId,
        roles: req.user.roles,
        topK: 5,
      });

      writeEvent('citations', { sources: chunks.map((c) => c.source) });

      // 6. Stream tokens with AbortSignal
      let outputTokens = 0;
      const stream = await llmClient.stream({
        signal: abortController.signal,
        system: 'Answer ONLY using the provided context. Cite source names. Say if context is insufficient.',
        context: chunks.map((c) => `[${c.source}] ${c.text}`).join('\n---\n'),
        prompt: sanitizedPrompt,
        maxTokens: 800,
      });

      for await (const token of stream) {
        if (abortController.signal.aborted) break;
        outputTokens += 1;
        writeEvent('delta', { text: token });
      }

      await tokenLimiter.recordUsage(req.user.tenantId, outputTokens);
      writeEvent('done', { outputTokens });
    } catch (err) {
      if (abortController.signal.aborted) {
        logger.info({ reqId: req.requestId, reason: abortController.signal.reason }, 'AI stream aborted');
      } else {
        logger.error({ err, reqId: req.requestId }, 'AI streaming failed');
        writeEvent('error', { message: 'AI generation interrupted, please retry' });
      }
    } finally {
      clearTimeout(timeout);
      if (!res.writableEnded) res.end();
    }
  });

  return router;
}

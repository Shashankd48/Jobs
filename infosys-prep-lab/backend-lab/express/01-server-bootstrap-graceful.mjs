// ============================================================================
// EXPRESS 01: Production Server Bootstrap (Graceful Shutdown + ALB 502 Fix!)
// Covers: keepAliveTimeout > ALB/Nginx 60s, correlation ID, security headers,
//         separate /health/live vs /health/ready, SIGTERM drain, global errors
// ============================================================================
import express from 'express';
import crypto from 'node:crypto';
import { monitorEventLoopDelay } from 'node:perf_hooks';

export function createProductionApp({ dbPool, redis, logger }) {
  const app = express();
  let isShuttingDown = false;

  // 1. Trust proxy so req.ip & req.protocol reflect real client behind ALB / Nginx
  app.set('trust proxy', 1);
  app.disable('x-powered-by'); // Never leak framework banner

  // 2. Request Correlation ID (propagate across logs, DB queries, SQS, LLM calls)
  app.use((req, res, next) => {
    const reqId = req.get('x-request-id') || crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader('x-request-id', reqId);

    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      logger.info({
        reqId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Number(durationMs.toFixed(1)),
      });
    });
    next();
  });

  // 3. Preserve RAW body ONLY for webhook routes (HMAC-SHA256 verification!)
  app.use(
    '/webhooks',
    express.raw({ type: 'application/json', limit: '2mb' }),
  );

  // Strict JSON limit elsewhere (blocks 100MB payload DoS / V8 event-loop freeze)
  app.use(express.json({ limit: '1mb' }));

  // 4. Kubernetes / ALB Probes — MUST separate liveness vs readiness!
  const loopDelay = monitorEventLoopDelay({ resolution: 20 });
  loopDelay.enable();

  // Liveness: NEVER query Postgres or Redis here! (Avoids cluster-wide restart storms)
  app.get('/health/live', (_req, res) => {
    const p99LagMs = Number((loopDelay.percentile(99) / 1e6).toFixed(1));
    res.status(200).json({ status: 'alive', p99LagMs });
  });

  // Readiness: Flip to 503 immediately on SIGTERM OR when critical DB is unreachable
  app.get('/health/ready', async (_req, res) => {
    if (isShuttingDown) {
      return res.status(503).json({ status: 'draining' });
    }
    try {
      await dbPool.query('SELECT 1');
      res.status(200).json({ status: 'ready' });
    } catch (err) {
      logger.error({ err }, 'Readiness DB check failed');
      res.status(503).json({ status: 'db_unavailable' });
    }
  });

  // 5. Reject new work gracefully when draining
  app.use((req, res, next) => {
    if (isShuttingDown) {
      res.setHeader('Connection', 'close');
      return res.status(503).json({ error: 'Server shutting down, please retry' });
    }
    next();
  });

  // 6. Central Error Handler (4 args! Never leak stack traces in production!)
  app.use((err, req, res, _next) => {
    const status = err.statusCode || (err.code === '23505' ? 409 : 500);
    if (status >= 500) {
      logger.error({ err, reqId: req.requestId, path: req.originalUrl }, 'Unhandled API error');
    }
    res.status(status).json({
      error: status >= 500 ? 'Internal server error' : err.message,
      requestId: req.requestId,
    });
  });

  // 7. Start HTTP Server with ALB/Nginx-safe timeouts
  function listenWithGracefulShutdown(port = 3000) {
    const server = app.listen(port, () => {
      logger.info({ port }, 'Express API listening');
    });

    // CRITICAL: Node defaults keepAliveTimeout = 5s; ALB/Nginx default = 60s!
    // Setting higher prevents sporadic 502 "upstream prematurely closed connection".
    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000; // Must ALWAYS be > keepAliveTimeout
    server.requestTimeout = 30_000; // Kill slowloris / stuck requests

    const shutdown = async (signal) => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      logger.info({ signal }, 'Graceful shutdown initiated — draining connections');

      // Safety valve: force exit before K8s terminationGracePeriodSeconds (45s)
      const forceTimer = setTimeout(() => {
        logger.error('Force exiting after drain timeout');
        process.exit(1);
      }, 25_000).unref();

      await new Promise((resolve) => server.close(resolve));
      await Promise.allSettled([dbPool?.end?.(), redis?.quit?.()]);
      clearTimeout(forceTimer);
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    // Never swallow uncaughtException and keep running in corrupted state!
    process.on('uncaughtException', (err) => {
      logger.fatal({ err }, 'uncaughtException — exiting for clean restart');
      shutdown('uncaughtException');
    });
    process.on('unhandledRejection', (reason) => {
      logger.fatal({ reason }, 'unhandledRejection — exiting for clean restart');
      shutdown('unhandledRejection');
    });

    return server;
  }

  return { app, listenWithGracefulShutdown };
}

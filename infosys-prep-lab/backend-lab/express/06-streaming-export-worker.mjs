// ============================================================================
// EXPRESS 06: Streaming CSV Export (Backpressure) + Worker Threads CPU Offload
// Prevents two classic Node.js outages: OOM on 2GB export & Event Loop Freeze!
// ============================================================================
import express from 'express';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Worker } from 'node:worker_threads';
import { createGzip } from 'node:zlib';

export function createHeavyOpsRouter({ createDbRowStream, logger }) {
  const router = express.Router();

  // 1. Memory-safe 2GB CSV download (constant ~64KB RAM via stream.pipeline!)
  router.get('/exports/orders.csv', async (req, res, next) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
    res.setHeader('Content-Encoding', 'gzip');

    const dbCursorStream = createDbRowStream({ tenantId: req.user.tenantId });

    let wroteHeader = false;
    const toCsv = new Transform({
      objectMode: true,
      transform(row, _enc, cb) {
        const line = `${row.id},${row.status},${row.amount_cents},${row.created_at}\n`;
        if (!wroteHeader) {
          wroteHeader = true;
          return cb(null, `id,status,amount_cents,created_at\n${line}`);
        }
        cb(null, line);
      },
    });

    try {
      // pipeline() propagates errors & destroys DB cursor if client closes tab!
      await pipeline(dbCursorStream, toCsv, createGzip(), res);
    } catch (err) {
      if (err.code === 'ERR_STREAM_PREMATURE_CLOSE') {
        logger.info({ reqId: req.requestId }, 'Client cancelled CSV export cleanly');
        return;
      }
      next(err);
    }
  });

  // 2. Offload CPU-heavy work (PDF parsing / embedding math / hashing) to Worker Thread
  function runCpuTaskInWorker(payload, timeoutMs = 10_000) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(
        `
        const { parentPort, workerData } = require('node:worker_threads');
        // Example CPU-heavy loop that would freeze main Express event loop!
        let checksum = 0;
        for (let i = 0; i < workerData.iterations; i++) {
          checksum = (checksum + Math.imul(i, 2654435761)) >>> 0;
        }
        parentPort.postMessage({ checksum });
        `,
        { eval: true, workerData: payload },
      );

      const timer = setTimeout(() => {
        worker.terminate();
        reject(new Error('WORKER_TIMEOUT'));
      }, timeoutMs).unref();

      worker.once('message', (msg) => { clearTimeout(timer); resolve(msg); });
      worker.once('error', (err) => { clearTimeout(timer); reject(err); });
      worker.once('exit', (code) => {
        clearTimeout(timer);
        if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
      });
    });
  }

  router.post('/compute/checksum', async (req, res, next) => {
    try {
      const iterations = Math.min(Number(req.body?.iterations || 5_000_000), 20_000_000);
      const data = await runCpuTaskInWorker({ iterations });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

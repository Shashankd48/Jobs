// ============================================================================
// LAB 05: Node.js Event Loop Ordering, Lag Detection & Backpressure Demo
// Run: node backend-lab/05-event-loop-backpressure.mjs
// ============================================================================
import { Readable, Writable, pipeline } from 'node:stream';
import { promisify } from 'node:util';

const runPipeline = promisify(pipeline);

// Part A: Classic Interview Event Loop Execution Order Puzzle
// Note: Executed inside a macrotask (setTimeout) so we leave Node's ESM module
// Promise wrapper — otherwise Promise.then can drain before nextTick in ESM!
async function demonstrateEventLoopOrder() {
  const trace = [];
  await new Promise((resolve) => {
    setTimeout(() => {
      trace.push('1: sync start');
      setTimeout(() => {
        trace.push('6: setTimeout(0) [Timers phase]');
        resolve();
      }, 0);
      Promise.resolve().then(() => trace.push('4: Promise.then [Microtask]'));
      process.nextTick(() => trace.push('3: process.nextTick [Highest microtask]'));
      queueMicrotask(() => trace.push('5: queueMicrotask [Microtask]'));
      trace.push('2: sync end');
    }, 0);
  });
  console.log('\n--- Part A: Event Loop Priority Trace ---');
  trace.forEach((line) => console.log(' ', line));
}

// Part B: Event Loop Lag Measurement (like prom-client nodejs_eventloop_lag_seconds)
async function measureEventLoopLag() {
  const expectedDelay = 20;
  const start = performance.now();
  setTimeout(() => {
    // Synchronous CPU block inside a request handler freezes ALL concurrent users!
    const busyUntil = performance.now() + 80;
    while (performance.now() < busyUntil) { /* bad sync JSON/bcrypt/regex */ }
  }, 5);

  await new Promise((resolve) => setTimeout(resolve, expectedDelay));
  const actual = performance.now() - start;
  console.log('\n--- Part B: Event Loop Lag Detector ---');
  console.log(`  Expected timer: ${expectedDelay}ms | Actual: ${actual.toFixed(1)}ms | Lag: ${(actual - expectedDelay).toFixed(1)}ms`);
  console.log('  Fix: offload CPU-heavy work to Worker Threads / SQS worker / async crypto.');
}

// Part C: Backpressure-Safe Stream Pipeline (prevents Node.js RAM OOM on large exports!)
async function demonstrateBackpressure() {
  let produced = 0;
  let consumed = 0;
  let maxBuffered = 0;

  const fastProducer = new Readable({
    objectMode: true,
    highWaterMark: 4, // Keep only 4 chunks in RAM at a time!
    read() {
      if (produced >= 20) return this.push(null);
      produced++;
      maxBuffered = Math.max(maxBuffered, produced - consumed);
      this.push({ row: produced });
    },
  });

  const slowConsumer = new Writable({
    objectMode: true,
    highWaterMark: 2,
    write(_chunk, _enc, cb) {
      consumed++;
      setTimeout(cb, 2); // Simulates slow S3/HTTP client
    },
  });

  await runPipeline(fastProducer, slowConsumer);
  console.log('\n--- Part C: Stream Backpressure ---');
  console.log(`  Produced: ${produced} | Consumed: ${consumed} | Peak in-flight buffer: ${maxBuffered} chunks`);
  console.log('  Without backpressure (res.write ignoring false), RAM climbs until OOMKilled!\n');
}

async function main() {
  console.log('\n=== LAB 05: Node.js Event Loop, Lag & Streams Backpressure ===');
  await demonstrateEventLoopOrder();
  await measureEventLoopLag();
  await demonstrateBackpressure();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

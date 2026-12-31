// Runs all 6 standalone backend/AI interview labs sequentially.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const labs = [
  '01-race-condition-sim.mjs',
  '02-redis-oom-sim.mjs',
  '03-rate-limiter-sim.mjs',
  '04-outbox-idempotency-sim.mjs',
  '05-event-loop-backpressure.mjs',
  '06-ai-rag-agent-lab.mjs',
  '07-edge-cases-proof.mjs',
  '08-dsa-patterns.mjs',
  '09-machine-coding.mjs',
  '10-real-world-ds-benchmarks.mjs',
];

let failed = 0;
for (const lab of labs) {
  const res = spawnSync(process.execPath, [path.join(dir, lab)], { stdio: 'inherit' });
  if (res.status !== 0) failed++;
}

if (failed > 0) {
  console.error(`\n${failed} lab(s) failed.`);
  process.exit(1);
}
console.log('All 10 backend/AI/DSA labs passed cleanly!');

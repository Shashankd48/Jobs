'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, RotateCcw, ServerCrash, Terminal } from 'lucide-react';
import { CodeBlock } from '@/components/CodeBlock';

interface IncidentOption {
  cmd: string;
  output: string;
  verdict: 'good' | 'risky' | 'wrong';
  feedback: string;
}

interface IncidentScenario {
  id: string;
  title: string;
  alert: string;
  symptom: string;
  steps: Array<{
    prompt: string;
    options: IncidentOption[];
  }>;
  permanentFix: string;
  expressFixTitle: string;
  expressFixCode: string;
}

const SCENARIOS: IncidentScenario[] = [
  {
    id: 'bad-config',
    title: 'Incident 1: Dead Nginx After Nightly Certbot Reload',
    alert: 'SEV1 • Dashboard uptime check failing worldwide (ERR_CONNECTION_REFUSED on :443)',
    symptom: 'Users cannot reach https://app.example.com at all — immediate TCP connection refused.',
    steps: [
      {
        prompt: 'Step 1 — What is your FIRST move in minute 1?',
        options: [
          {
            cmd: 'sudo systemctl status nginx --no-pager -l && sudo nginx -t',
            output:
              '● nginx.service - failed (Result: exit-code)\nnginx: [emerg] cannot load certificate "/etc/letsencrypt/live/app/fullchain.pem": Permission denied\nnginx: configuration file /etc/nginx/nginx.conf test failed',
            verdict: 'good',
            feedback: 'Smart! You checked status + validated syntax before touching restart — instantly pinpointing the broken cert permission!',
          },
          {
            cmd: 'sudo reboot',
            output: 'Server rebooting... (3 minutes downtime added; Nginx STILL fails on boot!)',
            verdict: 'wrong',
            feedback: 'Junior panic move! Rebooting loses volatile logs, drops active APIs/DBs, and fails again on the exact same broken config.',
          },
          {
            cmd: 'curl http://127.0.0.1:3000/api/health',
            output: 'HTTP/1.1 200 OK {"status":"ok"}',
            verdict: 'risky',
            feedback: 'Good sanity check confirming Node.js is healthy, though ERR_CONNECTION_REFUSED on :443 pointed straight to Nginx first.',
          },
        ],
      },
      {
        prompt: 'Step 2 — You fixed the cert symlink permissions. How do you bring Nginx back and verify?',
        options: [
          {
            cmd: 'sudo nginx -t && sudo systemctl start nginx && ss -tulpn | grep :443 && curl -Iv --resolve app.example.com:443:127.0.0.1 https://app.example.com/nginx-health',
            output:
              'syntax is ok\ntest is successful\nLISTEN 0 511 0.0.0.0:443\nHTTP/2 200 ok\nSSL certificate verify ok.',
            verdict: 'good',
            feedback: 'Textbook senior recovery: validate syntax → start → confirm socket bound → verify TLS + SNI end-to-end!',
          },
          {
            cmd: 'sudo chmod 777 /etc/letsencrypt/live -R && sudo systemctl start nginx',
            output: 'Nginx started, BUT private key is now world-readable (CRITICAL SECURITY BREACH!).',
            verdict: 'wrong',
            feedback: 'Never `chmod 777` TLS private keys! Restore least-privilege root/ssl-cert ownership (`640`) instead.',
          },
        ],
      },
    ],
    permanentFix: 'Eliminate single-EC2 Nginx SPOF with AWS ACM + Multi-AZ ALB. Test Certbot hooks in CI (`nginx -t` gate) and add TLS expiry alarms at 14d & 7d.',
    expressFixTitle: 'server/health-routes.mjs',
    expressFixCode: `// Separate liveness vs readiness so ALB/K8s routes traffic safely during incidents
app.get('/health/live', (_req, res) => {
  // Never query DB/Redis here (prevents cluster-wide restart storms!)
  res.status(200).json({ status: 'alive', uptimeSec: Math.round(process.uptime()) });
});

app.get('/health/ready', async (_req, res) => {
  if (isShuttingDown) return res.status(503).json({ status: 'draining' });
  try {
    await dbPool.query('SELECT 1');
    return res.status(200).json({ status: 'ready' });
  } catch {
    return res.status(503).json({ status: 'db_unavailable' });
  }
});`,
  },
  {
    id: 'inode-oom',
    title: 'Incident 2: "No space left on device" (Disk Shows 42% Used!)',
    alert: 'SEV1 • Nginx crashes intermittently, access logs stopped writing, dashboard serves 500/502',
    symptom: 'You already ran `df -h` and `/var` is only 42% full — yet Nginx error.log screams ENOSPC!',
    steps: [
      {
        prompt: 'Step 1 — What silent Linux killer do you check immediately?',
        options: [
          {
            cmd: 'df -i && sudo lsof +L1 | head -n 10',
            output:
              '/dev/nvme0n1p1  Inodes: 1048576  IUsed: 1048576  IFree: 0  IUse%: 100%\nnginx   1421  www-data  5w  REG  /var/log/nginx/access.log (deleted) 18GB',
            verdict: 'good',
            feedback: 'Nailed it! Classic senior Linux catch: 100% inode exhaustion from millions of tiny proxy_cache/temp files PLUS an unclosed deleted log file!',
          },
          {
            cmd: 'rm -rf /var/log/nginx/access.log && systemctl restart nginx',
            output: 'File removed from directory entry, disk still held until restart; cache inodes STILL 100% full!',
            verdict: 'risky',
            feedback: '`rm` on an open log file does NOT free space until Nginx reopens logs (`nginx -s reopen`) or use `truncate -s 0`!',
          },
        ],
      },
      {
        prompt: 'Step 2 — Clean safely & prevent recurrence:',
        options: [
          {
            cmd: 'find /var/cache/nginx -type f -mmin +60 -delete && sudo truncate -s 0 /var/log/nginx/access.log && sudo nginx -s reopen && sudo nginx -t && sudo systemctl reload nginx',
            output: 'IUse% dropped from 100% -> 8%. Nginx reloaded with ZERO dropped connections!',
            verdict: 'good',
            feedback: 'Clean zero-downtime fix! Ship logs to CloudWatch/Loki, configure `logrotate`, and set CloudWatch alarms for disk AND inode usage > 75%.',
          },
          {
            cmd: 'rm -rf /etc/nginx/*',
            output: 'You just wiped every production server config!',
            verdict: 'wrong',
            feedback: 'Never delete `/etc/nginx/*`!',
          },
        ],
      },
    ],
    permanentFix: 'Enable `logrotate` with `postrotate kill -USR1`, stream JSON logs directly to CloudWatch/ELK, disable unneeded local proxy disk caches, alert on `df -i > 75%`.',
    expressFixTitle: 'middleware/stdout-logger.mjs',
    expressFixCode: `// Stream structured JSON logs to stdout (CloudWatch / Loki) instead of filling local disk!
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.password'],
});

app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    logger.info({
      reqId: req.get('x-request-id'),
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Number(process.hrtime.bigint() - start) / 1e6,
    });
  });
  next();
});`,
  },
  {
    id: 'keepalive-502',
    title: 'Incident 3: Sporadic 0.8% 502 Bad Gateway (CPU Only 14%!)',
    alert: 'SEV2 • Dashboard API throws random 502 Bad Gateway during peak load while Nginx & Node look "healthy"',
    symptom: 'Nginx error.log shows: `upstream prematurely closed connection while reading response header from upstream`.',
    steps: [
      {
        prompt: 'Step 1 — What subtle Node.js + Nginx/ALB interaction explains this exact log line?',
        options: [
          {
            cmd: 'grep keepalive /etc/nginx/conf.d/app.conf && node -e "console.log(require(\'http\').createServer().keepAliveTimeout)"',
            output: 'Nginx upstream keepalive idle = 60s\nNode.js default keepAliveTimeout = 5000ms (5 seconds!)',
            verdict: 'good',
            feedback: 'Bullseye! Node closes idle keepalive sockets at second 5 while Nginx/ALB tries to reuse them up to second 60 → sporadic 502s!',
          },
          {
            cmd: 'Scale ECS tasks from 3 to 20',
            output: '502 rate stays at ~0.8% and AWS bill jumps 6x!',
            verdict: 'wrong',
            feedback: 'Scaling up does NOT fix a timeout mismatch between Nginx/ALB and Node.js!',
          },
        ],
      },
      {
        prompt: 'Step 2 — Exact fix in your Node.js/NestJS bootstrap code:',
        options: [
          {
            cmd: 'server.keepAliveTimeout = 65_000; server.headersTimeout = 66_000;',
            output: '502 rate dropped from 0.8% -> 0.00% immediately after rolling deploy!',
            verdict: 'good',
            feedback: 'Perfect! Keep Node `keepAliveTimeout` strictly > ALB/Nginx idle timeout (60s), and `headersTimeout` strictly > `keepAliveTimeout`!',
          },
          {
            cmd: 'Set proxy_next_upstream http_502 non_idempotent;',
            output: 'DANGER: POST /payments retried twice — customers double-charged!',
            verdict: 'wrong',
            feedback: 'Never enable blind `non_idempotent` retries on POST requests in Nginx!',
          },
        ],
      },
    ],
    permanentFix: 'Bake `keepAliveTimeout = 65000` / `headersTimeout = 66000` into shared service bootstrap template + track `upstream_status=502` rate in Grafana/CloudWatch.',
    expressFixTitle: 'server/bootstrap.mjs',
    expressFixCode: `// Prevent sporadic 502s behind AWS ALB / Nginx keepalive (default idle = 60s)!
const server = app.listen(process.env.PORT || 3000);

server.keepAliveTimeout = 65_000; // Strictly > ALB/Nginx 60s idle timeout!
server.headersTimeout = 66_000;   // Strictly > keepAliveTimeout!
server.requestTimeout = 30_000;   // Protect against slowloris / hung clients

process.on('SIGTERM', () => {
  isShuttingDown = true;
  const force = setTimeout(() => process.exit(1), 25_000).unref();
  server.close(async () => {
    await Promise.allSettled([dbPool.end(), redis.quit()]);
    clearTimeout(force);
    process.exit(0);
  });
});`,
  },
];

export default function NginxIncidentLabPage() {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [picks, setPicks] = useState<Record<string, number>>({});

  const scenario = SCENARIOS[scenarioIdx];
  const allStepsGood = scenario.steps.every((s, idx) => {
    const picked = picks[`${scenario.id}-${idx}`];
    return picked !== undefined && s.options[picked]?.verdict === 'good';
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-cyan-300">
            Recent Interview Q3 • Interactive Incident War Room
          </span>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-bold text-white sm:text-3xl">
            <ServerCrash className="h-6 w-6 text-cyan-400" />
            Nginx Down: Production Outage Drill
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Walk through 3 real dashboard outages. Choose the safest senior SRE commands and see live terminal output & feedback.
          </p>
        </div>
        <Link
          href="/docs/03-nginx-outage-and-networking"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
        >
          <BookOpen className="h-3.5 w-3.5" /> Read Full Runbook
        </Link>
      </div>

      {/* Scenario Picker */}
      <div className="grid gap-3 md:grid-cols-3">
        {SCENARIOS.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setScenarioIdx(idx)}
            className={`rounded-xl border p-4 text-left transition ${
              scenarioIdx === idx
                ? 'border-cyan-500 bg-cyan-500/10 text-white'
                : 'border-slate-800 bg-[#0f1623] text-slate-300 hover:border-slate-600'
            }`}
          >
            <div className="text-xs font-bold">{s.title}</div>
            <div className="mt-1 text-[11px] text-slate-400">{s.symptom}</div>
          </button>
        ))}
      </div>

      {/* Alert Banner */}
      <div className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-rose-300">PagerDuty Alert</div>
        <div className="mt-1 text-sm font-semibold text-white">{scenario.alert}</div>
        <p className="mt-1 text-xs text-rose-100/80">{scenario.symptom}</p>
      </div>

      {/* Steps */}
      <div className="space-y-5">
        {scenario.steps.map((step, sIdx) => {
          const key = `${scenario.id}-${sIdx}`;
          const pickedIdx = picks[key];
          const picked = pickedIdx !== undefined ? step.options[pickedIdx] : null;
          return (
            <div key={key} className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5">
              <h2 className="text-sm font-bold text-white">{step.prompt}</h2>
              <div className="mt-3 space-y-2.5">
                {step.options.map((opt, oIdx) => {
                  const selected = pickedIdx === oIdx;
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() => setPicks((p) => ({ ...p, [key]: oIdx }))}
                      className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left font-mono text-xs transition ${
                        selected
                          ? opt.verdict === 'good'
                            ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                            : opt.verdict === 'risky'
                              ? 'border-amber-500/60 bg-amber-500/10 text-amber-200'
                              : 'border-rose-500/60 bg-rose-500/10 text-rose-200'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      <span className="break-all">{opt.cmd}</span>
                    </button>
                  );
                })}
              </div>

              {picked && (
                <div className="mt-4 space-y-2.5">
                  <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-black/70 p-3.5 font-mono text-[11.5px] leading-relaxed text-slate-200">
                    {picked.output}
                  </pre>
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      picked.verdict === 'good'
                        ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                        : picked.verdict === 'risky'
                          ? 'border-amber-500/30 bg-amber-950/20 text-amber-200'
                          : 'border-rose-500/30 bg-rose-950/20 text-rose-200'
                    }`}
                  >
                    <strong>
                      {picked.verdict === 'good' ? '✅ Senior Move: ' : picked.verdict === 'risky' ? '⚠️ Partial: ' : '❌ Avoid: '}
                    </strong>
                    {picked.feedback}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {allStepsGood && (
        <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
            <CheckCircle2 className="h-5 w-5" /> Incident Resolved! Postmortem Permanent Fix:
          </div>
          <p className="text-xs leading-relaxed text-slate-200">{scenario.permanentFix}</p>
          <CodeBlock
            code={scenario.expressFixCode}
            language="javascript"
            filename={scenario.expressFixTitle}
          />
        </div>
      )}

      <button
        type="button"
        onClick={() => setPicks({})}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-400 hover:text-white"
      >
        <RotateCcw className="h-3.5 w-3.5" /> Reset All Incidents
      </button>
    </div>
  );
}

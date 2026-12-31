---
title: "DevOps, Docker, K8s, CI/CD & Observability"
category: "DevOps"
priority: "HIGH"
readTime: "12 min"
labLink: "/code-vault"
tags: ["Docker", "Kubernetes", "CI/CD", "Blue-Green", "Canary", "Terraform", "OpenTelemetry", "SLO", "Postmortem"]
---

# DevOps, Docker, Kubernetes, CI/CD & Observability

## Docker Production Mastery
- **Multi-stage builds** (`deps → builder → runner`) shrink Node images from ~1.2GB to ~150MB, removing TypeScript compiler, `devDependencies`, and attack surface.
- **Layer caching:** Copy `package.json` & `package-lock.json` and run `npm ci` *before* copying `src/`!
- **Security:** Run as **non-root `USER appuser`**, use `.dockerignore` (never bake `.env` or `.git` into layers!), scan images in CI (`Trivy` / AWS ECR Inspector), pin base digest/version (never `:latest` in prod!).
- **PID 1 & Signals:** Use `tini` + `CMD ["node", "dist/main.js"]` so `SIGTERM` triggers graceful shutdown instead of hanging 30s and getting `SIGKILL`ed.

## Kubernetes Debugging Scenarios (Interview Gold!)
| Pod Status | Exact Meaning | First Commands |
| :--- | :--- | :--- |
| `CrashLoopBackOff` | Container starts and keeps exiting non-zero | `kubectl logs <pod> --previous`, `kubectl describe pod <pod>` |
| `OOMKilled` (Exit `137`) | Exceeded container cgroup `memory.limits` | Check V8 `--max-old-space-size`, Buffer/RSS leaks, raise limit or fix leak |
| `ImagePullBackOff` | Wrong tag, ECR auth expired, private repo denied | `kubectl describe pod` events, check IRSA/imagePullSecret |
| `Pending` | Scheduler can't place pod (CPU/RAM/AZ/PVC/taint) | `kubectl describe pod` (`FailedScheduling` event), check node capacity |
| `Running (0/1 Ready)` | Container alive, `readinessProbe` failing | Test `/health/ready`, check DB/env/migrations |

### Liveness vs Readiness vs Startup Probe Trap!
- **NEVER check Postgres/Redis inside `livenessProbe`!** If Redis blips for 15 seconds, Kubernetes kills and restarts **ALL** API pods simultaneously, creating a self-inflicted total outage ("restart storm")!
- **`livenessProbe`:** Is the Node.js event loop alive and not deadlocked? (lightweight local check)
- **`readinessProbe`:** Can this pod accept traffic right now? (DB connectivity + not shutting down)
- **`startupProbe`:** Protects slow cold boots so `livenessProbe` doesn't kill a warming app!
- **Zero-downtime shutdown race:** Add `preStop: sleep 10` so ALB/kube-proxy removes the pod from Endpoints *before* Node stops listening on port 3000!

## Deployment Strategies
| Strategy | Risk | Infra Cost | Instant Rollback? | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Rolling Update** | Medium | 1× (+surge) | Slower (re-roll) | Standard stateless APIs (`maxUnavailable: 0`) |
| **Blue-Green** | Low | 2× briefly | **Instant DNS/ALB flip!** | Critical launches, major version upgrades |
| **Canary** | **Lowest** | ~1.1× | **Auto-abort on 5xx/p99!** | High-traffic services with strong metrics |
| **Feature Flags** | Minimal | 1× | **Instant toggle (no deploy!)** | Decouple *deploy* from *release* (trunk-based dev) |

> **Golden Rule for Rollbacks:** Database schema changes MUST be **backward compatible** (Expand & Contract)! Otherwise rolling back app code crashes against the new schema!

## Production CI/CD Pipeline (GitHub Actions / Azure Pipelines)
1. **PR Gate:** Lint + Typecheck (`tsc --noEmit`) + Unit tests + SAST (`npm audit` / Semgrep) + Secret scan (`gitleaks`).
2. **Build & Verify:** Multi-stage Docker build (tagged with immutable Git SHA — never `latest`!) + Integration tests (Testcontainers Postgres/Redis) + `Trivy` vulnerability scan + `nginx -t` / `terraform validate`.
3. **Deploy Staging → Smoke + E2E Playwright → Manual Approval (if regulated) → Canary/Blue-Green Prod.**
4. **OIDC Federation** instead of long-lived AWS access keys inside CI secrets!
5. **Post-deploy:** Automated SLO check (error rate, p99 latency) with auto-rollback!

## Observability: Logs, Metrics, Traces (OpenTelemetry)
- **Logs (Structured JSON):** `pino` with `traceId`, `spanId`, `tenantId`, `userId`, `route`, `durationMs` — **NEVER log passwords, JWTs, API keys, PII, or full credit cards!**
- **Metrics:**
  - **RED** (services/APIs): **R**ate, **E**rrors, **D**uration (p50/p95/p99 — **never trust averages!**)
  - **USE** (infra): **U**tilization, **S**aturation (queues/pools), **E**rrors
  - **Node.js-specific:** Event Loop Lag p99, RSS vs heapUsed, active handles, GC pause time
  - **AI-specific:** TTFT (Time To First Token), tokens/sec, input/output tokens, cost per request, cache hit %, guardrail block rate!
- **Distributed Tracing (OTel):** Propagate W3C `traceparent` across API → SQS → Worker → DB → Bedrock/LLM so one slow checkout trace pinpoints the exact offending SQL query or LLM call!
- **SLI / SLO / Error Budget:** e.g., 99.9% availability over 30 days = **43.2 min** monthly error budget. Fast burn rate alerts page engineers on **symptoms (user pain)**, not noisy CPU spikes!

## Incident Response & Blameless Postmortem
1. **Mitigate first, debug deeply second** (rollback / shed load / failover / scale up).
2. Assign roles: **Incident Commander** (comms & decisions) + **Tech Lead** (hands on keyboard) + **Scribe** (timeline).
3. **Blameless Postmortem** (within 48h): Timeline, Customer Impact, Root Cause (5 Whys), What Went Well, **Action Items with owners & due dates** (e.g., alerts, runbook, automated test, architectural guard).

<details>
<summary>Q: Your API pod deploys fine in staging, passes smoke tests, then in prod gets `502` on 2% of requests during every rolling deploy. Why?</summary>

**Answer:** Classic **termination race condition**! Kubernetes sends `SIGTERM` to the old pod *in parallel* with updating EndpointSlices/ALB target groups. If Node closes its listening socket immediately, ALB routes a few final requests to the dying pod → `502`! Fix: `preStop: sleep 10` + flip `/health/ready` to `503` on `SIGTERM` + drain active connections via `server.close()`.
</details>

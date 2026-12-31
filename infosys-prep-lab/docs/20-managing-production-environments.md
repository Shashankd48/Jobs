---
title: "Managing Production Environments Handbook (7 YoE)"
category: "DevOps & SRE"
priority: "CRITICAL"
readTime: "18 min"
labLink: "/code-vault"
tags: ["Production", "Environments", "Secrets", "Feature Flags", "Rollback", "Backups", "PITR", "SLOs", "On-Call", "FinOps", "GameDay"]
---

# Managing Production Environments — Complete 7-YoE Operations Handbook

> **The Senior Reality:** Writing code that works on `localhost` is ~30% of the job. Keeping production fast, secure, cost-predictable, rollback-safe, and boring at 3 AM is the other 70%!

## 1. Environment Separation & Parity (`dev` / `staging` / `prod`)
| Environment | AWS Account | Data Policy | Purpose | Cost Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **Local** | Developer laptop | Synthetic seeds / Docker Compose | Fast dev & unit tests | Free |
| **Dev / Preview** | Separate AWS account | Synthetic only | Feature PR previews | Auto-scale to 0 / destroy nightly |
| **Staging** | Separate AWS account | **Anonymized/scrubbed subset — NEVER raw prod PII!** | Integration, E2E, `k6` load, DB migration rehearsal | Smaller instances, **same IaC/VPC/TLS/probes!** |
| **Production** | Locked-down AWS account | Real customer data (encrypted, audited) | Live traffic | Multi-AZ HA, strict IAM, break-glass only |

**Rules That Prevent Disasters:**
1. **Build ONCE, Promote Everywhere:** Compile Docker image once (`app:git-sha-a1b2c3`), verify in Staging, and promote the **exact same immutable digest** to Production — *never rebuild separately for prod!*
2. **Zero Shared Resources:** Never let Staging share a Redis, SQS queue, S3 bucket, or DB cluster with Production.
3. **All Infra in IaC (Terraform/CDK):** No click-ops in the AWS console! Run scheduled drift detection so nobody accidentally opened port `22` or `5432`.

## 2. Config & Secrets Management Lifecycle
1. **Fail Fast at Boot (Zod Env Validation):** Never let the app boot with `undefined` env vars and crash 2 hours later on the first checkout!
```ts
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_PUBLIC_KEY: z.string().min(50),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),
});

export const env = EnvSchema.parse(process.env); // Crashes loudly at deploy time if missing!
```
2. **Zero-Downtime Secret Rotation (Dual-Key Pattern):**
   - Generate new key (`v2`) → deploy app accepting **BOTH `[v2, v1]`** for verification (sign new tokens with `v2`) → wait > max token TTL (e.g., 24h) → retire `v1`!
   - Works identically for JWT keys, webhook HMAC secrets, API keys, and DB passwords (AWS Secrets Manager auto-rotation + RDS Proxy!).
3. **No Static AWS Keys:** Use OIDC Federation in CI/CD (GitHub Actions → AWS IAM Role) and Task Roles/IRSA in ECS/EKS.

## 3. Release Engineering & Safe Rollback Matrix
- **Decouple Deploy from Release:** Ship unfinished features behind **Feature Flags** (LaunchDarkly / Unleash / ConfigCat / DB-backed) so you can enable for `1% internal → 10% beta → 100%`, and **kill-switch in 2 seconds with zero redeploy!**
- **Canary Rollouts:** Route `5%` traffic → watch 5xx, p99 latency, business KPI (orders/min!) for 10 min → `25%` → `100%` (auto-abort & revert if SLO trips!).
- **Rollback Decision Matrix:**
  | Change Type | How to Roll Back Safely |
  | :--- | :--- |
  | Stateless API code bug | Flip ALB/Canary back or redeploy previous `git-sha` image (seconds!) |
  | Feature misbehaving | Toggle **Feature Flag OFF** (2 seconds, zero deploy!) |
  | Bad additive DB migration (`ADD COLUMN NULL`) | Safe to roll back app immediately — old code ignores new column! |
  | **Destructive DB migration (`DROP/RENAME`)** | **Cannot simply roll back app!** That's why you ALWAYS use **Expand & Contract**! |
  | Corrupted data / accidental mass `DELETE` | **Point-In-Time Recovery (PITR)** restore to new cluster → diff & replay good rows! |

## 4. Database Operations, Backups & Disaster Recovery
- **Read-Only Default for Humans:** Engineers get **read-only replicas** by default; production writes go through audited CI migrations or **Just-In-Time (JIT) break-glass** approval (1-hour ticketed session, recorded!).
- **Mandatory Safety Guardrails:** `deletion_protection = true`, `multi_az = true`, automated daily snapshots + **continuous PITR (WAL archiving)**, cross-region backup copies for Ransomware/Region DR.
- **Quarterly Restore Drills (GameDay!):** An untested backup is **NOT a backup!** Restore last week’s snapshot into an isolated account, measure real **RTO** (time to recover) & **RPO** (data lost), verify checksums, and update the runbook!
- **Migration Hygiene:** Test every migration on a **prod-sized Staging copy**, measure lock duration, set `SET lock_timeout = '2s'`, and always run `CREATE INDEX CONCURRENTLY`.

## 5. Monitoring, SLOs, Alerts & On-Call Hygiene
- **Define Real SLOs (User Happiness, Not Vanity Metrics):**
  - e.g., **Availability:** `99.9%` of valid API requests succeed over 30 days (**43.2 min** monthly error budget!).
  - e.g., **Latency:** `99%` of `GET /api/*` complete in `< 400ms`.
  - If you burn through your error budget early, **pause risky features and invest in reliability!**
- **Alert Only on Actionable Symptoms (Kill Alert Fatigue!):**
  - **PAGE (Wake human at 3 AM):** Fast SLO burn rate, 5xx > 1%, checkout orders/min dropped 50%, DLQ > 0 growing, DB primary unreachable, disk/inode > 90% filling fast!
  - **TICKET (Handle next morning):** CPU at 72%, TLS cert expires in 20 days, dependency vulnerability warning, NAT bill up 15%.
  - **Every paging alert MUST link directly to a Runbook URL!**

## 6. Incident Command & Blameless Postmortems
1. **Roles on a SEV1:** **Incident Commander** (owns comms & decisions — doesn't type commands!), **Operations Lead** (mitigates on keyboard), **Scribe/Comms** (timeline + status page every 15 min).
2. **Mitigate first, debug second!** Ask *"What changed in the last 2 hours?"* (deploy, flag, config, traffic spike, 3rd-party outage).
3. **Blameless Postmortem (within 48h):** Never ask *"Who broke prod?"* — ask *"What missing guardrail allowed a reasonable human to cause this outage?"* Produce tracked Jira tickets (owners + due dates) for alert/test/design fixes!

## 7. Capacity Planning, Load Testing & FinOps
- **4 Types of `k6` Load Tests:**
  - **Load:** Expected peak traffic (verify p95/p99 & error rate).
  - **Stress:** Gradually ramp past peak until it breaks (find the *first* bottleneck: CPU, DB pool, Redis RAM, NAT, event loop!).
  - **Spike:** Instant 10× burst (flash sale / notification blast — verify autoscaling & load shedding!).
  - **Soak (Endurance):** Moderate load for 6–12 hours (catches **memory leaks, connection leaks, disk/inode growth!**).
- **FinOps Discipline:** Tag every AWS resource (`env`, `service`, `team`, `owner`); set **AWS Budgets** anomaly alerts; enforce **CloudWatch log retention** (e.g., 14–30d, archive to S3 Glacier!); use **free S3/DynamoDB VPC Gateway Endpoints**; track **`$ / 1,000 requests`** and **`$ / tenant` LLM spend**!

## 8. Routine Maintenance & Compliance Hygiene
- **Monthly Patching:** Rebuild Docker base images for OS CVEs, rotate non-automated certs/tokens, review `npm audit`, upgrade Node LTS / Postgres minor versions *on Staging first*!
- **Access Reviews (SOC 2 / ISO 27001):** Offboard departing devs within hours (revoke SSO, GitHub, VPN, AWS), enforce MFA everywhere, keep **immutable append-only audit logs** (who accessed what tenant record / ran what admin action / approved what deploy).
- **Runbook Repo:** Keep living runbooks right beside code for the top 5 scares (Nginx/ALB down, Redis OOM, DB lock storm, Payment webhook backlog, Runaway AI spend).

<details>
<summary>Q: Why is paging on `CPU > 80%` a bad production alerting strategy?</summary>

**Answer:** High CPU alone does NOT always mean users are suffering (a healthy autoscaling pod happily runs at 80% CPU while p99 stays 60ms!) — *and* conversely, users can suffer 100% outage at 5% CPU (deadlock, pool leak, bad DNS, Redis OOM!). Page on **user-facing symptoms & SLO burn rates** (5xx, p99 latency, stuck queue age), and track CPU on dashboards for capacity planning!
</details>

<details>
<summary>Q: How do you rotate a JWT signing secret or webhook HMAC secret in production with zero logged-out users?</summary>

**Answer:** **Dual-key (multi-key) rotation!** Publish the new key `kid: v2` in JWKS alongside `kid: v1`. Flip token signing to `v2` while APIs accept signatures from **both `v2` and `v1`**. Once the max access-token TTL has passed (e.g., 15–60 min), safely remove `v1` from verification. Zero downtime and zero forced logouts!
</details>

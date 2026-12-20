[← 08 Linux & Networking](08-linux-networking-and-servers.md) | [🏠 Master README](../README.md) | [Next: 10 Testing, AI & Leadership →](10-testing-ai-and-leadership.md)

# 09 — Cloud (AWS & Azure), Docker, CI/CD & Observability

> **Day 6 (Afternoon) • ~3 hrs • Priority: CRITICAL**  
> **CV Tie-In:** `AWS (EC2, S3, RDS, CloudFront, VPC, IAM, ALB/NLB, SQS, SNS, Lambda)`, `Azure Pipelines/ACR`, `Docker`, `Docker Compose`, `GitHub Actions`, `Jenkins`, `OpenTelemetry`, `Prometheus`, `Grafana` — *Matchcare, Cordly.io, Easework, MockHero*

---

## 1. Production AWS VPC Network Architecture (Draw This Cold!)

```mermaid
flowchart TB
    Internet["Internet Users"] --> CF["CloudFront CDN + WAF\n(Static Assets / TLS)"]
    CF --> S3[("S3 Private Bucket\n(OAC — Origin Access Control)")]
    Internet --> IGW["Internet Gateway (IGW)"]

    subgraph VPC["AWS VPC (10.0.0.0/16) — Multi-AZ"]
        subgraph Pub["Public Subnets (AZ-a & AZ-b)"]
            ALB["ALB (L7 HTTP/HTTPS/WSS)"]
            NAT["NAT Gateway\n(Outbound only)"]
        end
        subgraph Priv["Private Subnets (AZ-a & AZ-b)"]
            App1["NestJS Container / EC2\n(AZ-a)"]
            App2["NestJS Container / EC2\n(AZ-b)"]
            RDS[("RDS Primary + Standby\n(Multi-AZ, NOT public!)")]
            Redis[("ElastiCache Redis")]
        end
    end

    IGW --> ALB
    ALB --> App1
    ALB --> App2
    App1 --> NAT
    App2 --> NAT
    NAT --> IGW
    App1 --> RDS
    App2 --> RDS
    App1 --> Redis
    App2 --> Redis
```

### Core AWS Concepts You Must Contrast Instantly
- **Public vs Private Subnet:** Public subnet route table points `0.0.0.0/0 → IGW`. Private subnet points `0.0.0.0/0 → NAT Gateway` (so backend servers can call Binance/KuCoin/Stripe outbound **without** being reachable directly from the internet!).
- **Security Group (SG) vs NACL:**
  - **SG (Instance/ENI level):** **Stateful** (return traffic auto-allowed), **Allow rules only**. Always reference SG-to-SG (e.g., RDS SG allows port `5432` **only from `App-SG`**, never `0.0.0.0/0`!).
  - **NACL (Subnet level):** **Stateless** (must explicitly allow *both* inbound AND ephemeral outbound ports `1024–65535`!), supports **Allow & Deny** rules.
- **ALB vs NLB:**
  - **ALB (Layer 7 HTTP/HTTPS/WebSocket):** Path/host routing (`/api/*`), TLS termination, WAF integration, sticky sessions, health checks.
  - **NLB (Layer 4 TCP/UDP):** Static IP per AZ, ultra-low latency, millions of RPS, preserves client source IP.
- **S3 Presigned URLs + CloudFront OAC (`MockHero`, `Edviro`):**
  - Keep S3 bucket **100% private**. Serve private downloads via short-lived **presigned `GET` URLs**, and direct browser uploads via **presigned `PUT` URLs** (offloads giant file bytes from your Node.js RAM/bandwidth!). For public CDN media, use CloudFront with **OAC (Origin Access Control)**.
- **IAM Least Privilege:** Never share root account or hardcode AWS Access Keys on EC2! Attach **IAM Roles** (EC2 instance profile / ECS task role) granting only exact actions (e.g., `s3:PutObject` on `arn:aws:s3:::bucket/uploads/*`).
- **RDS Multi-AZ vs Read Replica:**
  - **Multi-AZ:** **Synchronous** replication to standby in another AZ → **High Availability / Auto-Failover** (cannot serve reads!).
  - **Read Replica:** **Asynchronous** replication → **Read Scaling** (reports/analytics, watch lag!).

---

## 2. Docker & Docker Compose Best Practices

### Production Multi-Stage `Dockerfile` (Minimal, Fast, Non-Root!)

```dockerfile
# Stage 1: Build TypeScript
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Stage 2: Minimal Runtime Image
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Run as non-root user for security!
USER node
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/package.json ./

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/v1/health/live || exit 1
CMD ["node", "dist/main.js"]
```

- **Why Multi-Stage?** Excludes `devDependencies`, TypeScript compiler, and source maps from final image (~3× smaller, faster deploys, smaller attack surface!).
- **Why `npm ci`?** Deterministic install strictly from `package-lock.json` (fails if out of sync!).
- **Layer Caching Trick:** Always copy `package*.json` and run `npm ci` *before* `COPY src ./src` so code edits reuse the cached `node_modules` layer!
- **Docker Compose Networking:** Services communicate by **service name** (e.g., `redis://redis:6379`, NOT `localhost:6379`!). Only expose ports you need externally (`127.0.0.1:4551:4551` when behind host NGINX so firewall isn't bypassed!).

---

## 3. CI/CD Pipelines: GitHub Actions, Jenkins & Azure DevOps (`Matchcare`)

```mermaid
flowchart LR
    PR["Pull Request"] --> Q["1. Quality Gate\nlint, format, tsc --noEmit,\nJest/Vitest, audit-ci"]
    Q --> B["2. Docker Build\n& Tag (:sha)"]
    B --> Push["3. Push to Registry\n(ECR / ACR / GHCR)"]
    Push --> Stage["4. Deploy Staging\n+ Migrate + Smoke Test"]
    Stage --> Gate["5. Manual Approval\nGate (Prod)"]
    Gate --> Prod["6. Deploy Prod\n(Rolling / Blue-Green)"]
    Prod --> Ver["7. Health Check &\nAuto-Rollback"]
```

### Deployment Strategies (Know Zero-Downtime Trade-Offs!)
- **Rolling Update:** Replaces containers gradually (low extra cost; brief mixed v1/v2 period — **migrations must be backward-compatible!**).
- **Blue-Green:** Spin up full v2 stack (`Green`), smoke test, flip ALB/DNS from `Blue → Green` (instant rollback by flipping back! 2× compute temporarily).
- **Canary:** Route 5% → 25% → 100% traffic to v2 while watching error rate/p95 latency alerts.

> [!IMPORTANT]
> **Expand-and-Contract DB Migrations (Zero-Downtime Law!):** Never rename or drop a column in the same deploy that stops reading it!  
> 1. **Expand:** Add new nullable column (both v1 & v2 work).  
> 2. **Migrate/Backfill:** Deploy v2 writing both columns; backfill old rows in batches.  
> 3. **Contract:** Deploy v3 reading only new column; drop old column in a *later* release.

---

## 4. Observability: The 3 Pillars (`OpenTelemetry`, `Prometheus`, `Grafana`)

| Pillar | What It Answers | CV Tooling | Key Practice |
| :--- | :--- | :--- | :--- |
| **Logs** | *What happened on this event?* | Winston / Pino (JSON), Azure Log Analytics | Structured JSON + **`traceId` / `requestId` / `tenantId`** (via `nestjs-cls`!); **redact PII & tokens!** |
| **Metrics** | *How healthy is the system over time?* | **Prometheus + Grafana** | Track **RED** (Rate, Errors, Duration **p95/p99**, NOT just average!) & **USE** (Utilization, Saturation, Errors) |
| **Traces** | *Where did time go across services/DB?* | **OpenTelemetry** (`@azure/monitor-opentelemetry`) | W3C `traceparent` header propagates end-to-end: API → DB → Redis → SQS → Worker! |

### Prometheus Quick Concepts
- **Pull-based scraping** over HTTP `/metrics` endpoint.
- **4 Metric Types:**
  - `Counter`: Monotonic increasing (`http_requests_total`) — query with `rate()`.
  - `Gauge`: Goes up & down (`active_websocket_connections`, `memory_rss_bytes`).
  - `Histogram`: Buckets latency durations (`http_request_duration_seconds`) — calculate **p95/p99** via `histogram_quantile(0.95, ...)`.
  - `Summary`: Pre-computed quantiles client-side (harder to aggregate across pods).
- **Cardinality Trap:** **NEVER** put `userId`, `orderId`, or raw URL `/users/123` as a Prometheus label! Explodes time-series RAM (`OOM`). Use normalized route patterns (`/users/:id`).

---

## 5. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: How do you safely let users upload 500 MB videos/PDFs without crashing your Node.js server?</summary>

**Answer:** Never stream 500 MB through Express/Multer RAM! Your NestJS API authenticates the user, validates metadata/quota, generates a short-lived **S3/R2 Presigned `PUT` URL** with `Content-Type` and size conditions, and returns it. The client uploads directly to S3. An **S3 Event Notification → SQS → Worker** then validates magic bytes, runs antivirus scan/post-processing, and updates the DB.
</details>

<details>
<summary>❓ Q2: What is the difference between **RDS Multi-AZ** and **RDS Read Replicas**?</summary>

**Answer:** **Multi-AZ** uses **synchronous** replication to a passive standby in another AZ for **high availability and automatic failover** (zero data loss, cannot accept read traffic). **Read Replicas** use **asynchronous** replication to offload `SELECT`/analytics queries and scale reads (can also be promoted manually in DR, but have replication lag).
</details>

<details>
<summary>❓ Q3: Why shouldn't you use `userId` as a Prometheus metric label?</summary>

**Answer:** Every unique combination of label values creates a separate time series in Prometheus. High-cardinality labels like `userId`, `email`, or unnormalized paths cause **label cardinality explosion**, exhausting Prometheus memory and stalling Grafana queries. Keep user-level lookups in **structured Logs & OpenTelemetry Traces**, not Metrics!
</details>

<details>
<summary>❓ Q4: Explain why `p99` latency is far more useful than `average` latency in production monitoring.</summary>

**Answer:** Averages hide severe tail latency! If 99 requests take 10ms and 1 request takes 5,000ms, the average looks "great" at ~60ms—yet 1% of your users (often your biggest enterprise tenants with huge datasets!) suffer 5-second timeouts. Track `p50`, `p95`, and `p99`.
</details>

<details>
<summary>❓ Q5: Your Docker container keeps exiting with code `137`. What happened?</summary>

**Answer:** Exit code `137` = `128 + 9 (SIGKILL)` — almost always the **Linux OOM Killer** terminated the container for exceeding its memory limit! Check `dmesg`, container memory limits, Node `--max-old-space-size`, and inspect for memory leaks or unbounded buffering.
</details>

<details>
<summary>❓ Q6: Explain Matchcare's Azure DevOps CI/CD pipeline (`PR` vs `Main` vs `Scheduled Audit`).</summary>

**Answer:** PR pipeline validates lint, Prettier, TypeScript typecheck, unit tests, `audit-ci`, and build without deploying. Main pipeline builds Docker image → pushes to **Azure Container Registry (ACR)** → deploys via SSH/script across Dev → Acceptance → Production with **manual environment approval gates**, auto git tagging, and changelog generation. Scheduled nightly audit runs dependency security scans (`audit-ci`) against the current `prod-current` tag.
</details>

---

## ✅ Day 6 PM Checklist
- [ ] Can draw AWS Multi-AZ VPC (Public/Private Subnets, IGW, NAT, SG, ALB, RDS, Redis, S3/CloudFront)
- [ ] Know Security Group vs NACL, ALB vs NLB, IAM Roles, Multi-AZ vs Read Replica
- [ ] Can write a multi-stage non-root Alpine `Dockerfile` with `HEALTHCHECK`
- [ ] Understand Rolling vs Blue-Green vs Canary + Expand-and-Contract DB migrations
- [ ] Can explain Logs/Metrics/Traces (OTel + Prometheus RED/p99 + cardinality rule)

[← 08 Linux & Networking](08-linux-networking-and-servers.md) | [Next: 10 Testing, AI & Leadership →](10-testing-ai-and-leadership.md)

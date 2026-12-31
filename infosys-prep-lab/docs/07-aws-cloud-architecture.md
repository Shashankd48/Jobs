---
title: "AWS Cloud Architecture & Production Traps"
category: "AWS"
priority: "CRITICAL"
readTime: "14 min"
labLink: "/code-vault"
tags: ["AWS", "VPC", "ALB", "ECS", "EKS", "Lambda", "RDS", "S3", "IAM", "SQS", "CloudFront", "FinOps"]
---

# AWS Cloud Architecture (Node.js + AI-First Production Guide)

## Production 3-Tier AWS VPC Blueprint
```text
Internet → Route 53 (DNS) → CloudFront (CDN + WAF) → ALB (Public Subnets: AZ-a, AZ-b)
                                                          │
                                                          ▼
                             Private App Subnets (AZ-a, AZ-b): ECS Fargate / EKS (Node.js API)
                                 │            │               │
         (free S3 Gateway EP) ◄──┘            │               └──► NAT Gateway (outbound 3rd-party APIs only)
                                              ▼
                             Private Data Subnets (AZ-a, AZ-b): RDS PostgreSQL Multi-AZ + ElastiCache Redis
```
**Key Networking Questions:**
- **Security Group (SG) vs NACL:**
  - **SG:** Stateful (return traffic auto-allowed), allow-only rules, attached to ENIs (instances/tasks/ALB). Chain **SG → SG** (`alb_sg -> ecs_sg -> rds_sg`), never open `0.0.0.0/0` to port `5432`!
  - **NACL:** Stateless (must explicitly allow ephemeral return ports `1024–65535`!), allow & deny rules, subnet boundary.
- **IGW vs NAT Gateway:** IGW = bidirectional public subnet internet; NAT = outbound-only for private subnets (expensive! ~$0.045/GB — **always attach free VPC Gateway Endpoints for S3 & DynamoDB** and Interface Endpoints where traffic is heavy!).
- **AZ-level High Availability:** One NAT Gateway per AZ so losing `AZ-a` doesn't kill outbound traffic from `AZ-b`!

## Compute: EC2 vs ECS Fargate vs EKS vs Lambda

| Service | Scaling & Cold Start | Best For | Common Trap |
| :--- | :--- | :--- | :--- |
| **EC2 + ASG** | Slow boot (mins), full OS control | Legacy stateful workloads, custom kernels/GPUs | Patching, Nginx SPOF, SSH drift |
| **ECS Fargate** | Serverless containers, ~20–45s scale | **Sweet spot for most Node.js APIs!** Zero K8s control-plane ops | Need `stopTimeout` + graceful SIGTERM + VPC endpoint for ECR/Secrets |
| **EKS (Kubernetes)** | Fast pod scale (~5s if nodes warm) | Large multi-team microservices, custom Helm/Istio/GPU AI inference | Operational complexity, CNI IP exhaustion, cost |
| **AWS Lambda** | Instant burst (1000+ concurrent), cold start 100ms–2s | Event-driven SQS/S3/EventBridge glue, webhooks, bursty APIs | **DB connection exhaustion** (use **RDS Proxy**!), 15-min max timeout, 250MB zip |

> **Interview Winner — Lambda Cold Starts in Node.js:** Keep bundle tiny (esbuild tree-shaking), initialize SDK clients/DB pools **outside the handler** (warm reuse), use ARM64/Graviton (cheaper + faster!), avoid VPC unless required (ENI Hyperplane improved it, still adds setup), or use **Provisioned Concurrency** for latency-critical paths.

## Storage & Databases on AWS
- **RDS Multi-AZ vs Read Replica:**
  - **Multi-AZ:** Synchronous standby in second AZ = **High Availability / HA failover (~60–120s)**, *cannot serve reads*.
  - **Read Replica:** Asynchronous replication = **Read Scaling** (watch replication lag!).
  - **Aurora PostgreSQL:** Cloud-native storage spanning 3 AZs (6 copies), instant failover (<30s), up to 15 read replicas with <10–20ms lag, **Aurora Serverless v2**, and **`pgvector`** support!
- **ElastiCache (Redis / Valkey):** Always enable encryption in transit + at rest, Multi-AZ w/ Auto-Failover, **Cluster Mode Enabled** when dataset > 1 node RAM or write TPS > single shard. Watch `DatabaseMemoryUsagePercentage` & `EngineCPUUtilization`!
- **S3 Production Best Practices:**
  - **Presigned URLs** (`PutObject` / `GetObject`) for direct client uploads/downloads — offloads Node.js RAM & ALB bandwidth completely!
  - **Block Public Access ON** + **CloudFront OAC (Origin Access Control)** for private static assets.
  - **S3 Lifecycle Rules** (Standard → Intelligent-Tiering → Glacier) + **SSE-KMS encryption** + Versioning + Object Lock for audit compliance.
  - **Multipart Upload** for files > 100MB; trigger **S3 Event → SQS → Malware scan (ClamAV) / PDF-RAG ingestion worker!**

## Security, IAM & Secrets
- **Zero Static AWS Keys in Code!** Use **ECS Task Role / EKS IRSA / EC2 Instance Profile** with least-privilege IAM actions & resource ARNs.
- **AWS Secrets Manager** (auto-rotation for RDS passwords!) vs **SSM Parameter Store** (free standard tier for non-rotating configs).
- **WAF + Shield Standard** on CloudFront/ALB for OWASP rules, bot control, and rate limiting.
- **AWS KMS** envelope encryption (generate data key per tenant/field — e.g., encrypting Binance API keys in `Cordly.io`!).

## AWS AI-First Stack (Senior Differentiator)
- **Amazon Bedrock:** Managed serverless access to Claude, Nova, Llama, Titan Embeddings with **IAM auth, zero training on your data, VPC PrivateLink**, and **Bedrock Guardrails** (PII masking, denied topics, prompt attack filter!).
- **Bedrock Knowledge Bases** vs **Custom RAG (`Aurora pgvector` / `OpenSearch Serverless`):** Knowledge Bases = fast MVP; Custom RAG = full control over chunking, metadata ACL filtering, hybrid RRF, reranking, semantic caching, and evaluation!
- **Observability:** CloudWatch Logs/Metrics/Alarms + AWS X-Ray / OpenTelemetry + Cost Explorer / Budgets alerts (FinOps!).

## Real AWS Incident Scenarios
1. **ALB returning 502 intermittently after deploying Node.js container:**
   - Check Node `keepAliveTimeout` (default 5s < ALB 60s!) → bump to `65000ms` & `headersTimeout = 66000ms`.
   - Check **Target Group Health Check** path/status & **Deregistration Delay** (300s default slows deploys; lower to 30s and match K8s/ECS `preStop`!).
2. **Lambda suddenly failing with `FATAL: remaining connection slots are reserved`:**
   - 500 concurrent Lambdas each opened a PG client → put **RDS Proxy** in front!
3. **AWS Bill spiked 4× in one week!**
   - Usual suspects: **NAT Gateway data transfer** (missing S3 VPC Gateway Endpoint!), unbounded **CloudWatch log retention** (`Never expire`), idle unattached EBS/EIP/NATs, or uncached **Bedrock/LLM token loops**!

<details>
<summary>Q: Why would you choose ECS Fargate over Lambda for a high-throughput Node.js API serving steady 2,000 RPS?</summary>

**Answer:** Steady high traffic is **cheaper and lower-latency** on ECS Fargate (persistent connections, warm V8 JIT, L1 in-memory cache reuse, WebSockets/SSE streaming, no cold starts, no RDS Proxy requirement for basic pooling). Reserve Lambda for bursty/spiky, event-driven glue (S3 uploads, SQS webhooks, EventBridge cron).
</details>

<details>
<summary>Q: You put an ALB in front of ECS tasks in private subnets, and suddenly the tasks can't pull images from ECR or reach Secrets Manager. Why?</summary>

**Answer:** Private subnets have **no public IP and no direct IGW route**. You must either route outbound through a **NAT Gateway** in a public subnet, OR attach **VPC Interface Endpoints** for `ecr.api`, `ecr.dkr`, `logs`, `secretsmanager` + **Gateway Endpoint** for `s3` (ECR layers live in S3!).
</details>

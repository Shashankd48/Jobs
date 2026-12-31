# AWS Cloud Architecture Cheat Sheet (Senior Backend + AI-First)

## Core Production Decisions Interviewers Grill You On
1. **ALB vs NLB:**
   - **ALB (Layer 7 HTTP/HTTPS):** Path/host routing, TLS termination, WAF, sticky sessions, gRPC/WebSockets, target deregistration delay (set Node `keepAliveTimeout` = 65s > ALB 60s!).
   - **NLB (Layer 4 TCP/UDP):** Ultra-low latency, static Elastic IP, preserves client IP, millions of RPS.
2. **RDS Multi-AZ vs Read Replica:**
   - **Multi-AZ:** *High Availability & DR* (synchronous replication to standby, automatic failover ~60–120s, standby CANNOT serve reads!).
   - **Read Replica:** *Read Scaling* (asynchronous replication — watch out for **replication lag** causing "read-your-own-writes" bugs!).
3. **S3 Presigned URLs + VPC Gateway Endpoint:**
   - Clients upload/download directly to S3 — zero Node.js RAM/bandwidth bottleneck.
   - Always create a **free S3 Gateway VPC Endpoint** so EC2/ECS/Lambda traffic never pays NAT Gateway \$0.045/GB charges!
4. **SQS Standard vs FIFO:**
   - **Standard:** Nearly unlimited TPS, *at-least-once*, best-effort ordering → consumers MUST be idempotent!
   - **FIFO:** Exact ordering per `MessageGroupId`, 300–3,000+ TPS (batching/high-throughput mode), 5-min deduplication window.
   - Always set `VisibilityTimeout` >= 6x worker processing time, long-polling (`20s`), and attach a **DLQ** with CloudWatch alarm (`ApproximateNumberOfMessagesVisible > 0`).
5. **IAM Roles over Static Keys:**
   - Never embed `AWS_ACCESS_KEY_ID` inside Docker images or `.env`! Use ECS Task Role / EKS IRSA / EC2 Instance Profile + AWS Secrets Manager (auto-rotation).
6. **AWS AI-First Stack (Senior Differentiator):**
   - **Amazon Bedrock** (Claude, Titan, Llama via IAM, zero data retention, Guardrails for PII/prompt injection, Knowledge Bases for managed RAG).
   - **Aurora PostgreSQL + `pgvector`** or **OpenSearch Serverless** for hybrid vector + BM25 search.
   - **Step Functions + Lambda / ECS Workers** for multi-step async agentic document ingestion & chunking.
   - **CloudWatch + X-Ray / OpenTelemetry** tracing token count, latency (TTFT), cost/request, and hallucination eval metrics.

# Senior Backend & AI-First Engineer Prep Lab (7 YoE)

Company-agnostic interactive interview preparation workbench calibrated for a **7-year experienced Senior / Lead Backend & AI-First Engineer (Node.js + TypeScript + AWS)** — combining a real Next.js App Router frontend, a VS Code Dark+ browser workbench, 6 Express.js production samples, 7 standalone runnable concurrency/edge-case/AI labs, production SQL/Lua/Nginx/Terraform/Docker/K8s blueprints, 14 deep-dive guides, and 56 scenario flashcards.

## Quick Start

```bash
cd d:\Projects\Jobs\infosys-prep-lab
npm install
npm run dev
```

Open **http://localhost:3005**

## Run Standalone Node.js Edge-Case Labs (Zero External Dependencies)

```bash
npm run lab:all        # Run all 6 backend/AI labs back-to-back
npm run lab:race       # 50 concurrent buyers racing for stock = 1
npm run lab:redis      # Redis OOM (noeviction vs LRU) + Singleflight + Circuit Breaker
npm run lab:ratelimit  # Fixed Window 2x boundary burst vs Sliding Log vs Token Bucket
npm run lab:outbox     # Transactional Outbox + Idempotency + DLQ + HMAC timingSafeEqual
npm run lab:eventloop  # Event loop ordering, lag detector & streams backpressure
npm run lab:ai         # Mini Hybrid RAG (BM25 + Cosine + RRF), PII scrub & prompt-injection block
```

## Optional: Reproduce Real Postgres, Redis OOM & Nginx Outages in Docker

```bash
docker compose -f docker-compose.lab.yml up -d
```

- **PostgreSQL 16:** `localhost:5439` (preloaded with `infra/sql/01-race-condition-postgres.sql`)
- **Redis 7 (16MB `noeviction` OOM lab):** `localhost:6389`
- **Nginx reverse proxy:** `http://localhost:8088` (stop with `docker stop lab-nginx` to simulate outage!)

## Production Build & Typecheck

```bash
npm run lint
npm run build
npm run start
```

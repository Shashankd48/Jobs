export type StudyPhase =
  | 'Phase 1: Outages & Runtime'
  | 'Phase 2: Data, Distributed & AWS'
  | 'Phase 3: DevOps, Security & AI-First'
  | 'Phase 4: Architecture & Mock Defense';

export interface SprintTask {
  id: string;
  phase: StudyPhase;
  title: string;
  href: string;
  kind: 'Doc' | 'Lab' | 'Vault' | 'Drill';
  duration: string;
}

export const SPRINT_TASKS: SprintTask[] = [
  { id: 't1', phase: 'Phase 1: Outages & Runtime', title: 'Read Case Study 01: Race Conditions & DB Locking', href: '/docs/01-concurrency-and-race-conditions', kind: 'Doc', duration: '35m' },
  { id: 't2', phase: 'Phase 1: Outages & Runtime', title: 'Run Interactive Race Condition Lab (Stock = 1, 50 Buyers)', href: '/labs/race-condition', kind: 'Lab', duration: '15m' },
  { id: 't3', phase: 'Phase 1: Outages & Runtime', title: 'Read Case Study 02: Redis OOM & Cache Stampede', href: '/docs/02-caching-and-redis-oom', kind: 'Doc', duration: '35m' },
  { id: 't4', phase: 'Phase 1: Outages & Runtime', title: 'Survive Redis OOM Simulator (Breaker + Singleflight + L1)', href: '/labs/redis-oom', kind: 'Lab', duration: '15m' },
  { id: 't5', phase: 'Phase 1: Outages & Runtime', title: 'Read Case Study 03: Nginx Down Production Runbook', href: '/docs/03-nginx-outage-and-networking', kind: 'Doc', duration: '30m' },
  { id: 't6', phase: 'Phase 1: Outages & Runtime', title: 'Solve the Nginx Outage War Room Incident', href: '/labs/nginx-incident', kind: 'Lab', duration: '20m' },
  { id: 't7', phase: 'Phase 1: Outages & Runtime', title: 'Master Node.js Internals, Memory Leaks & Streams', href: '/docs/04-nodejs-internals-and-performance', kind: 'Doc', duration: '40m' },
  { id: 't7b', phase: 'Phase 1: Outages & Runtime', title: 'Review 6 Express Production Samples in VS Code Vault', href: '/code-vault', kind: 'Vault', duration: '30m' },

  { id: 't8', phase: 'Phase 2: Data, Distributed & AWS', title: 'Databases, MVCC, Indexes & Zero-Downtime Migrations', href: '/docs/05-databases-transactions-and-scaling', kind: 'Doc', duration: '45m' },
  { id: 't9', phase: 'Phase 2: Data, Distributed & AWS', title: 'Distributed Systems: Outbox, Saga, SQS, Retries & CAP', href: '/docs/06-distributed-systems-and-reliability', kind: 'Doc', duration: '45m' },
  { id: 't10', phase: 'Phase 2: Data, Distributed & AWS', title: 'Test Rate Limiter Boundary-Burst Bug Lab', href: '/labs/distributed', kind: 'Lab', duration: '15m' },
  { id: 't11', phase: 'Phase 2: Data, Distributed & AWS', title: 'AWS Cloud Architecture (VPC, ALB, ECS, RDS, S3, Bedrock)', href: '/docs/07-aws-cloud-architecture', kind: 'Doc', duration: '45m' },
  { id: 't12', phase: 'Phase 2: Data, Distributed & AWS', title: 'Review Real SQL, Lua, Nginx & Terraform in Code Vault', href: '/code-vault', kind: 'Vault', duration: '30m' },

  { id: 't13', phase: 'Phase 3: DevOps, Security & AI-First', title: 'Docker, Kubernetes Probes, CI/CD & Observability', href: '/docs/08-devops-docker-cicd-observability', kind: 'Doc', duration: '40m' },
  { id: 't14', phase: 'Phase 3: DevOps, Security & AI-First', title: 'Security: JWT Rotation, OAuth/PKCE, SSRF, HMAC, CASL', href: '/docs/09-security-auth-and-api-hardening', kind: 'Doc', duration: '35m' },
  { id: 't15', phase: 'Phase 3: DevOps, Security & AI-First', title: 'AI-First Engineering: RAG, RRF, Agents, MCP & Guardrails', href: '/docs/10-ai-first-backend-engineering', kind: 'Doc', duration: '50m' },
  { id: 't16', phase: 'Phase 3: DevOps, Security & AI-First', title: 'Test Hybrid RAG, ACL Filter & Prompt-Injection Firewall Lab', href: '/labs/ai-rag', kind: 'Lab', duration: '20m' },

  { id: 't17', phase: 'Phase 4: Architecture & Mock Defense', title: 'Read 7-YoE Roadmap, C-A-E-O Framework & STAR Stories', href: '/docs/00-senior-backend-7yoe-roadmap', kind: 'Doc', duration: '20m' },
  { id: 't17b', phase: 'Phase 4: Architecture & Mock Defense', title: 'Study 30 Subtle Production Edge Cases Compendium', href: '/docs/12-production-edge-cases-compendium', kind: 'Doc', duration: '45m' },
  { id: 't17c', phase: 'Phase 4: Architecture & Mock Defense', title: 'Master Express.js, NestJS DI Scope & API Protocols', href: '/docs/13-express-nestjs-and-api-patterns', kind: 'Doc', duration: '35m' },
  { id: 't18', phase: 'Phase 4: Architecture & Mock Defense', title: 'Study 4 System Designs + 10 Extra Rapid-Fire Scenarios', href: '/docs/11-scenario-rapid-fire-and-system-design', kind: 'Doc', duration: '45m' },
  { id: 't19', phase: 'Phase 4: Architecture & Mock Defense', title: 'Complete All 56 Senior Scenario Flashcards Out Loud', href: '/scenarios', kind: 'Drill', duration: '75m' },
  { id: 't20', phase: 'Phase 4: Architecture & Mock Defense', title: 'Run `npm run lab:all` & Re-Drill Shaky/Again Cards', href: '/scenarios', kind: 'Drill', duration: '25m' },
];

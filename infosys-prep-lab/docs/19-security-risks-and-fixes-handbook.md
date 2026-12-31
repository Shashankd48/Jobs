---
title: "Security Risks & Exact Fixes Handbook (OWASP + Cloud + AI)"
category: "Security"
priority: "CRITICAL"
readTime: "18 min"
labLink: "/code-vault"
tags: ["Security", "OWASP", "BOLA", "IDOR", "SSRF", "SQLi", "XSS", "CSRF", "Prototype Pollution", "ReDoS", "Supply Chain"]
---

# Security Risks & How to Fix Them — Vulnerable vs Fixed Code

> **Core Security Mindset:** Assume every external input is malicious, every network boundary can be reached, and **every single check can fail** — so layer independent defenses (*Defense in Depth*) to keep blast radius tiny!

## 1. BOLA / IDOR (OWASP API #1 — Most Common Real Breach!)
**Risk:** Attacker changes `GET /api/invoices/101` to `102` and reads another customer's invoice!
```js
// ❌ VULNERABLE: fetches by ID alone, trusts URL param!
const inv = await db.query('SELECT * FROM invoices WHERE id = $1', [req.params.id]);

// ✅ FIXED: always scope by verified JWT tenantId & ownership!
const inv = await db.query(
  'SELECT * FROM invoices WHERE id = $1 AND tenant_id = $2',
  [req.params.id, req.user.tenantId], // NEVER from req.body or headers!
);
if (!inv.rowCount) return res.status(404).json({ error: 'Not found' });
```
- **Defense in depth:** Add **PostgreSQL Row-Level Security (RLS)** or Database-per-Tenant isolation + CASL policies!

## 2. BFLA (Broken Function-Level Authorization)
**Risk:** Regular user guesses `DELETE /api/admin/users/99` because the UI hid the button, forgetting server-side role/policy check.
- **Fix:** Default-deny authorization middleware on every route (`requireRole('ADMIN')` / `can('delete', 'User')`), plus automated negative auth tests (`expect(userToken DELETE /admin/...).toBe(403)`)!

## 3. Mass Assignment
**Risk:** Attacker sends `{ "name": "Shashank", "role": "ADMIN", "isPaid": true }` and naive `Model.update(req.body)` promotes them to Admin!
```js
// ❌ VULNERABLE:
await User.updateOne({ _id: req.user.id }, { $set: req.body });

// ✅ FIXED: strict Zod allowlist (drops or rejects unknown keys!)
const UpdateProfile = z.object({ name: z.string().min(1).max(80) }).strict();
const safeData = UpdateProfile.parse(req.body);
await User.updateOne({ _id: req.user.id }, { $set: safeData });
```

## 4. SQL Injection & NoSQL Operator Injection
```js
// ❌ VULNERABLE (SQLi):
await pool.query(`SELECT * FROM users WHERE email = '${req.body.email}'`);
// ❌ VULNERABLE (Mongo NoSQL injection): body = { email: { $ne: null }, password: { $ne: null } }
await User.findOne({ email: req.body.email, password: req.body.password });

// ✅ FIXED: parameterized queries + strict string validation (Zod) + bcrypt/Argon2id!
const { email, password } = z.object({ email: z.string().email(), password: z.string().min(8) }).parse(req.body);
const { rows } = await pool.query('SELECT id, password_hash FROM users WHERE LOWER(email) = LOWER($1)', [email]);
```

## 5. SSRF (Server-Side Request Forgery — AWS IAM Theft!)
**Risk:** User enters webhook/avatar URL `http://169.254.169.254/latest/meta-data/iam/security-credentials/` (or decimal IP `http://2852039166/`!) and your server fetches its own cloud credentials!
```js
// ✅ Multi-layer SSRF fix:
// 1. Enforce IMDSv2 on ALL EC2/ECS instances (blocks plain GET metadata theft!)
// 2. Allowlist https: scheme only, block redirects (redirect: 'error')
// 3. Resolve DNS right before fetch & reject private/link-local/loopback CIDRs:
//    127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16, ::1, fc00::/7
// 4. Route outbound user fetches via an isolated egress proxy with strict firewall rules!
```

## 6. XSS, CSRF & CORS Misconfiguration
| Risk | How Attack Works | Exact Fix |
| :--- | :--- | :--- |
| **XSS (Cross-Site Scripting)** | Attacker injects `<script>` stealing tokens/actions | Auto-escape in React (never `dangerouslySetInnerHTML` on untrusted HTML; sanitize with `DOMPurify`), strict **CSP**, **`HttpOnly`** cookies! |
| **CSRF (Cross-Site Request Forgery)** | Malicious site triggers state-changing POST using victim's cookies | `SameSite=Lax/Strict` cookies + CSRF token / double-submit cookie + check `Origin`/`Referer`! |
| **CORS Misconfig** | Reflecting arbitrary `Origin` header with `Access-Control-Allow-Credentials: true` | Strict exact origin allowlist + **`Vary: Origin`** so CDNs never mix tenant headers! |

## 7. JWT Attacks & Session Hijacking
- **`alg: "none"` / Key Confusion:** Always pin `jwt.verify(token, pubKey, { algorithms: ['RS256'], issuer, audience })`.
- **Weak HS256 secret:** Use asymmetric **RS256/EdDSA** (or ≥256-bit cryptographically random secret stored in Secrets Manager).
- **Stolen long-lived token:** 5–15 min access TTL + **refresh token rotation with `family_id` reuse detection**!
- **PII inside JWT:** Payload is only Base64URL-encoded — anyone can read it! Keep only `sub`, `tenantId`, `roles`, `iat`, `exp`.

## 8. Prototype Pollution (JavaScript-Specific!)
**Risk:** Deep-merging `{ "__proto__": { "isAdmin": true } }` pollutes `Object.prototype` across the entire Node.js process!
- **Fix:** Use Zod `.strict()`, reject keys `__proto__` / `constructor` / `prototype` in recursive helpers, create lookup dictionaries with `new Map()` or `Object.create(null)`, and pin modern patched libraries.

## 9. ReDoS (Catastrophic Regex Denial of Service)
**Risk:** Evil input `"aaaaaaaaaaaaaaaaaaaaaaaa!"` against `/^(a+)+$/` locks Node's **single event-loop thread at 100% CPU for minutes**!
- **Fix:** Avoid nested quantifiers, cap input string length *before* regex, lint regexes (`safe-regex`), or use linear-time **`re2`**!

## 10. Path Traversal, Command Injection & Zip Bombs
```js
// ❌ Path Traversal: GET /files?name=../../etc/passwd
res.sendFile(`/uploads/${req.query.name}`);
// ✅ Fixed: resolve + verify prefix!
const safePath = path.resolve(UPLOAD_ROOT, path.basename(String(req.query.name)));
if (!safePath.startsWith(UPLOAD_ROOT + path.sep)) return res.status(400).end();

// ❌ Command Injection: exec(`convert ${req.body.file} out.png`)
// ✅ Fixed: execFile / spawn with arg array (no shell parsing!)
spawn('convert', [safePath, outPath], { shell: false });
```
- **Zip / Decompression Bombs:** Enforce streaming **decompressed byte caps** (not just `Content-Length`!), validate magic bytes, and scan uploads with **ClamAV** in an isolated worker.

## 11. Timing Attacks & Weak Randomness
- Never compare HMAC signatures, API keys, or reset tokens with `===` — use **`crypto.timingSafeEqual(bufA, bufB)`**!
- Never generate OTPs, session IDs, or password-reset tokens with `Math.random()` — use **`crypto.randomBytes()` / `crypto.randomInt()` / `crypto.randomUUID()`**!

## 12. Supply-Chain, Secrets & Dependency Risks (Node.js / npm)
1. Use **`npm ci`** in CI/Docker (deterministic lockfile, never silently pulls drifted versions).
2. Run **`gitleaks`** (pre-commit + CI) so nobody commits `.env`, private keys, or AWS secrets!
3. Run **`npm audit` / Snyk / Trivy / Semgrep** in CI; review new deps (typosquatting, suspicious `postinstall` scripts — consider `--ignore-scripts` in strict envs!).
4. Pin Docker base image versions/digests, run as **non-root `USER`**, and never mount Docker socket into untrusted containers!
5. Rotate **immediately** if a secret ever hits Git (even after `git revert` — it lives in history forever!).

## 13. AI / GenAI Security Risks (Bonus Summary)
- **Indirect Prompt Injection** (hidden commands in PDFs/emails) → untrusted data delimiters, least-privilege tool allowlists, HITL approvals!
- **Cross-Tenant RAG / Semantic Cache Leaks** → ACL `WHERE` pre-filter + tenant/role-scoped cache keys!
- **MCP Tool Poisoning & Confused Deputy** → pin trusted servers, alert on description diffs, pass per-user OAuth scopes (never shared admin tokens)!

## Pre-Release Security Checklist (Copy Into Every PR Template!)
- [ ] Every state-changing & read endpoint checks **authentication + tenant/ownership authorization**
- [ ] Inputs validated with strict **Zod** schema + size limits (`express.json({ limit: '1mb' })`)
- [ ] Zero raw string-interpolated SQL/NoSQL/shell commands
- [ ] Security headers enabled (`Helmet`, HSTS, CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`)
- [ ] Secrets loaded from Secrets Manager / IAM Role (zero hardcoded keys, redacted from logs)
- [ ] Webhooks verify **raw body HMAC** with `timingSafeEqual` + replay timestamp check

<details>
<summary>Q: A secret AWS key was accidentally pushed to a private GitHub repo for 2 minutes, then deleted in the next commit. Is it safe?</summary>

**Answer:** **NO!** It remains permanently in Git commit history, reflogs, and possibly CI logs/bots. **Immediately revoke/rotate the key in IAM**, inspect CloudTrail for unauthorized usage during that window, and only then scrub Git history (`git filter-repo`) + enable GitHub push protection / `gitleaks`!
</details>

<details>
<summary>Q: Why is `Argon2id` or `bcrypt` required for passwords instead of fast `SHA-256`?</summary>

**Answer:** Modern GPUs can compute **billions of SHA-256 hashes per second**, letting attackers brute-force leaked databases in minutes. `Argon2id` (memory-hard + salted) and `bcrypt` (adaptive cost factor) are intentionally slow and expensive to parallelize, stopping offline cracking cold!
</details>

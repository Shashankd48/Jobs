[← 06 System Design](06-system-design-and-architecture.md) | [🏠 Master README](../README.md) | [Next: 08 Linux & Networking →](08-linux-networking-and-servers.md)

# 07 — Security Protocols, Auth & Best Practices

> **Day 5 (Afternoon) • ~2.5 hrs • Priority: CRITICAL (Non-negotiable for Senior/Lead & Fintech/Healthcare SaaS!)**  
> **CV Tie-In:** `JWT`, `OAuth 2.0`, `2FA (otplib)`, `CASL ABAC/RBAC`, `ClamAV`, `TLS/SSL`, `API Security`, `Tenant Isolation`, `Helmet`, `Throttler` — *Matchcare, MockHero, Cordly.io, Edviro*

---

## 1. Authentication Deep Dive: Sessions vs JWT + Refresh Token Rotation

### JWT Structure (`header.payload.signature`)
- **Base64URL-encoded (NOT encrypted!)** — anyone can decode the payload! **NEVER put passwords, PII, API keys, or tenant DB credentials inside a JWT.**
- **Signing Algorithms:**
  - `HS256` (Symmetric): Single shared secret signs & verifies — fine for one backend monolith.
  - `RS256` / `EdDSA` (Asymmetric): Auth server signs with **Private Key**; microservices verify with **Public Key** (`JWKS` endpoint) — far safer for distributed systems!
- **Always pin `algorithms: ['RS256']`** on verify (prevents `alg: "none"` and HMAC confusion attacks!).

### Refresh Token Rotation + Reuse Detection (Gold Standard!)

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth Service
    participant DB as DB / Redis (Hashed Tokens)

    C->>A: POST /auth/login (email, password, TOTP)
    A->>DB: Store SHA-256(refreshToken_1), familyId=F1
    A-->>C: Access JWT (15m) + HttpOnly Cookie refreshToken_1 (7d)
    C->>A: POST /auth/refresh (refreshToken_1)
    A->>DB: Verify hash exists & NOT revoked → Revoke token_1, issue token_2 (family F1)
    A-->>C: New Access JWT (15m) + refreshToken_2
    Note over C,A: If attacker replays stolen refreshToken_1:
    A->>DB: Reuse detected! → REVOKE ENTIRE FAMILY F1 immediately!
```

- **How to immediately revoke a compromised stateless JWT?**
  1. Keep **Access JWT TTL short** (5–15 min).
  2. Maintain a small **Redis deny-list** of revoked `jti` (token IDs) or `userId:tokenVersion` (bump `tokenVersion` on password reset/logout-all) with TTL = remaining access token lifetime.

---

## 2. OAuth 2.0 + Authorization Code Flow with PKCE (`Edviro` Google Login)

```mermaid
sequenceDiagram
    participant U as User / Browser
    participant App as Your Backend / SPA
    participant G as Google Auth Server

    U->>App: Click "Sign in with Google"
    App-->>U: Redirect to Google with client_id, redirect_uri, state, code_challenge (SHA256 of verifier)
    U->>G: Authenticate & Consent
    G-->>U: Redirect back with ?code=AUTH_CODE&state=STATE
    U->>App: Send code + verify state (blocks CSRF!)
    App->>G: Server-to-Server POST /token (code + code_verifier + client_secret)
    G-->>App: ID Token (OIDC JWT) + Access Token
    App->>App: Verify ID Token signature, aud, iss, email_verified → Issue own session/JWT
```

- **OAuth 2.0 = Authorization** (*what can this app access?*).
- **OIDC (OpenID Connect) = Authentication** layer on top of OAuth 2.0 (adds standardized **`id_token`** JWT).
- **Why `state`?** Prevents login CSRF attacks.
- **Why `PKCE` (`code_verifier` / `code_challenge`)?** Prevents stolen authorization codes from being exchanged on mobile/SPAs (now recommended for *all* clients!).

---

## 3. Password Hashing & 2FA / TOTP (`otplib` — `Matchcare`, `MockHero`)

- **Password Hashing:** NEVER use MD5, SHA-1, or plain SHA-256! Use **Argon2id** (modern best) or **bcrypt** (`cost 10–12`) — slow, memory-hard, per-user random salt embedded automatically.
- **TOTP 2FA (RFC 6238 — `otplib`):**
  1. Server generates random Base32 secret per user, displays QR code (`otpauth://totp/...`), encrypts secret at rest (AES-256-GCM / KMS).
  2. Both phone & server compute `HMAC-SHA1(secret, floor(unixTime / 30))` truncated to 6 digits.
  3. Server allows `±1` step clock skew (`window: 1`), rate-limits attempts strictly (e.g., 5 tries / 15 min), and stores **hashed single-use recovery codes**!

---

## 4. Authorization: RBAC vs ABAC (`CASL` in `Matchcare` & `MockHero`!)

- **RBAC (Role-Based Access Control):** Checks coarse role (`ADMIN`, `COUNSELOR`, `CANDIDATE`). Breaks down when you need ownership/attribute rules!
- **ABAC (Attribute-Based Access Control — `CASL`):** Evaluates **Subject + Action + Resource Attributes + Environment**:
  - *"A `COUNSELOR` can `update` a `Dossier` **ONLY IF** `dossier.tenantId === user.companyId` AND `dossier.assignedCounselorId === user.id`."*

```ts
// CASL Ability Builder Example (Matchcare / MockHero Pattern)
import { AbilityBuilder, createMongoAbility } from '@casl/ability';

export function defineAbilitiesFor(user: { id: string; role: string; companyId: string }) {
  const { can, cannot, build } = new AbilityBuilder(createMongoAbility);
  if (user.role === 'SUPER_ADMIN') {
    can('manage', 'all');
  } else if (user.role === 'COUNSELOR') {
    can('read', 'Candidate', { companyId: user.companyId });
    can('update', 'Dossier', { companyId: user.companyId, ownerId: user.id });
    cannot('delete', 'Dossier');
  }
  return build();
}
```

> [!WARNING]
> **#1 Multi-Tenant Security Bug (IDOR / BOLA):** Checking only `if (user.role === 'COUNSELOR')` and then running `SELECT * FROM dossiers WHERE id = :id` lets Counselor A read Counselor B's dossier just by changing the URL ID! **Always scope every DB query by `tenantId` (from verified JWT/CLS, NEVER from request body!) AND verify object-level CASL policy.**

---

## 5. OWASP Top 10 & Production Defense Cheat Sheet

| Vulnerability | Attack Example | Exact Defense (Node / NestJS) |
| :--- | :--- | :--- |
| **Broken Access Control (BOLA/IDOR)** | `GET /api/dossiers/other-user-id` | CASL object-level checks + tenant scoping from JWT/CLS (`DB-per-tenant`!) |
| **SQL Injection** | `' OR 1=1 --` | **Parameterized queries** / ORM bindings (`$1`, `:id`) — NEVER string-concatenate SQL! |
| **NoSQL Injection** | `{ "email": { "$ne": "" } }` | Strict DTO validation (**Zod / class-validator** accepting only strings) + Mongo `sanitizeFilter` |
| **XSS (Cross-Site Scripting)** | `<script>steal()</script>` in comment | Escape output on render, sanitize HTML with `DOMPurify` / `sanitize-html`, strict **CSP** header, `HttpOnly` cookies |
| **CSRF (Cross-Site Request Forgery)** | Malicious site triggers cookie-authenticated `POST` | `SameSite=Lax/Strict` cookies + CSRF double-submit token + check `Origin`/`Referer` |
| **SSRF (Server-Side Request Forgery)** | User passes URL `http://169.254.169.254/latest/meta-data` | Allowlist hostnames/schemes, block private/metadata IP ranges, enforce **AWS IMDSv2**! |
| **Command Injection** | `exec("clamscan " + userFilename)` | Use `execFile`/`spawn` with argument array (no shell!) + randomized UUID filenames |
| **Malicious File Uploads (`Matchcare`)** | Spoofed `.pdf` containing malware / huge zip bomb | Validate magic bytes (not just extension!), enforce size limits, store outside webroot in S3/R2 presigned URLs, scan with **ClamAV**, serve with `Content-Disposition: attachment` |
| **Secrets Exposure** | Hardcoded API keys in Git / logs | AWS Secrets Manager / Env vars, `git` secret scanning, redact `authorization`/`cookie`/`apiKey` in Pino/Winston logs! |
| **Rate-Limit / Brute Force** | Credential stuffing on `/login` | `@nestjs/throttler` + Redis sliding window + IP/account exponential lockouts + WAF |

---

## 6. Cryptography & Transport Security Essentials
- **Encoding vs Hashing vs Encryption:**
  - *Encoding (Base64):* Reversible, zero secrecy (for transport).
  - *Hashing (Argon2/bcrypt/SHA-256):* One-way irreversible (passwords, integrity checks, webhook HMAC).
  - *Encryption (AES-256-GCM / RSA):* Reversible **only with key** (encrypting Binance/KuCoin user API secrets & tenant DB credentials at rest!).
- **Security Headers (`helmet`):** `Strict-Transport-Security` (HSTS), `Content-Security-Policy` (CSP), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`.
- **Encryption in Transit:** TLS 1.3 everywhere (including internal DB/Redis connections in prod!).

---

## 7. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: Explain the difference between Authentication, Authorization, RBAC, and ABAC (CASL).</summary>

**Answer:** Authentication proves *identity* (`401` if missing — JWT/OAuth/2FA). Authorization decides *permitted actions* (`403` if denied). RBAC grants permissions strictly by role name (`ADMIN`). ABAC (`CASL`) adds contextual **resource/subject attributes** (e.g., `companyId === user.companyId && status === 'DRAFT'`), preventing horizontal privilege escalation (IDOR/BOLA).
</details>

<details>
<summary>❓ Q2: If a user steals a JWT Refresh Token and exchanges it, how does Refresh Token Rotation catch them?</summary>

**Answer:** Each refresh token belongs to a `familyId` and is **single-use** (stored hashed in DB/Redis). When the legitimate user uses `token_1`, we revoke `token_1` and issue `token_2`. If the attacker later replays `token_1` (or vice versa), the server sees a revoked token reused → **immediately revokes the entire `familyId`**, forcing re-login with password/2FA.
</details>

<details>
<summary>❓ Q3: Why is `JSON.stringify(req.body)` dangerous when verifying Razorpay / Stripe / Telegram webhook signatures?</summary>

**Answer:** Re-serializing parsed JSON can alter key ordering, whitespace, or Unicode escaping, producing a **different byte stream** than what the sender signed—breaking valid HMACs! Always capture and verify against the raw request `Buffer` (`rawBody: true` in NestJS).
</details>

<details>
<summary>❓ Q4: What is SSRF and how do you defend against AWS EC2 credential theft via IMDS?</summary>

**Answer:** In SSRF, an attacker tricks your backend into fetching an internal URL like `http://169.254.169.254/latest/meta-data/iam/security-credentials/`. Defenses: (1) Allowlist trusted domains & block RFC1918/link-local IPs after DNS resolution (prevents DNS rebinding!), (2) **Enforce IMDSv2** on EC2 (requires a session-token PUT header, blocking simple GET SSRF), (3) Follow least-privilege IAM roles.
</details>

<details>
<summary>❓ Q5: In Matchcare, why do we run ClamAV on uploaded candidate documents even when uploading to S3/private storage?</summary>

**Answer:** Because other authenticated users (counselors, employers, admins) later download those PDFs/DOCX files onto their corporate laptops. Validating magic bytes prevents extension spoofing, ClamAV catches known malware signatures before files are persisted/served, randomized object keys prevent path traversal, and presigned URLs expire quickly.
</details>

<details>
<summary>❓ Q6: What's the difference between **Symmetric Encryption** (AES-256-GCM) and **Asymmetric Encryption** (RSA/ECDSA)?</summary>

**Answer:** Symmetric uses **one shared secret key** for encrypt & decrypt (super fast — ideal for encrypting Binance/KuCoin API secrets or DB columns at rest via AWS KMS envelope encryption; GCM also authenticates tamper-integrity!). Asymmetric uses a **public/private key pair** (ideal for TLS handshakes, key exchange, and RS256 JWT signing across microservices).
</details>

---

## ✅ Day 5 PM Checklist
- [ ] Can draw Refresh Token Rotation + Reuse Detection & OAuth 2.0 + PKCE flows
- [ ] Understand Argon2/bcrypt, TOTP 2FA (`otplib`), and `HS256` vs `RS256`
- [ ] Can write a CASL ABAC rule preventing IDOR/BOLA
- [ ] Can explain all OWASP Top 10 mitigations + ClamAV file upload hardening + AWS IMDSv2
- [ ] Clearly distinguish Encoding vs Hashing vs Symmetric vs Asymmetric Encryption

[← 06 System Design](06-system-design-and-architecture.md) | [Next: 08 Linux & Networking →](08-linux-networking-and-servers.md)

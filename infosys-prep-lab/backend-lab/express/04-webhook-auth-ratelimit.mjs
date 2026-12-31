// ============================================================================
// EXPRESS 04: Security — HMAC Webhook Verification, JWT Auth & Rate Limiter
// Covers: Raw-body HMAC + timingSafeEqual + replay window, RS256 alg pinning,
//         Redis Lua sliding-window rate limit, fail-open option on Redis outage
// ============================================================================
import express from 'express';
import crypto from 'node:crypto';

// 1. Timing-Safe Raw-Body Webhook Verifier (Stripe / Razorpay / GitHub)
export function createWebhookRouter({ webhookSecret, queue }) {
  const router = express.Router();

  // MUST mount express.raw({ type: 'application/json' }) BEFORE this router!
  router.post('/payments', async (req, res) => {
    const rawBody = req.body; // Buffer — NEVER use JSON.stringify(req.body)!
    const sigHeader = req.get('x-signature') || '';
    const tsHeader = Number(req.get('x-timestamp') || '0');

    // Replay-attack protection: reject webhooks older than 5 minutes
    if (!Number.isFinite(tsHeader) || Math.abs(Date.now() - tsHeader) > 5 * 60_000) {
      return res.status(401).json({ error: 'Stale or missing webhook timestamp' });
    }

    const signedPayload = Buffer.concat([Buffer.from(`${tsHeader}.`), rawBody]);
    const expectedHex = crypto
      .createHmac('sha256', webhookSecret)
      .update(signedPayload)
      .digest('hex');

    const a = Buffer.from(expectedHex, 'utf8');
    const b = Buffer.from(sigHeader, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const event = JSON.parse(rawBody.toString('utf8'));
    // Fast ACK (<200ms) — push heavy fulfillment/email to SQS/BullMQ worker!
    await queue.enqueue({ eventId: event.id, type: event.type, payload: event.data });
    return res.status(200).json({ received: true });
  });

  return router;
}

// 2. Express JWT Auth + Tenant Scoping Middleware (Blocks BOLA / IDOR!)
export function requireAuth({ jwtVerify, publicKey, redis }) {
  return async (req, res, next) => {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Missing bearer token' });

    try {
      // ALWAYS pin algorithms to block `alg: none` & HS/RS key confusion attacks!
      const claims = jwtVerify(token, publicKey, {
        algorithms: ['RS256'],
        issuer: 'https://auth.example.com',
        audience: 'api.example.com',
      });

      // Instant logout / admin ban check via Redis revocation timestamp
      const revokedBefore = await redis.get(`revoked:user:${claims.sub}`).catch(() => null);
      if (revokedBefore && claims.iat * 1000 < Number(revokedBefore)) {
        return res.status(401).json({ error: 'Token revoked — please sign in again' });
      }

      req.user = {
        id: claims.sub,
        tenantId: claims.tenantId,
        roles: claims.roles || [],
      };
      next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired access token' });
    }
  };
}

// 3. Distributed Sliding-Window Rate Limiter Middleware (Atomic Redis Lua!)
const SLIDING_WINDOW_LUA = `
  local key = KEYS[1]
  local now = tonumber(ARGV[1])
  local window = tonumber(ARGV[2])
  local limit = tonumber(ARGV[3])
  local member = ARGV[4]

  redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
  local count = redis.call('ZCARD', key)
  if count >= limit then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retryAfter = math.max(0, window - (now - tonumber(oldest[2])))
    return { 0, count, retryAfter }
  end
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window)
  return { 1, count + 1, 0 }
`;

export function createRateLimiter({ redis, limit = 60, windowMs = 60_000, failOpen = true }) {
  return async (req, res, next) => {
    const identity = req.user?.id || req.ip;
    const key = `rl:${req.baseUrl}:${identity}`;
    const now = Date.now();
    const member = `${now}:${crypto.randomBytes(4).toString('hex')}`;

    try {
      const [allowed, count, retryAfterMs] = await redis.eval(
        SLIDING_WINDOW_LUA, 1, key, now, windowMs, limit, member,
      );
      res.setHeader('X-RateLimit-Limit', String(limit));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - count)));
      if (Number(allowed) === 0) {
        res.setHeader('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
        return res.status(429).json({ error: 'Too many requests' });
      }
      next();
    } catch {
      // Fail open for general API (stay available if Redis OOMs); fail CLOSED for auth/OTP!
      if (failOpen) return next();
      return res.status(503).json({ error: 'Rate limiter temporarily unavailable' });
    }
  };
}

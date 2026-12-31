// ============================================================================
// LAB 03: Rate Limiter Edge Case — Fixed Window Boundary Burst vs Sliding Log vs Token Bucket
// Run: node backend-lab/03-rate-limiter-sim.mjs
// ============================================================================

class FixedWindowLimiter {
  constructor(limit, windowMs) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }
  allow(key, nowMs) {
    const win = Math.floor(nowMs / this.windowMs);
    const bucketKey = `${key}:${win}`;
    const count = (this.buckets.get(bucketKey) || 0) + 1;
    this.buckets.set(bucketKey, count);
    return count <= this.limit;
  }
}

class SlidingWindowLogLimiter {
  constructor(limit, windowMs) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.logs = new Map();
  }
  allow(key, nowMs) {
    const arr = (this.logs.get(key) || []).filter((t) => nowMs - t < this.windowMs);
    if (arr.length >= this.limit) {
      this.logs.set(key, arr);
      return false;
    }
    arr.push(nowMs);
    this.logs.set(key, arr);
    return true;
  }
}

class TokenBucketLimiter {
  constructor(capacity, refillPerSec) {
    this.capacity = capacity;
    this.refillPerMs = refillPerSec / 1000;
    this.state = new Map();
  }
  allow(key, nowMs) {
    const cur = this.state.get(key) || { tokens: this.capacity, last: nowMs };
    const elapsed = Math.max(0, nowMs - cur.last);
    const tokens = Math.min(this.capacity, cur.tokens + elapsed * this.refillPerMs);
    if (tokens < 1) {
      this.state.set(key, { tokens, last: nowMs });
      return false;
    }
    this.state.set(key, { tokens: tokens - 1, last: nowMs });
    return true;
  }
}

function testBoundaryBurst(name, limiter) {
  // Limit = 5 req / 1000ms.
  // Attacker sends 5 requests at t=950ms and 5 MORE at t=1050ms (only 100ms apart!)
  const timestamps = [950, 960, 970, 980, 990, 1010, 1020, 1030, 1040, 1050];
  const allowed = timestamps.filter((t) => limiter.allow('attacker', t)).length;
  return {
    algorithm: name,
    sentIn100ms: timestamps.length,
    limitPerSec: 5,
    allowed,
    boundaryBypassed: allowed > 5 ? 'YES (2x BURST BUG!)' : 'NO (SAFE)',
  };
}

console.log('\n=== LAB 03: Rate Limiter Boundary-Burst Proof (Limit = 5 req / 1s) ===\n');
console.table([
  testBoundaryBurst('Fixed Window', new FixedWindowLimiter(5, 1000)),
  testBoundaryBurst('Sliding Window Log', new SlidingWindowLogLimiter(5, 1000)),
  testBoundaryBurst('Token Bucket (cap=5, 5/s)', new TokenBucketLimiter(5, 5)),
]);
console.log('Key takeaway: Fixed Window allows up to 2x limit across window boundaries.\n');

export type LimiterAlgorithm = 'fixed-window' | 'sliding-log' | 'token-bucket';

export interface RateLimiterResult {
  algorithm: LimiterAlgorithm;
  limit: number;
  windowMs: number;
  totalSent: number;
  allowed: number;
  blocked: number;
  boundaryBurstBug: boolean;
  timeline: Array<{ tMs: number; allowed: boolean; reason: string }>;
}

export function runRateLimiterSimulation(params: {
  algorithm: LimiterAlgorithm;
  limit: number;
  windowMs: number;
  burstPattern: 'boundary' | 'steady' | 'spike';
}): RateLimiterResult {
  const limit = Math.min(Math.max(params.limit, 2), 20);
  const windowMs = 1000;

  let timestamps: number[] = [];
  if (params.burstPattern === 'boundary') {
    // Send `limit` right before t=1000ms and `limit` right after t=1000ms!
    for (let i = 0; i < limit; i++) timestamps.push(900 + Math.floor((i * 80) / limit));
    for (let i = 0; i < limit; i++) timestamps.push(1010 + Math.floor((i * 80) / limit));
  } else if (params.burstPattern === 'steady') {
    for (let i = 0; i < limit * 2; i++) timestamps.push(Math.floor((i * 1800) / (limit * 2)));
  } else {
    for (let i = 0; i < limit * 2 + 2; i++) timestamps.push(200 + i * 15);
  }

  const fixed = new Map<number, number>();
  const sliding: number[] = [];
  let tokens = limit;
  let lastRefill = timestamps[0] ?? 0;
  const refillPerMs = limit / windowMs;

  const timeline = timestamps.map((tMs) => {
    if (params.algorithm === 'fixed-window') {
      const bucket = Math.floor(tMs / windowMs);
      const count = (fixed.get(bucket) || 0) + 1;
      fixed.set(bucket, count);
      const ok = count <= limit;
      return {
        tMs,
        allowed: ok,
        reason: ok ? `Window #${bucket} count=${count}/${limit}` : `Blocked (Window #${bucket} full)`,
      };
    }

    if (params.algorithm === 'sliding-log') {
      while (sliding.length && tMs - sliding[0] >= windowMs) sliding.shift();
      if (sliding.length >= limit) {
        return { tMs, allowed: false, reason: `Blocked (${sliding.length} hits in trailing 1000ms)` };
      }
      sliding.push(tMs);
      return { tMs, allowed: true, reason: `Allowed (${sliding.length}/${limit} in trailing 1000ms)` };
    }

    // Token Bucket
    const elapsed = Math.max(0, tMs - lastRefill);
    tokens = Math.min(limit, tokens + elapsed * refillPerMs);
    lastRefill = tMs;
    if (tokens >= 1) {
      tokens -= 1;
      return { tMs, allowed: true, reason: `Token consumed (${tokens.toFixed(1)} left)` };
    }
    return { tMs, allowed: false, reason: `Bucket empty (${tokens.toFixed(2)} tokens)` };
  });

  const allowed = timeline.filter((x) => x.allowed).length;
  const blocked = timeline.length - allowed;
  const boundaryBurstBug = params.burstPattern === 'boundary' && allowed > limit;

  return {
    algorithm: params.algorithm,
    limit,
    windowMs,
    totalSent: timeline.length,
    allowed,
    blocked,
    boundaryBurstBug,
    timeline,
  };
}

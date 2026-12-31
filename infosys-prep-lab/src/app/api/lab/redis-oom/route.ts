import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runRedisOomSimulation } from '@/lib/simulations/redis-oom';

const Schema = z.object({
  policy: z.enum(['noeviction', 'allkeys-lru', 'allkeys-lfu']),
  memoryFillPercent: z.number().min(20).max(100).default(100),
  concurrentRequests: z.number().int().min(10).max(100).default(50),
  enableSingleflight: z.boolean().default(false),
  enableL1Fallback: z.boolean().default(false),
  enableCircuitBreaker: z.boolean().default(false),
});

export async function POST(req: Request) {
  try {
    const body = Schema.parse(await req.json());
    const result = await runRedisOomSimulation(body);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid simulation input' },
      { status: 400 },
    );
  }
}

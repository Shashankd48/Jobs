import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runRateLimiterSimulation } from '@/lib/simulations/rate-limiter';

const Schema = z.object({
  algorithm: z.enum(['fixed-window', 'sliding-log', 'token-bucket']),
  limit: z.number().int().min(2).max(20).default(5),
  windowMs: z.number().int().default(1000),
  burstPattern: z.enum(['boundary', 'steady', 'spike']).default('boundary'),
});

export async function POST(req: Request) {
  try {
    const body = Schema.parse(await req.json());
    return NextResponse.json(runRateLimiterSimulation(body));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid input' },
      { status: 400 },
    );
  }
}

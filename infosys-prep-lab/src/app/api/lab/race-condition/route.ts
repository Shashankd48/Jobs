import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runRaceConditionSimulation } from '@/lib/simulations/race-condition';

const Schema = z.object({
  strategy: z.enum(['naive', 'pessimistic', 'optimistic', 'atomic-idempotent']),
  initialStock: z.number().int().min(1).max(10).default(1),
  concurrentBuyers: z.number().int().min(2).max(80).default(30),
  duplicateRetries: z.number().int().min(0).max(10).default(4),
});

export async function POST(req: Request) {
  try {
    const body = Schema.parse(await req.json());
    const result = await runRaceConditionSimulation(body);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid simulation input' },
      { status: 400 },
    );
  }
}

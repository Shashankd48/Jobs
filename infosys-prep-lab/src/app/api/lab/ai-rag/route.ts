import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runAiRagSimulation } from '@/lib/simulations/ai-rag';

const Schema = z.object({
  query: z.string().min(2).max(400),
  mode: z.enum(['bm25', 'vector', 'hybrid-rrf']).default('hybrid-rrf'),
  userRole: z.enum(['public', 'admin']).default('public'),
  enableCache: z.boolean().default(true),
});

export async function POST(req: Request) {
  try {
    const body = Schema.parse(await req.json());
    return NextResponse.json(runAiRagSimulation(body));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid input' },
      { status: 400 },
    );
  }
}

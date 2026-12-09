import { NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';

export async function GET() {
  const db = getDb();
  const row = db.prepare('SELECT 1 AS ok').get() as { ok: number };
  return NextResponse.json({
    status: row?.ok === 1 ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
  });
}

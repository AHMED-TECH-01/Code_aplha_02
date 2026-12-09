import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { handleApiError, hashToken, SESSION_COOKIE_NAME } from '@/lib/server/security';

export async function POST(req: NextRequest) {
  try {
    const rawToken =
      req.cookies.get(SESSION_COOKIE_NAME)?.value ||
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');

    if (rawToken) {
      const db = getDb();
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
    }

    const res = NextResponse.json({ success: true });
    res.cookies.set(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

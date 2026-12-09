import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import {
  enforceRateLimit,
  generateSecureToken,
  handleApiError,
  hashToken,
} from '@/lib/server/security';
import { forgotPasswordSchema } from '@/lib/validation/schemas';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    enforceRateLimit(`forgot:${ip}`, 10, 60_000);

    const body = await req.json();
    const { email } = forgotPasswordSchema.parse(body);

    const db = getDb();
    const user = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email.toLowerCase()) as { id: string } | undefined;

    let devResetToken: string | undefined;
    if (user) {
      const rawToken = generateSecureToken(24);
      const tokenHash = hashToken(rawToken);
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();

      db.prepare(
        `INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now);

      if (process.env.NODE_ENV !== 'production') {
        devResetToken = rawToken;
      }
    }

    return NextResponse.json({
      message: 'If an account exists for that email, a password reset link has been issued.',
      ...(devResetToken ? { devResetLink: `/reset-password?token=${devResetToken}` } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

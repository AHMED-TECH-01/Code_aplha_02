import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import {
  ApiError,
  enforceRateLimit,
  generateSecureToken,
  handleApiError,
  hashToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  verifyPassword,
} from '@/lib/server/security';
import { loginSchema } from '@/lib/validation/schemas';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    enforceRateLimit(`login:${ip}`, 30, 60_000);

    const body = await req.json();
    const input = loginSchema.parse(body);
    const email = input.email.toLowerCase();

    const db = getDb();
    const user = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as Record<string, unknown> | undefined;

    if (!user || !verifyPassword(input.password, String(user.password_hash))) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const rawSessionToken = generateSecureToken(32);
    const tokenHash = hashToken(rawSessionToken);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    db.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), String(user.id), tokenHash, expiresAt, now);

    const profile = {
      id: String(user.id),
      email: String(user.email),
      fullName: String(user.full_name),
      avatarUrl: user.avatar_url ? String(user.avatar_url) : null,
      jobTitle: user.job_title ? String(user.job_title) : null,
      timezone: String(user.timezone),
      emailVerified: Boolean(user.email_verified),
      onboardingCompleted: Boolean(user.onboarding_completed),
      createdAt: String(user.created_at),
      updatedAt: String(user.updated_at),
    };

    const res = NextResponse.json({ user: profile, token: rawSessionToken });
    res.cookies.set(SESSION_COOKIE_NAME, rawSessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
      secure: process.env.NODE_ENV === 'production',
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

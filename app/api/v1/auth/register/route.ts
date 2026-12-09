import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import {
  ApiError,
  enforceRateLimit,
  generateSecureToken,
  handleApiError,
  hashPassword,
  hashToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
} from '@/lib/server/security';
import { registerSchema } from '@/lib/validation/schemas';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    enforceRateLimit(`register:${ip}`, 20, 60_000);

    const body = await req.json();
    const input = registerSchema.parse(body);
    const email = input.email.toLowerCase();

    const result = withTransaction((db) => {
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }

      const userId = crypto.randomUUID();
      const now = new Date().toISOString();
      const passwordHash = hashPassword(input.password);

      db.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, job_title, timezone, email_verified, onboarding_completed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
      ).run(
        userId,
        email,
        passwordHash,
        input.fullName,
        input.jobTitle || null,
        input.timezone || 'UTC',
        now,
        now
      );

      const rawSessionToken = generateSecureToken(32);
      const tokenHash = hashToken(rawSessionToken);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

      db.prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), userId, tokenHash, expiresAt, now);

      return {
        rawSessionToken,
        user: {
          id: userId,
          email,
          fullName: input.fullName,
          avatarUrl: null,
          jobTitle: input.jobTitle || null,
          timezone: input.timezone || 'UTC',
          emailVerified: true,
          onboardingCompleted: false,
          createdAt: now,
          updatedAt: now,
        },
      };
    });

    const res = NextResponse.json(
      { user: result.user, token: result.rawSessionToken },
      { status: 201 }
    );
    res.cookies.set(SESSION_COOKIE_NAME, result.rawSessionToken, {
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

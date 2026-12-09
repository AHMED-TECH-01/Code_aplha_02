import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireSessionUser } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';
import { updateProfileSchema } from '@/lib/validation/schemas';

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const body = await req.json();
    const input = updateProfileSchema.parse(body);

    const db = getDb();
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE users
       SET full_name = COALESCE(?, full_name),
           job_title = CASE WHEN ? THEN ? ELSE job_title END,
           timezone = COALESCE(?, timezone),
           avatar_url = CASE WHEN ? THEN ? ELSE avatar_url END,
           onboarding_completed = COALESCE(?, onboarding_completed),
           updated_at = ?
       WHERE id = ?`
    ).run(
      input.fullName ?? null,
      input.jobTitle !== undefined ? 1 : 0,
      input.jobTitle ?? null,
      input.timezone ?? null,
      input.avatarUrl !== undefined ? 1 : 0,
      input.avatarUrl ?? null,
      input.onboardingCompleted !== undefined ? (input.onboardingCompleted ? 1 : 0) : null,
      now,
      user.id
    );

    const updated = await requireSessionUser(req);
    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

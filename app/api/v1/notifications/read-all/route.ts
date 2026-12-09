import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireSessionUser } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const db = getDb();
    db.prepare(
      `UPDATE notifications SET is_read = 1, read_at = ? WHERE recipient_id = ? AND is_read = 0`
    ).run(new Date().toISOString(), user.id);

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

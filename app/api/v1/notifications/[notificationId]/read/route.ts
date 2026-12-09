import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ notificationId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { notificationId } = await context.params;

    const db = getDb();
    const res = db
      .prepare(
        `UPDATE notifications SET is_read = 1, read_at = ? WHERE id = ? AND recipient_id = ?`
      )
      .run(new Date().toISOString(), notificationId, user.id);

    if (Number(res.changes) === 0) {
      throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

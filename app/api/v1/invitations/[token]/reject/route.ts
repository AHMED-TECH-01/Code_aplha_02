import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError, hashToken } from '@/lib/server/security';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { token } = await context.params;
    const tokenHash = hashToken(token);

    const db = getDb();
    const inv = db
      .prepare('SELECT * FROM workspace_invitations WHERE token_hash = ? OR id = ?')
      .get(tokenHash, token) as Record<string, unknown> | undefined;

    if (!inv) {
      throw new ApiError(404, 'INVITATION_NOT_FOUND', 'Invitation not found.');
    }
    if (String(inv.email).toLowerCase() !== user.email.toLowerCase()) {
      throw new ApiError(403, 'INVITATION_EMAIL_MISMATCH', 'This invitation belongs to another user.');
    }
    if (String(inv.status) !== 'PENDING') {
      throw new ApiError(400, 'INVITATION_NOT_PENDING', `Invitation is already ${inv.status}.`);
    }

    db.prepare(
      `UPDATE workspace_invitations SET status = 'REJECTED', responded_at = ? WHERE id = ?`
    ).run(new Date().toISOString(), String(inv.id));

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

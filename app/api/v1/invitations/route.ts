import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireSessionUser } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const db = getDb();
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE workspace_invitations SET status = 'EXPIRED'
       WHERE LOWER(email) = ? AND status = 'PENDING' AND expires_at <= ?`
    ).run(user.email.toLowerCase(), nowIso);

    const rows = db
      .prepare(
        `SELECT i.id, i.workspace_id, w.name AS workspace_name, i.email, i.role, i.invited_by,
                u.full_name AS inviter_name, i.status, i.expires_at, i.created_at, i.responded_at
         FROM workspace_invitations i
         JOIN workspaces w ON w.id = i.workspace_id
         JOIN users u ON u.id = i.invited_by
         WHERE LOWER(i.email) = ? AND i.status = 'PENDING'
         ORDER BY i.created_at DESC`
      )
      .all(user.email.toLowerCase()) as Record<string, unknown>[];

    return NextResponse.json({
      invitations: rows.map((r) => ({
        id: String(r.id),
        workspaceId: String(r.workspace_id),
        workspaceName: String(r.workspace_name),
        email: String(r.email),
        role: String(r.role),
        invitedBy: String(r.invited_by),
        inviterName: String(r.inviter_name),
        status: String(r.status),
        expiresAt: String(r.expires_at),
        createdAt: String(r.created_at),
        respondedAt: r.responded_at ? String(r.responded_at) : null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

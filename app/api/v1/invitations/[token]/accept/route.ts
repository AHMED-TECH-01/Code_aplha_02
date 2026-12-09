import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { recordActivity, requireSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError, hashToken } from '@/lib/server/security';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    if (!user.emailVerified) {
      throw new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Verified email required to accept invitations.');
    }

    const { token } = await context.params;
    const tokenHash = hashToken(token);

    const accepted = withTransaction((db) => {
      // Allow accepting by high-entropy raw token OR by invitation UUID if email matches authenticated user
      const inv = db
        .prepare(
          `SELECT * FROM workspace_invitations WHERE token_hash = ? OR id = ?`
        )
        .get(tokenHash, token) as Record<string, unknown> | undefined;

      if (!inv) {
        throw new ApiError(404, 'INVITATION_NOT_FOUND', 'Invitation not found.');
      }
      if (String(inv.email).toLowerCase() !== user.email.toLowerCase()) {
        throw new ApiError(
          403,
          'INVITATION_EMAIL_MISMATCH',
          'This invitation was issued for a different email address.'
        );
      }
      if (String(inv.status) !== 'PENDING') {
        throw new ApiError(400, 'INVITATION_NOT_PENDING', `Invitation is already ${inv.status}.`);
      }
      if (new Date(String(inv.expires_at)).getTime() <= Date.now()) {
        db.prepare(`UPDATE workspace_invitations SET status = 'EXPIRED' WHERE id = ?`).run(
          String(inv.id)
        );
        throw new ApiError(400, 'INVITATION_EXPIRED', 'This invitation has expired.');
      }

      const now = new Date().toISOString();
      const workspaceId = String(inv.workspace_id);

      const alreadyMember = db
        .prepare('SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ?')
        .get(workspaceId, user.id);

      if (!alreadyMember) {
        db.prepare(
          `INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), workspaceId, user.id, String(inv.role), now);
      }

      db.prepare(
        `UPDATE workspace_invitations SET status = 'ACCEPTED', responded_at = ? WHERE id = ?`
      ).run(now, String(inv.id));

      recordActivity({
        workspaceId,
        actorId: user.id,
        action: 'MEMBER_JOINED',
        entityType: 'MEMBER',
        entityId: user.id,
        metadata: { role: String(inv.role) },
      });

      return { workspaceId, role: String(inv.role) };
    });

    publishRealtimeEvent({
      type: 'MEMBER_JOINED',
      workspaceId: accepted.workspaceId,
      actorId: user.id,
      payload: { userId: user.id, fullName: user.fullName, role: accepted.role },
    });

    return NextResponse.json({ success: true, ...accepted });
  } catch (err) {
    return handleApiError(err);
  }
}

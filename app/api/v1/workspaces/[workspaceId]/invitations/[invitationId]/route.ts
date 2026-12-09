import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { recordActivity, requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string; invitationId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { workspaceId, invitationId } = await context.params;
    requireWorkspaceRole(workspaceId, actor.id, 'ADMIN');

    const db = getDb();
    const inv = db
      .prepare('SELECT id, status, email FROM workspace_invitations WHERE id = ? AND workspace_id = ?')
      .get(invitationId, workspaceId) as { id: string; status: string; email: string } | undefined;

    if (!inv) {
      throw new ApiError(404, 'INVITATION_NOT_FOUND', 'Invitation not found.');
    }
    if (inv.status !== 'PENDING') {
      throw new ApiError(400, 'INVITATION_NOT_PENDING', 'Only pending invitations can be revoked.');
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE workspace_invitations SET status = 'REVOKED', responded_at = ? WHERE id = ?`
    ).run(now, invitationId);

    recordActivity({
      workspaceId,
      actorId: actor.id,
      action: 'INVITATION_REVOKED',
      entityType: 'INVITATION',
      entityId: invitationId,
      metadata: { email: inv.email },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

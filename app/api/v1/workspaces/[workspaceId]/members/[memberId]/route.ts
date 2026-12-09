import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/server/db';
import { listWorkspaceMembers } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { recordActivity, requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateMemberRoleSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string; memberId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { workspaceId, memberId } = await context.params;
    const actorRole = requireWorkspaceRole(workspaceId, actor.id, 'ADMIN');

    const body = await req.json();
    const input = updateMemberRoleSchema.parse(body);

    const db = getDb();
    const target = db
      .prepare('SELECT id, user_id, role FROM workspace_members WHERE id = ? AND workspace_id = ?')
      .get(memberId, workspaceId) as { id: string; user_id: string; role: string } | undefined;

    if (!target) {
      throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Workspace member not found.');
    }
    if (target.role === 'OWNER') {
      throw new ApiError(403, 'OWNER_PROTECTED', 'The workspace owner role cannot be modified.');
    }
    if (actorRole === 'ADMIN' && target.role === 'ADMIN' && target.user_id !== actor.id) {
      throw new ApiError(403, 'ADMIN_PROTECTED', 'Only the workspace owner can demote an admin.');
    }

    db.prepare('UPDATE workspace_members SET role = ? WHERE id = ?').run(input.role, memberId);

    recordActivity({
      workspaceId,
      actorId: actor.id,
      action: 'MEMBER_ROLE_UPDATED',
      entityType: 'MEMBER',
      entityId: target.user_id,
      metadata: { role: input.role },
    });

    const members = listWorkspaceMembers(workspaceId);
    return NextResponse.json({ members });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string; memberId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { workspaceId, memberId } = await context.params;
    const actorRole = requireWorkspaceRole(workspaceId, actor.id, 'ADMIN');

    const db = getDb();
    const target = db
      .prepare('SELECT id, user_id, role FROM workspace_members WHERE id = ? AND workspace_id = ?')
      .get(memberId, workspaceId) as { id: string; user_id: string; role: string } | undefined;

    if (!target) {
      throw new ApiError(404, 'MEMBER_NOT_FOUND', 'Workspace member not found.');
    }
    if (target.role === 'OWNER') {
      throw new ApiError(403, 'OWNER_PROTECTED', 'The workspace owner cannot be removed.');
    }
    if (actorRole === 'ADMIN' && target.role === 'ADMIN') {
      throw new ApiError(403, 'ADMIN_PROTECTED', 'Only the workspace owner can remove an admin.');
    }

    withTransaction((tx) => {
      tx.prepare('DELETE FROM workspace_members WHERE id = ?').run(memberId);
      tx.prepare(
        `DELETE FROM task_assignees
         WHERE user_id = ? AND task_id IN (SELECT id FROM tasks WHERE workspace_id = ?)`
      ).run(target.user_id, workspaceId);

      recordActivity({
        workspaceId,
        actorId: actor.id,
        action: 'MEMBER_REMOVED',
        entityType: 'MEMBER',
        entityId: target.user_id,
      });
    });

    publishRealtimeEvent({
      type: 'MEMBER_REMOVED',
      workspaceId,
      actorId: actor.id,
      payload: { userId: target.user_id },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

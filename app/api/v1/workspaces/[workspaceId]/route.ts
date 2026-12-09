import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/server/db';
import { listWorkspacesForUser } from '@/lib/server/queries';
import { recordActivity, requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateWorkspaceSchema } from '@/lib/validation/schemas';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, user.id, 'VIEWER');

    const workspaces = listWorkspacesForUser(user.id);
    const workspace = workspaces.find((w) => w.id === workspaceId);
    if (!workspace) {
      throw new ApiError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found.');
    }
    return NextResponse.json({ workspace });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, user.id, 'ADMIN');

    const body = await req.json();
    const input = updateWorkspaceSchema.parse(body);

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE workspaces
       SET name = COALESCE(?, name),
           description = CASE WHEN ? THEN ? ELSE description END,
           updated_at = ?
       WHERE id = ?`
    ).run(
      input.name ?? null,
      input.description !== undefined ? 1 : 0,
      input.description ?? null,
      now,
      workspaceId
    );

    recordActivity({
      workspaceId,
      actorId: user.id,
      action: 'WORKSPACE_UPDATED',
      entityType: 'WORKSPACE',
      entityId: workspaceId,
      metadata: input,
    });

    const workspaces = listWorkspacesForUser(user.id);
    const updated = workspaces.find((w) => w.id === workspaceId);
    return NextResponse.json({ workspace: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, user.id, 'OWNER');

    const confirmation = req.headers.get('x-confirm-delete');
    const db = getDb();
    const ws = db.prepare('SELECT name, owner_id FROM workspaces WHERE id = ?').get(workspaceId) as
      | { name: string; owner_id: string }
      | undefined;

    if (!ws) {
      throw new ApiError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found.');
    }
    if (ws.owner_id !== user.id) {
      throw new ApiError(403, 'OWNER_REQUIRED', 'Only the workspace owner can delete this workspace.');
    }
    if (confirmation && confirmation !== ws.name) {
      throw new ApiError(400, 'CONFIRMATION_MISMATCH', 'Workspace deletion confirmation did not match.');
    }

    withTransaction((tx) => {
      tx.prepare('DELETE FROM workspaces WHERE id = ?').run(workspaceId);
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

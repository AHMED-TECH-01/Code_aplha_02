import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/server/db';
import { getBoardsWithColumns, listProjectsInWorkspace } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { recordActivity, requireProjectAccess, requireSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateProjectSchema } from '@/lib/validation/schemas';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { projectId } = await context.params;
    const { project, workspaceRole } = requireProjectAccess(projectId, user.id, 'VIEWER');

    const projects = listProjectsInWorkspace(project.workspace_id, user.id, workspaceRole, true);
    const summary = projects.find((p) => p.id === projectId);
    const boards = getBoardsWithColumns(projectId);

    const db = getDb();
    const members = db
      .prepare(
        `SELECT pm.role, pm.added_at, u.id, u.full_name, u.email, u.avatar_url, u.job_title
         FROM project_members pm
         JOIN users u ON u.id = pm.user_id
         WHERE pm.project_id = ?`
      )
      .all(projectId) as Record<string, unknown>[];

    return NextResponse.json({
      project: summary,
      boards,
      members: members.map((m) => ({
        userId: String(m.id),
        fullName: String(m.full_name),
        email: String(m.email),
        avatarUrl: m.avatar_url ? String(m.avatar_url) : null,
        jobTitle: m.job_title ? String(m.job_title) : null,
        role: String(m.role),
        addedAt: String(m.added_at),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { projectId } = await context.params;
    const { project, workspaceRole } = requireProjectAccess(projectId, actor.id, 'MEMBER');

    const body = await req.json();
    const input = updateProjectSchema.parse(body);

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE projects
       SET name = COALESCE(?, name),
           description = CASE WHEN ? THEN ? ELSE description END,
           status = COALESCE(?, status),
           visibility = COALESCE(?, visibility),
           start_date = CASE WHEN ? THEN ? ELSE start_date END,
           due_date = CASE WHEN ? THEN ? ELSE due_date END,
           updated_at = ?
       WHERE id = ?`
    ).run(
      input.name ?? null,
      input.description !== undefined ? 1 : 0,
      input.description ?? null,
      input.status ?? null,
      input.visibility ?? null,
      input.startDate !== undefined ? 1 : 0,
      input.startDate ?? null,
      input.dueDate !== undefined ? 1 : 0,
      input.dueDate ?? null,
      now,
      projectId
    );

    recordActivity({
      workspaceId: project.workspace_id,
      projectId,
      actorId: actor.id,
      action: input.status === 'ARCHIVED' ? 'PROJECT_ARCHIVED' : 'PROJECT_UPDATED',
      entityType: 'PROJECT',
      entityId: projectId,
      metadata: input,
    });

    publishRealtimeEvent({
      type: 'PROJECT_UPDATED',
      workspaceId: project.workspace_id,
      projectId,
      actorId: actor.id,
      payload: { action: 'updated' },
    });

    const projects = listProjectsInWorkspace(project.workspace_id, actor.id, workspaceRole, true);
    const updated = projects.find((p) => p.id === projectId);
    return NextResponse.json({ project: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { projectId } = await context.params;
    const { project } = requireProjectAccess(projectId, actor.id, 'ADMIN');

    if (!project) {
      throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
    }

    withTransaction((db) => {
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
    });

    publishRealtimeEvent({
      type: 'PROJECT_UPDATED',
      workspaceId: project.workspace_id,
      projectId,
      actorId: actor.id,
      payload: { action: 'deleted' },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

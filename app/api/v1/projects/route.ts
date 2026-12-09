import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { listProjectsInWorkspace } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { recordActivity, requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { createProjectSchema } from '@/lib/validation/schemas';

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const workspaceId = req.nextUrl.searchParams.get('workspaceId');
    if (!workspaceId) {
      throw new ApiError(400, 'MISSING_WORKSPACE_ID', 'workspaceId query parameter is required.');
    }
    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
    const wsRole = requireWorkspaceRole(workspaceId, user.id, 'VIEWER');

    const projects = listProjectsInWorkspace(workspaceId, user.id, wsRole, includeArchived);
    return NextResponse.json({ projects });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSessionUser(req);
    const body = await req.json();
    const input = createProjectSchema.parse(body);

    const wsRole = requireWorkspaceRole(input.workspaceId, actor.id, 'MEMBER');
    if (wsRole === 'VIEWER') {
      throw new ApiError(403, 'INSUFFICIENT_PERMISSIONS', 'Viewers cannot create projects.');
    }

    const projectId = withTransaction((db) => {
      const dupKey = db
        .prepare('SELECT id FROM projects WHERE workspace_id = ? AND project_key = ?')
        .get(input.workspaceId, input.projectKey);
      if (dupKey) {
        throw new ApiError(
          409,
          'PROJECT_KEY_EXISTS',
          `Project key "${input.projectKey}" is already used in this workspace.`
        );
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO projects (id, workspace_id, name, project_key, description, status, visibility, start_date, due_date, next_task_number, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      ).run(
        id,
        input.workspaceId,
        input.name,
        input.projectKey,
        input.description || null,
        input.status,
        input.visibility,
        input.startDate || null,
        input.dueDate || null,
        actor.id,
        now,
        now
      );

      db.prepare(
        `INSERT INTO project_members (id, project_id, user_id, role, added_at)
         VALUES (?, ?, ?, 'LEAD', ?)`
      ).run(crypto.randomUUID(), id, actor.id, now);

      if (input.memberIds && input.memberIds.length > 0) {
        for (const uid of input.memberIds) {
          if (uid === actor.id) continue;
          const isWsMember = db
            .prepare('SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ?')
            .get(input.workspaceId, uid);
          if (isWsMember) {
            db.prepare(
              `INSERT OR IGNORE INTO project_members (id, project_id, user_id, role, added_at)
               VALUES (?, ?, ?, 'MEMBER', ?)`
            ).run(crypto.randomUUID(), id, uid, now);
          }
        }
      }

      // Create default Kanban board with 5 canonical columns
      const boardId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO boards (id, project_id, workspace_id, name, description, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(boardId, id, input.workspaceId, `${input.name} Board`, 'Primary Kanban board', now, now);

      const columns = [
        { name: 'Backlog', statusKey: 'BACKLOG', pos: 1024 },
        { name: 'To Do', statusKey: 'TODO', pos: 2048 },
        { name: 'In Progress', statusKey: 'IN_PROGRESS', pos: 3072 },
        { name: 'In Review', statusKey: 'IN_REVIEW', pos: 4096 },
        { name: 'Done', statusKey: 'DONE', pos: 5120 },
      ];
      for (const col of columns) {
        db.prepare(
          `INSERT INTO board_columns (id, board_id, workspace_id, name, status_key, position, is_archived, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
        ).run(
          crypto.randomUUID(),
          boardId,
          input.workspaceId,
          col.name,
          col.statusKey,
          col.pos,
          now,
          now
        );
      }

      recordActivity({
        workspaceId: input.workspaceId,
        projectId: id,
        actorId: actor.id,
        action: 'PROJECT_CREATED',
        entityType: 'PROJECT',
        entityId: id,
        metadata: { name: input.name, key: input.projectKey },
      });

      return id;
    });

    publishRealtimeEvent({
      type: 'PROJECT_UPDATED',
      workspaceId: input.workspaceId,
      projectId,
      actorId: actor.id,
      payload: { action: 'created' },
    });

    const projects = listProjectsInWorkspace(input.workspaceId, actor.id, wsRole, true);
    const created = projects.find((p) => p.id === projectId);
    return NextResponse.json({ project: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

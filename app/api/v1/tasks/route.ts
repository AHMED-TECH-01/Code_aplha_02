import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { getTaskDetails, listTasksQuery } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import {
  createNotification,
  recordActivity,
  requireProjectAccess,
  requireSessionUser,
  requireWorkspaceRole,
} from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { createTaskSchema } from '@/lib/validation/schemas';

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const sp = req.nextUrl.searchParams;
    const workspaceId = sp.get('workspaceId');
    if (!workspaceId) {
      throw new ApiError(400, 'MISSING_WORKSPACE_ID', 'workspaceId query parameter is required.');
    }

    requireWorkspaceRole(workspaceId, user.id, 'VIEWER');

    const projectId = sp.get('projectId') || undefined;
    if (projectId) {
      requireProjectAccess(projectId, user.id, 'VIEWER');
    }

    const tasks = listTasksQuery({
      workspaceId,
      projectId,
      boardId: sp.get('boardId') || undefined,
      assigneeId: sp.get('assigneeId') || undefined,
      priority: sp.get('priority') || undefined,
      status: sp.get('status') || undefined,
      search: sp.get('search') || undefined,
      includeArchived: sp.get('includeArchived') === 'true',
    });

    return NextResponse.json({ tasks });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSessionUser(req);
    const body = await req.json();
    const input = createTaskSchema.parse(body);

    const { project } = requireProjectAccess(input.projectId, actor.id, 'MEMBER');
    if (project.workspace_id !== input.workspaceId) {
      throw new ApiError(400, 'WORKSPACE_MISMATCH', 'Project does not belong to the specified workspace.');
    }

    const created = withTransaction((db) => {
      const col = db
        .prepare(
          `SELECT id, board_id, workspace_id, status_key FROM board_columns
           WHERE id = ? AND board_id = ? AND is_archived = 0`
        )
        .get(input.columnId, input.boardId) as
        | { id: string; board_id: string; workspace_id: string; status_key: string }
        | undefined;

      if (!col || col.workspace_id !== input.workspaceId) {
        throw new ApiError(404, 'COLUMN_NOT_FOUND', 'Target column not found on this board.');
      }

      const projRow = db
        .prepare('SELECT next_task_number, project_key FROM projects WHERE id = ?')
        .get(input.projectId) as { next_task_number: number; project_key: string };

      const taskNumber = Number(projRow.next_task_number);
      const taskKey = `${projRow.project_key}-${taskNumber}`;

      db.prepare('UPDATE projects SET next_task_number = ? WHERE id = ?').run(
        taskNumber + 1,
        input.projectId
      );

      const maxPosRow = db
        .prepare(
          'SELECT COALESCE(MAX(position), 0) AS max_pos FROM tasks WHERE column_id = ? AND is_archived = 0'
        )
        .get(input.columnId) as { max_pos: number };
      const position = Number(maxPosRow?.max_pos || 0) + 1024;

      const status =
        col.status_key === 'CUSTOM' ? 'TODO' : col.status_key;

      const taskId = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO tasks (id, workspace_id, project_id, board_id, column_id, task_number, task_key, title, description, priority, status, position, reporter_id, start_date, due_date, is_archived, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`
      ).run(
        taskId,
        input.workspaceId,
        input.projectId,
        input.boardId,
        input.columnId,
        taskNumber,
        taskKey,
        input.title,
        input.description || null,
        input.priority,
        status,
        position,
        actor.id,
        input.startDate || null,
        input.dueDate || null,
        now,
        now
      );

      const validAssignees: string[] = [];
      for (const uid of input.assigneeIds || []) {
        const member = db
          .prepare('SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ?')
          .get(input.workspaceId, uid);
        if (!member) {
          throw new ApiError(
            400,
            'INVALID_ASSIGNEE',
            'All assignees must be active members of this workspace.'
          );
        }
        db.prepare(
          `INSERT OR IGNORE INTO task_assignees (id, task_id, user_id, assigned_at) VALUES (?, ?, ?, ?)`
        ).run(crypto.randomUUID(), taskId, uid, now);
        validAssignees.push(uid);
      }

      for (const lid of input.labelIds || []) {
        const lbl = db
          .prepare('SELECT id FROM labels WHERE id = ? AND workspace_id = ?')
          .get(lid, input.workspaceId);
        if (lbl) {
          db.prepare('INSERT OR IGNORE INTO task_labels (task_id, label_id) VALUES (?, ?)').run(
            taskId,
            lid
          );
        }
      }

      recordActivity({
        workspaceId: input.workspaceId,
        projectId: input.projectId,
        taskId,
        actorId: actor.id,
        action: 'TASK_CREATED',
        entityType: 'TASK',
        entityId: taskId,
        metadata: { taskKey, title: input.title, priority: input.priority },
      });

      return { taskId, taskKey, validAssignees };
    });

    for (const uid of created.validAssignees) {
      if (uid === actor.id) continue;
      const notifId = createNotification({
        workspaceId: input.workspaceId,
        recipientId: uid,
        actorId: actor.id,
        type: 'TASK_ASSIGNED',
        title: `Assigned to ${created.taskKey}`,
        message: `${actor.fullName} assigned you "${input.title}".`,
        deepLink: `/projects/${input.projectId}?task=${created.taskId}`,
        dedupeKey: `assign:${created.taskId}:${uid}`,
      });
      if (notifId) {
        publishRealtimeEvent({
          type: 'NOTIFICATION_CREATED',
          workspaceId: input.workspaceId,
          projectId: input.projectId,
          taskId: created.taskId,
          actorId: actor.id,
          payload: { recipientId: uid, notificationId: notifId },
        });
      }
    }

    const details = getTaskDetails(created.taskId, actor.id);

    publishRealtimeEvent({
      type: 'TASK_CREATED',
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      taskId: created.taskId,
      actorId: actor.id,
      payload: { task: details?.task },
    });

    return NextResponse.json({ task: details?.task }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

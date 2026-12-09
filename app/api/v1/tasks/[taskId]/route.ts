import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/server/db';
import { getTaskDetails } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { recordActivity, requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateTaskSchema } from '@/lib/validation/schemas';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { taskId } = await context.params;
    requireTaskAccess(taskId, user.id, 'VIEWER');

    const details = getTaskDetails(taskId, user.id);
    if (!details) {
      throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');
    }
    return NextResponse.json(details);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { taskId } = await context.params;
    const { task } = requireTaskAccess(taskId, actor.id, 'MEMBER');

    const body = await req.json();
    const input = updateTaskSchema.parse(body);

    withTransaction((db) => {
      if (input.version !== undefined && input.version !== task.version) {
        throw new ApiError(
          409,
          'VERSION_CONFLICT',
          'This task was updated by another team member. Refreshing latest state.'
        );
      }

      let nextStatus = input.status ?? task.status;
      if (input.columnId && input.columnId !== task.column_id) {
        const col = db
          .prepare('SELECT id, status_key, board_id FROM board_columns WHERE id = ? AND board_id = ?')
          .get(input.columnId, task.board_id) as
          | { id: string; status_key: string; board_id: string }
          | undefined;
        if (!col) {
          throw new ApiError(404, 'COLUMN_NOT_FOUND', 'Target column not found on this board.');
        }
        if (col.status_key !== 'CUSTOM') {
          nextStatus = col.status_key;
        }
      }

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE tasks
         SET title = COALESCE(?, title),
             description = CASE WHEN ? THEN ? ELSE description END,
             priority = COALESCE(?, priority),
             status = ?,
             column_id = COALESCE(?, column_id),
             start_date = CASE WHEN ? THEN ? ELSE start_date END,
             due_date = CASE WHEN ? THEN ? ELSE due_date END,
             is_archived = COALESCE(?, is_archived),
             version = version + 1,
             updated_at = ?
         WHERE id = ?`
      ).run(
        input.title ?? null,
        input.description !== undefined ? 1 : 0,
        input.description ?? null,
        input.priority ?? null,
        nextStatus,
        input.columnId ?? null,
        input.startDate !== undefined ? 1 : 0,
        input.startDate ?? null,
        input.dueDate !== undefined ? 1 : 0,
        input.dueDate ?? null,
        input.isArchived !== undefined ? (input.isArchived ? 1 : 0) : null,
        now,
        taskId
      );

      if (input.labelIds !== undefined) {
        db.prepare('DELETE FROM task_labels WHERE task_id = ?').run(taskId);
        for (const lid of input.labelIds) {
          const validLbl = db
            .prepare('SELECT id FROM labels WHERE id = ? AND workspace_id = ?')
            .get(lid, task.workspace_id);
          if (validLbl) {
            db.prepare('INSERT OR IGNORE INTO task_labels (task_id, label_id) VALUES (?, ?)').run(
              taskId,
              lid
            );
          }
        }
      }

      if (input.priority && input.priority !== task.priority) {
        recordActivity({
          workspaceId: task.workspace_id,
          projectId: task.project_id,
          taskId,
          actorId: actor.id,
          action: 'PRIORITY_CHANGED',
          entityType: 'TASK',
          entityId: taskId,
          metadata: { taskKey: task.task_key, from: task.priority, to: input.priority },
        });
      } else {
        recordActivity({
          workspaceId: task.workspace_id,
          projectId: task.project_id,
          taskId,
          actorId: actor.id,
          action: 'TASK_UPDATED',
          entityType: 'TASK',
          entityId: taskId,
          metadata: { taskKey: task.task_key },
        });
      }
    });

    const details = getTaskDetails(taskId, actor.id);
    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      payload: { task: details?.task },
    });

    return NextResponse.json(details);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { taskId } = await context.params;
    const { task } = requireTaskAccess(taskId, actor.id, 'MEMBER');

    const db = getDb();
    db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);

    recordActivity({
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId: null,
      actorId: actor.id,
      action: 'TASK_DELETED',
      entityType: 'TASK',
      entityId: taskId,
      metadata: { taskKey: task.task_key, title: task.title },
    });

    publishRealtimeEvent({
      type: 'TASK_DELETED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      payload: { taskId, taskKey: task.task_key },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

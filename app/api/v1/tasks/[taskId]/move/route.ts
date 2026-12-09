import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { getTaskDetails } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { recordActivity, requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { moveTaskSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { taskId } = await context.params;
    const { task } = requireTaskAccess(taskId, actor.id, 'MEMBER');

    const body = await req.json();
    const input = moveTaskSchema.parse(body);

    const moveResult = withTransaction((db) => {
      const freshTask = db
        .prepare('SELECT id, column_id, status, version, board_id FROM tasks WHERE id = ?')
        .get(taskId) as
        | { id: string; column_id: string; status: string; version: number; board_id: string }
        | undefined;

      if (!freshTask) {
        throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');
      }

      if (input.expectedVersion !== undefined && input.expectedVersion !== freshTask.version) {
        throw new ApiError(
          409,
          'CONCURRENT_MOVE_CONFLICT',
          'Another user moved this task concurrently. Syncing latest board order.'
        );
      }

      const targetCol = db
        .prepare(
          'SELECT id, name, status_key, board_id, workspace_id FROM board_columns WHERE id = ? AND board_id = ? AND is_archived = 0'
        )
        .get(input.targetColumnId, freshTask.board_id) as
        | { id: string; name: string; status_key: string; board_id: string; workspace_id: string }
        | undefined;

      if (!targetCol) {
        throw new ApiError(404, 'COLUMN_NOT_FOUND', 'Target column does not exist on this board.');
      }

      const sourceCol = db
        .prepare('SELECT name FROM board_columns WHERE id = ?')
        .get(freshTask.column_id) as { name: string } | undefined;

      let nextPos: number;
      const prev = input.prevPosition ?? null;
      const next = input.nextPosition ?? null;

      if (prev !== null && next !== null) {
        nextPos = (prev + next) / 2;
      } else if (prev !== null) {
        nextPos = prev + 1024;
      } else if (next !== null) {
        nextPos = next / 2;
      } else {
        const maxRow = db
          .prepare(
            'SELECT COALESCE(MAX(position), 0) AS max_pos FROM tasks WHERE column_id = ? AND is_archived = 0'
          )
          .get(targetCol.id) as { max_pos: number };
        nextPos = Number(maxRow?.max_pos || 0) + 1024;
      }

      const nextStatus =
        targetCol.status_key === 'CUSTOM' ? freshTask.status : targetCol.status_key;

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE tasks
         SET column_id = ?, status = ?, position = ?, version = version + 1, updated_at = ?
         WHERE id = ?`
      ).run(targetCol.id, nextStatus, nextPos, now, taskId);

      // Rebalance column cleanly inside the same transaction if fractional precision collapses
      if (
        (prev !== null && Math.abs(nextPos - prev) < 0.0001) ||
        (next !== null && Math.abs(next - nextPos) < 0.0001)
      ) {
        const colTasks = db
          .prepare(
            'SELECT id FROM tasks WHERE column_id = ? AND is_archived = 0 ORDER BY position ASC, updated_at ASC'
          )
          .all(targetCol.id) as { id: string }[];
        const stmt = db.prepare('UPDATE tasks SET position = ? WHERE id = ?');
        colTasks.forEach((row, idx) => {
          stmt.run((idx + 1) * 1024, row.id);
        });
      }

      if (freshTask.column_id !== targetCol.id) {
        recordActivity({
          workspaceId: task.workspace_id,
          projectId: task.project_id,
          taskId,
          actorId: actor.id,
          action: 'TASK_MOVED',
          entityType: 'TASK',
          entityId: taskId,
          metadata: {
            taskKey: task.task_key,
            from: sourceCol?.name || 'Column',
            to: targetCol.name,
          },
        });
      }

      return { targetColId: targetCol.id, nextStatus, nextPos };
    });

    const details = getTaskDetails(taskId, actor.id);
    publishRealtimeEvent({
      type: 'TASK_MOVED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      payload: {
        task: details?.task,
        targetColumnId: moveResult.targetColId,
      },
    });

    return NextResponse.json({ task: details?.task });
  } catch (err) {
    return handleApiError(err);
  }
}

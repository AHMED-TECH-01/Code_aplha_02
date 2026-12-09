import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateSubtaskSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ subtaskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { subtaskId } = await context.params;

    const db = getDb();
    const row = db
      .prepare('SELECT * FROM subtasks WHERE id = ?')
      .get(subtaskId) as { id: string; task_id: string } | undefined;

    if (!row) {
      throw new ApiError(404, 'SUBTASK_NOT_FOUND', 'Subtask not found.');
    }

    const { task } = requireTaskAccess(row.task_id, actor.id, 'MEMBER');

    const body = await req.json();
    const input = updateSubtaskSchema.parse(body);

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE subtasks
       SET title = COALESCE(?, title),
           is_completed = COALESCE(?, is_completed),
           updated_at = ?
       WHERE id = ?`
    ).run(
      input.title ?? null,
      input.isCompleted !== undefined ? (input.isCompleted ? 1 : 0) : null,
      now,
      subtaskId
    );

    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId: task.id,
      actorId: actor.id,
      payload: { subtaskId },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ subtaskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { subtaskId } = await context.params;

    const db = getDb();
    const row = db
      .prepare('SELECT id, task_id FROM subtasks WHERE id = ?')
      .get(subtaskId) as { id: string; task_id: string } | undefined;

    if (!row) {
      throw new ApiError(404, 'SUBTASK_NOT_FOUND', 'Subtask not found.');
    }

    const { task } = requireTaskAccess(row.task_id, actor.id, 'MEMBER');
    db.prepare('DELETE FROM subtasks WHERE id = ?').run(subtaskId);

    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId: task.id,
      actorId: actor.id,
      payload: { subtaskId, deleted: true },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

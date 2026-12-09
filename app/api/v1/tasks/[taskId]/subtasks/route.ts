import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';
import { createSubtaskSchema } from '@/lib/validation/schemas';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { taskId } = await context.params;
    const { task } = requireTaskAccess(taskId, actor.id, 'MEMBER');

    const body = await req.json();
    const input = createSubtaskSchema.parse(body);

    const db = getDb();
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(position), 0) AS max_pos FROM subtasks WHERE task_id = ?')
      .get(taskId) as { max_pos: number };

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const position = Number(maxRow?.max_pos || 0) + 1024;

    db.prepare(
      `INSERT INTO subtasks (id, task_id, title, is_completed, position, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?)`
    ).run(id, taskId, input.title, position, now, now);

    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      payload: { subtaskId: id },
    });

    return NextResponse.json(
      {
        subtask: {
          id,
          taskId,
          title: input.title,
          isCompleted: false,
          position,
          createdAt: now,
          updatedAt: now,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

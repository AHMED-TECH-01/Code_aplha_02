import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { listTaskComments } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { hasMinRole, requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateCommentSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ commentId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { commentId } = await context.params;

    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM task_comments WHERE id = ?')
      .get(commentId) as { id: string; task_id: string; author_id: string } | undefined;

    if (!existing) {
      throw new ApiError(404, 'COMMENT_NOT_FOUND', 'Comment not found.');
    }

    const { task } = requireTaskAccess(existing.task_id, actor.id, 'MEMBER');
    if (existing.author_id !== actor.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only edit your own comments.');
    }

    const body = await req.json();
    const input = updateCommentSchema.parse(body);

    const now = new Date().toISOString();
    db.prepare('UPDATE task_comments SET body = ?, is_edited = 1, updated_at = ? WHERE id = ?').run(
      input.body,
      now,
      commentId
    );

    const comments = listTaskComments(task.id);
    const comment = comments.find((c) => c.id === commentId);

    publishRealtimeEvent({
      type: 'COMMENT_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId: task.id,
      actorId: actor.id,
      payload: { comment },
    });

    return NextResponse.json({ comment });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ commentId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { commentId } = await context.params;

    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM task_comments WHERE id = ?')
      .get(commentId) as { id: string; task_id: string; author_id: string } | undefined;

    if (!existing) {
      throw new ApiError(404, 'COMMENT_NOT_FOUND', 'Comment not found.');
    }

    const { task, workspaceRole } = requireTaskAccess(existing.task_id, actor.id, 'MEMBER');
    if (existing.author_id !== actor.id && !hasMinRole(workspaceRole, 'ADMIN')) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only delete your own comments.');
    }

    db.prepare('DELETE FROM task_comments WHERE id = ?').run(commentId);

    publishRealtimeEvent({
      type: 'COMMENT_DELETED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId: task.id,
      actorId: actor.id,
      payload: { commentId },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

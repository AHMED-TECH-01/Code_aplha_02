import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { requireProjectAccess, requireSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateColumnSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ columnId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { columnId } = await context.params;

    const db = getDb();
    const col = db
      .prepare(
        `SELECT c.*, b.project_id FROM board_columns c
         JOIN boards b ON b.id = c.board_id
         WHERE c.id = ?`
      )
      .get(columnId) as { id: string; board_id: string; project_id: string; workspace_id: string } | undefined;

    if (!col) {
      throw new ApiError(404, 'COLUMN_NOT_FOUND', 'Column not found.');
    }
    requireProjectAccess(col.project_id, actor.id, 'MEMBER');

    const body = await req.json();
    const input = updateColumnSchema.parse(body);

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE board_columns
       SET name = COALESCE(?, name),
           status_key = COALESCE(?, status_key),
           is_archived = COALESCE(?, is_archived),
           updated_at = ?
       WHERE id = ?`
    ).run(
      input.name ?? null,
      input.statusKey ?? null,
      input.isArchived !== undefined ? (input.isArchived ? 1 : 0) : null,
      now,
      columnId
    );

    publishRealtimeEvent({
      type: 'COLUMN_UPDATED',
      workspaceId: col.workspace_id,
      projectId: col.project_id,
      actorId: actor.id,
      payload: { boardId: col.board_id, columnId, action: 'updated' },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ columnId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { columnId } = await context.params;

    const db = getDb();
    const col = db
      .prepare(
        `SELECT c.*, b.project_id FROM board_columns c
         JOIN boards b ON b.id = c.board_id
         WHERE c.id = ?`
      )
      .get(columnId) as { id: string; board_id: string; project_id: string; workspace_id: string } | undefined;

    if (!col) {
      throw new ApiError(404, 'COLUMN_NOT_FOUND', 'Column not found.');
    }
    requireProjectAccess(col.project_id, actor.id, 'ADMIN');

    const taskCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM tasks WHERE column_id = ? AND is_archived = 0')
      .get(columnId) as { cnt: number };

    if (taskCount.cnt > 0) {
      throw new ApiError(
        409,
        'COLUMN_NOT_EMPTY',
        'Move or archive all active tasks in this column before deleting it.'
      );
    }

    db.prepare('UPDATE board_columns SET is_archived = 1, updated_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      columnId
    );

    publishRealtimeEvent({
      type: 'COLUMN_UPDATED',
      workspaceId: col.workspace_id,
      projectId: col.project_id,
      actorId: actor.id,
      payload: { boardId: col.board_id, columnId, action: 'archived' },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

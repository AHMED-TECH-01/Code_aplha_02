import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { requireProjectAccess, requireSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { reorderColumnsSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ boardId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { boardId } = await context.params;

    const db = getDb();
    const board = db
      .prepare('SELECT id, project_id, workspace_id FROM boards WHERE id = ?')
      .get(boardId) as { id: string; project_id: string; workspace_id: string } | undefined;

    if (!board) {
      throw new ApiError(404, 'BOARD_NOT_FOUND', 'Board not found.');
    }

    requireProjectAccess(board.project_id, actor.id, 'MEMBER');

    const body = await req.json();
    const { columnIds } = reorderColumnsSchema.parse(body);

    withTransaction((tx) => {
      const now = new Date().toISOString();
      const stmt = tx.prepare(
        'UPDATE board_columns SET position = ?, updated_at = ? WHERE id = ? AND board_id = ?'
      );
      columnIds.forEach((cid, idx) => {
        stmt.run((idx + 1) * 1024, now, cid, boardId);
      });
    });

    publishRealtimeEvent({
      type: 'COLUMN_UPDATED',
      workspaceId: board.workspace_id,
      projectId: board.project_id,
      actorId: actor.id,
      payload: { boardId, action: 'reordered' },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

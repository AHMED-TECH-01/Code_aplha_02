import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { requireProjectAccess, requireSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { createColumnSchema } from '@/lib/validation/schemas';

export async function POST(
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
    const input = createColumnSchema.parse(body);

    const maxPos = db
      .prepare('SELECT COALESCE(MAX(position), 0) AS max_pos FROM board_columns WHERE board_id = ?')
      .get(boardId) as { max_pos: number };

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const position = Number(maxPos?.max_pos || 0) + 1024;

    db.prepare(
      `INSERT INTO board_columns (id, board_id, workspace_id, name, status_key, position, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(id, boardId, board.workspace_id, input.name, input.statusKey, position, now, now);

    publishRealtimeEvent({
      type: 'COLUMN_UPDATED',
      workspaceId: board.workspace_id,
      projectId: board.project_id,
      actorId: actor.id,
      payload: { boardId, columnId: id, action: 'created' },
    });

    return NextResponse.json(
      {
        column: {
          id,
          boardId,
          workspaceId: board.workspace_id,
          name: input.name,
          statusKey: input.statusKey,
          position,
          isArchived: false,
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

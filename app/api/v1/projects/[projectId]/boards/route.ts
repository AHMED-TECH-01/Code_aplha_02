import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withTransaction } from '@/lib/server/db';
import { getBoardsWithColumns } from '@/lib/server/queries';
import { requireProjectAccess, requireSessionUser } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';

const createBoardSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { projectId } = await context.params;
    requireProjectAccess(projectId, user.id, 'VIEWER');

    const boards = getBoardsWithColumns(projectId);
    return NextResponse.json({ boards });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { projectId } = await context.params;
    const { project } = requireProjectAccess(projectId, actor.id, 'MEMBER');

    const body = await req.json();
    const input = createBoardSchema.parse(body);

    const boardId = withTransaction((db) => {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO boards (id, project_id, workspace_id, name, description, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(id, projectId, project.workspace_id, input.name, input.description || null, now, now);

      const defaults = [
        ['Backlog', 'BACKLOG', 1024],
        ['To Do', 'TODO', 2048],
        ['In Progress', 'IN_PROGRESS', 3072],
        ['In Review', 'IN_REVIEW', 4096],
        ['Done', 'DONE', 5120],
      ] as const;
      for (const [name, statusKey, pos] of defaults) {
        db.prepare(
          `INSERT INTO board_columns (id, board_id, workspace_id, name, status_key, position, is_archived, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
        ).run(crypto.randomUUID(), id, project.workspace_id, name, statusKey, pos, now, now);
      }
      return id;
    });

    const boards = getBoardsWithColumns(projectId);
    return NextResponse.json(
      { board: boards.find((b) => b.id === boardId) },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

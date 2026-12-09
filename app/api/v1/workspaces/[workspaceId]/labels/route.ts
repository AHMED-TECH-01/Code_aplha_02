import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { createLabelSchema } from '@/lib/validation/schemas';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, user.id, 'VIEWER');

    const db = getDb();
    const rows = db
      .prepare('SELECT id, workspace_id, name, color FROM labels WHERE workspace_id = ? ORDER BY name ASC')
      .all(workspaceId) as Record<string, unknown>[];

    return NextResponse.json({
      labels: rows.map((r) => ({
        id: String(r.id),
        workspaceId: String(r.workspace_id),
        name: String(r.name),
        color: String(r.color),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, user.id, 'MEMBER');

    const body = await req.json();
    const input = createLabelSchema.parse({ ...body, workspaceId });

    const db = getDb();
    const dup = db
      .prepare('SELECT id FROM labels WHERE workspace_id = ? AND LOWER(name) = ?')
      .get(workspaceId, input.name.toLowerCase());
    if (dup) {
      throw new ApiError(409, 'LABEL_EXISTS', 'A label with this name already exists.');
    }

    const id = crypto.randomUUID();
    db.prepare(
      'INSERT INTO labels (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, workspaceId, input.name, input.color, new Date().toISOString());

    return NextResponse.json(
      { label: { id, workspaceId, name: input.name, color: input.color } },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { listWorkspacesForUser } from '@/lib/server/queries';
import { recordActivity, requireSessionUser } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';
import { createWorkspaceSchema } from '@/lib/validation/schemas';

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const workspaces = listWorkspacesForUser(user.id);
    return NextResponse.json({ workspaces });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const body = await req.json();
    const input = createWorkspaceSchema.parse(body);

    const workspaceId = withTransaction((db) => {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const baseSlug = input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'workspace';
      const slug = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;

      db.prepare(
        `INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, input.name, slug, input.description || null, user.id, now, now);

      db.prepare(
        `INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at)
         VALUES (?, ?, ?, 'OWNER', ?)`
      ).run(crypto.randomUUID(), id, user.id, now);

      // Default workspace labels
      const defaults = [
        ['Feature', '#2563eb'],
        ['Bug', '#dc2626'],
        ['Design', '#d97706'],
        ['Infrastructure', '#0f766e'],
      ];
      for (const [name, color] of defaults) {
        db.prepare(
          `INSERT INTO labels (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), id, name, color, now);
      }

      recordActivity({
        workspaceId: id,
        actorId: user.id,
        action: 'WORKSPACE_CREATED',
        entityType: 'WORKSPACE',
        entityId: id,
        metadata: { name: input.name },
      });

      return id;
    });

    const workspaces = listWorkspacesForUser(user.id);
    const created = workspaces.find((w) => w.id === workspaceId);
    return NextResponse.json({ workspace: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

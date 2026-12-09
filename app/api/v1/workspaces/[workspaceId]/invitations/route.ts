import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import {
  createNotification,
  recordActivity,
  requireSessionUser,
  requireWorkspaceRole,
} from '@/lib/server/rbac';
import { ApiError, generateSecureToken, handleApiError, hashToken } from '@/lib/server/security';
import { inviteMemberSchema } from '@/lib/validation/schemas';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, user.id, 'ADMIN');

    const db = getDb();
    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE workspace_invitations SET status = 'EXPIRED'
       WHERE workspace_id = ? AND status = 'PENDING' AND expires_at <= ?`
    ).run(workspaceId, nowIso);

    const rows = db
      .prepare(
        `SELECT i.id, i.workspace_id, i.email, i.role, i.invited_by, i.status, i.expires_at, i.created_at, i.responded_at,
                u.full_name AS inviter_name
         FROM workspace_invitations i
         JOIN users u ON u.id = i.invited_by
         WHERE i.workspace_id = ?
         ORDER BY i.created_at DESC`
      )
      .all(workspaceId) as Record<string, unknown>[];

    return NextResponse.json({
      invitations: rows.map((r) => ({
        id: String(r.id),
        workspaceId: String(r.workspace_id),
        email: String(r.email),
        role: String(r.role),
        invitedBy: String(r.invited_by),
        inviterName: String(r.inviter_name),
        status: String(r.status),
        expiresAt: String(r.expires_at),
        createdAt: String(r.created_at),
        respondedAt: r.responded_at ? String(r.responded_at) : null,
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
    const actor = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, actor.id, 'ADMIN');

    const body = await req.json();
    const input = inviteMemberSchema.parse(body);
    const email = input.email.toLowerCase();

    const result = withTransaction((db) => {
      const ws = db.prepare('SELECT name FROM workspaces WHERE id = ?').get(workspaceId) as
        | { name: string }
        | undefined;
      if (!ws) {
        throw new ApiError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found.');
      }

      const existingMember = db
        .prepare(
          `SELECT wm.id FROM workspace_members wm
           JOIN users u ON u.id = wm.user_id
           WHERE wm.workspace_id = ? AND LOWER(u.email) = ?`
        )
        .get(workspaceId, email);
      if (existingMember) {
        throw new ApiError(409, 'ALREADY_MEMBER', 'This user is already a member of the workspace.');
      }

      const nowIso = new Date().toISOString();
      const dupPending = db
        .prepare(
          `SELECT id FROM workspace_invitations
           WHERE workspace_id = ? AND LOWER(email) = ? AND status = 'PENDING' AND expires_at > ?`
        )
        .get(workspaceId, email, nowIso);
      if (dupPending) {
        throw new ApiError(
          409,
          'DUPLICATE_INVITATION',
          'A pending invitation already exists for this email address.'
        );
      }

      const rawToken = generateSecureToken(32);
      const tokenHash = hashToken(rawToken);
      const invitationId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();

      db.prepare(
        `INSERT INTO workspace_invitations (id, workspace_id, email, role, token_hash, invited_by, status, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`
      ).run(invitationId, workspaceId, email, input.role, tokenHash, actor.id, expiresAt, nowIso);

      recordActivity({
        workspaceId,
        actorId: actor.id,
        action: 'MEMBER_INVITED',
        entityType: 'INVITATION',
        entityId: invitationId,
        metadata: { email, role: input.role },
      });

      const invitedUser = db
        .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
        .get(email) as { id: string } | undefined;

      if (invitedUser) {
        const notifId = createNotification({
          workspaceId,
          recipientId: invitedUser.id,
          actorId: actor.id,
          type: 'WORKSPACE_INVITATION',
          title: `Invitation to ${ws.name}`,
          message: `${actor.fullName} invited you to join "${ws.name}" as ${input.role}.`,
          deepLink: `/members?inviteToken=${rawToken}`,
          dedupeKey: `ws_invite:${invitationId}`,
        });
        if (notifId) {
          publishRealtimeEvent({
            type: 'NOTIFICATION_CREATED',
            workspaceId,
            actorId: actor.id,
            payload: { recipientId: invitedUser.id, notificationId: notifId },
          });
        }
      }

      return {
        invitation: {
          id: invitationId,
          workspaceId,
          email,
          role: input.role,
          invitedBy: actor.id,
          inviterName: actor.fullName,
          status: 'PENDING',
          expiresAt,
          createdAt: nowIso,
          respondedAt: null,
        },
        token: rawToken,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

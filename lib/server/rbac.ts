import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import type { UserProfile, WorkspaceRole } from '@/types/domain';
import { getDb } from './db';
import { ApiError, hashToken, SESSION_COOKIE_NAME } from './security';

const ROLE_RANK: Record<WorkspaceRole, number> = {
  VIEWER: 1,
  MEMBER: 2,
  ADMIN: 3,
  OWNER: 4,
};

export function hasMinRole(actual: WorkspaceRole, required: WorkspaceRole): boolean {
  return ROLE_RANK[actual] >= ROLE_RANK[required];
}

export async function getSessionUser(req?: NextRequest): Promise<UserProfile | null> {
  let rawToken: string | undefined;

  if (req) {
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      rawToken = authHeader.slice('Bearer '.length).trim();
    }
    if (!rawToken) {
      rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    }
  } else {
    const cookieStore = await cookies();
    rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!rawToken) return null;

  const db = getDb();
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.avatar_url, u.job_title, u.timezone,
              u.email_verified, u.onboarding_completed, u.created_at, u.updated_at,
              s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;

  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    jobTitle: row.job_title ? String(row.job_title) : null,
    timezone: String(row.timezone),
    emailVerified: Boolean(row.email_verified),
    onboardingCompleted: Boolean(row.onboarding_completed),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function requireSessionUser(req?: NextRequest): Promise<UserProfile> {
  const user = await getSessionUser(req);
  if (!user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required.');
  }
  return user;
}

export function requireWorkspaceRole(
  workspaceId: string,
  userId: string,
  minRole: WorkspaceRole = 'VIEWER'
): WorkspaceRole {
  const db = getDb();
  const membership = db
    .prepare(
      `SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?`
    )
    .get(workspaceId, userId) as { role: WorkspaceRole } | undefined;

  if (!membership) {
    throw new ApiError(
      403,
      'WORKSPACE_ACCESS_DENIED',
      'You do not have access to this workspace.'
    );
  }

  if (!hasMinRole(membership.role, minRole)) {
    throw new ApiError(
      403,
      'INSUFFICIENT_PERMISSIONS',
      `This action requires ${minRole} permissions or higher.`
    );
  }

  return membership.role;
}

export function requireProjectAccess(
  projectId: string,
  userId: string,
  minWorkspaceRole: WorkspaceRole = 'VIEWER'
) {
  const db = getDb();
  const project = db
    .prepare(
      `SELECT id, workspace_id, name, project_key, status, visibility, next_task_number
       FROM projects WHERE id = ?`
    )
    .get(projectId) as
    | {
        id: string;
        workspace_id: string;
        name: string;
        project_key: string;
        status: string;
        visibility: string;
        next_task_number: number;
      }
    | undefined;

  if (!project) {
    throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  const wsRole = requireWorkspaceRole(project.workspace_id, userId, minWorkspaceRole);

  if (project.visibility === 'PRIVATE' && !hasMinRole(wsRole, 'ADMIN')) {
    const pm = db
      .prepare(`SELECT role FROM project_members WHERE project_id = ? AND user_id = ?`)
      .get(projectId, userId);
    if (!pm) {
      throw new ApiError(403, 'PRIVATE_PROJECT_DENIED', 'You are not a member of this private project.');
    }
  }

  return { project, workspaceRole: wsRole };
}

export function requireTaskAccess(
  taskId: string,
  userId: string,
  minWorkspaceRole: WorkspaceRole = 'VIEWER'
) {
  const db = getDb();
  const task = db
    .prepare(
      `SELECT id, workspace_id, project_id, board_id, column_id, task_key, title, status, priority, position, version, is_archived
       FROM tasks WHERE id = ?`
    )
    .get(taskId) as
    | {
        id: string;
        workspace_id: string;
        project_id: string;
        board_id: string;
        column_id: string;
        task_key: string;
        title: string;
        status: string;
        priority: string;
        position: number;
        version: number;
        is_archived: number;
      }
    | undefined;

  if (!task) {
    throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');
  }

  const { project, workspaceRole } = requireProjectAccess(
    task.project_id,
    userId,
    minWorkspaceRole
  );

  return { task, project, workspaceRole };
}

export function recordActivity(params: {
  workspaceId: string;
  projectId?: string | null;
  taskId?: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO activity_logs (id, workspace_id, project_id, task_id, actor_id, action, entity_type, entity_id, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.workspaceId,
    params.projectId ?? null,
    params.taskId ?? null,
    params.actorId,
    params.action,
    params.entityType,
    params.entityId,
    JSON.stringify(params.metadata || {}),
    new Date().toISOString()
  );
}

export function createNotification(params: {
  workspaceId: string;
  recipientId: string;
  actorId?: string | null;
  type: string;
  title: string;
  message: string;
  deepLink: string;
  dedupeKey?: string | null;
}): string | null {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  if (params.dedupeKey) {
    const res = db
      .prepare(
        `INSERT OR IGNORE INTO notifications (id, workspace_id, recipient_id, actor_id, type, title, message, deep_link, dedupe_key, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        id,
        params.workspaceId,
        params.recipientId,
        params.actorId ?? null,
        params.type,
        params.title,
        params.message,
        params.deepLink,
        params.dedupeKey,
        now
      );
    return Number(res.changes) > 0 ? id : null;
  }

  db.prepare(
    `INSERT INTO notifications (id, workspace_id, recipient_id, actor_id, type, title, message, deep_link, dedupe_key, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?)`
  ).run(
    id,
    params.workspaceId,
    params.recipientId,
    params.actorId ?? null,
    params.type,
    params.title,
    params.message,
    params.deepLink,
    now
  );
  return id;
}

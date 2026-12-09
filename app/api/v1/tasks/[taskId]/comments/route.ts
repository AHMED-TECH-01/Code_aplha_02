import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { listTaskComments } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import {
  createNotification,
  recordActivity,
  requireSessionUser,
  requireTaskAccess,
} from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { createCommentSchema } from '@/lib/validation/schemas';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { taskId } = await context.params;
    requireTaskAccess(taskId, user.id, 'VIEWER');

    const comments = listTaskComments(taskId);
    return NextResponse.json({ comments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { taskId } = await context.params;
    const { task } = requireTaskAccess(taskId, actor.id, 'MEMBER');

    const body = await req.json();
    const input = createCommentSchema.parse(body);

    const created = withTransaction((db) => {
      const verifiedMentions: string[] = [];
      for (const uid of input.mentionUserIds || []) {
        const member = db
          .prepare('SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ?')
          .get(task.workspace_id, uid);
        if (!member) {
          throw new ApiError(
            400,
            'INVALID_MENTION',
            'Mentioned users must be authorized members of this workspace.'
          );
        }
        if (!verifiedMentions.includes(uid)) {
          verifiedMentions.push(uid);
        }
      }

      // Also resolve @Full Name mentions against authorized workspace members
      const wsMembers = db
        .prepare(
          `SELECT u.id, u.full_name FROM workspace_members wm
           JOIN users u ON u.id = wm.user_id
           WHERE wm.workspace_id = ?`
        )
        .all(task.workspace_id) as { id: string; full_name: string }[];

      const lowerBody = input.body.toLowerCase();
      for (const m of wsMembers) {
        if (
          lowerBody.includes(`@${m.full_name.toLowerCase()}`) &&
          !verifiedMentions.includes(m.id)
        ) {
          verifiedMentions.push(m.id);
        }
      }

      const commentId = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO task_comments (id, task_id, workspace_id, author_id, body, mentions_json, is_edited, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(
        commentId,
        taskId,
        task.workspace_id,
        actor.id,
        input.body,
        JSON.stringify(verifiedMentions),
        now,
        now
      );

      recordActivity({
        workspaceId: task.workspace_id,
        projectId: task.project_id,
        taskId,
        actorId: actor.id,
        action: 'COMMENT_ADDED',
        entityType: 'COMMENT',
        entityId: commentId,
        metadata: { taskKey: task.task_key },
      });

      return { commentId, verifiedMentions };
    });

    for (const uid of created.verifiedMentions) {
      if (uid === actor.id) continue;
      const dedupeKey = input.clientRequestId
        ? `mention:${input.clientRequestId}:${uid}`
        : `mention:${created.commentId}:${uid}`;
      const notifId = createNotification({
        workspaceId: task.workspace_id,
        recipientId: uid,
        actorId: actor.id,
        type: 'COMMENT_MENTION',
        title: `Mentioned in ${task.task_key}`,
        message: `${actor.fullName} mentioned you on "${task.title}".`,
        deepLink: `/projects/${task.project_id}?task=${taskId}`,
        dedupeKey,
      });
      if (notifId) {
        publishRealtimeEvent({
          type: 'NOTIFICATION_CREATED',
          workspaceId: task.workspace_id,
          projectId: task.project_id,
          taskId,
          actorId: actor.id,
          payload: { recipientId: uid, notificationId: notifId },
        });
      }
    }

    const comments = listTaskComments(taskId);
    const comment = comments.find((c) => c.id === created.commentId);

    publishRealtimeEvent({
      type: 'COMMENT_CREATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      payload: { comment },
    });

    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

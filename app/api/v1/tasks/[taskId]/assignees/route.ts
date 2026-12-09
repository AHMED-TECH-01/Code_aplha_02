import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/server/db';
import { getTaskDetails } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import {
  createNotification,
  recordActivity,
  requireSessionUser,
  requireTaskAccess,
} from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';
import { updateTaskAssigneesSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { taskId } = await context.params;
    const { task } = requireTaskAccess(taskId, actor.id, 'MEMBER');

    const body = await req.json();
    const { assigneeIds } = updateTaskAssigneesSchema.parse(body);

    const newlyAdded = withTransaction((db) => {
      const prevRows = db
        .prepare('SELECT user_id FROM task_assignees WHERE task_id = ?')
        .all(taskId) as { user_id: string }[];
      const prevSet = new Set(prevRows.map((r) => r.user_id));

      for (const uid of assigneeIds) {
        const isMember = db
          .prepare('SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ?')
          .get(task.workspace_id, uid);
        if (!isMember) {
          throw new ApiError(400, 'INVALID_ASSIGNEE', 'Assignee is not a member of this workspace.');
        }
      }

      db.prepare('DELETE FROM task_assignees WHERE task_id = ?').run(taskId);
      const now = new Date().toISOString();
      const added: string[] = [];

      for (const uid of assigneeIds) {
        db.prepare(
          'INSERT INTO task_assignees (id, task_id, user_id, assigned_at) VALUES (?, ?, ?, ?)'
        ).run(crypto.randomUUID(), taskId, uid, now);
        if (!prevSet.has(uid)) {
          added.push(uid);
        }
      }

      db.prepare('UPDATE tasks SET version = version + 1, updated_at = ? WHERE id = ?').run(
        now,
        taskId
      );

      recordActivity({
        workspaceId: task.workspace_id,
        projectId: task.project_id,
        taskId,
        actorId: actor.id,
        action: 'TASK_ASSIGNED',
        entityType: 'TASK',
        entityId: taskId,
        metadata: { taskKey: task.task_key, assigneeCount: assigneeIds.length },
      });

      return added;
    });

    for (const uid of newlyAdded) {
      if (uid === actor.id) continue;
      const notifId = createNotification({
        workspaceId: task.workspace_id,
        recipientId: uid,
        actorId: actor.id,
        type: 'TASK_ASSIGNED',
        title: `Assigned to ${task.task_key}`,
        message: `${actor.fullName} assigned you "${task.title}".`,
        deepLink: `/projects/${task.project_id}?task=${taskId}`,
        dedupeKey: null,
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

    const details = getTaskDetails(taskId, actor.id);
    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      payload: { task: details?.task },
    });

    return NextResponse.json({ task: details?.task });
  } catch (err) {
    return handleApiError(err);
  }
}

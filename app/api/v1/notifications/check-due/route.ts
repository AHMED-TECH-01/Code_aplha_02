import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { createNotification, getSessionUser } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';

export async function POST(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get('authorization');
    const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

    let filterUserId: string | null = null;
    if (!isCron) {
      const user = await getSessionUser(req);
      if (!user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Valid session or cron secret required.');
      }
      filterUserId = user.id;
    }

    const db = getDb();
    const todayStr = new Date().toISOString().slice(0, 10);
    const soonDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

    const rows = db
      .prepare(
        `SELECT t.id AS task_id, t.workspace_id, t.project_id, t.task_key, t.title, t.due_date,
                ta.user_id AS assignee_id
         FROM tasks t
         JOIN task_assignees ta ON ta.task_id = t.id
         WHERE t.is_archived = 0
           AND t.status != 'DONE'
           AND t.due_date IS NOT NULL
           AND t.due_date <= ?
           ${filterUserId ? 'AND ta.user_id = ?' : ''}`
      )
      .all(...(filterUserId ? [soonDate, filterUserId] : [soonDate])) as Array<{
      task_id: string;
      workspace_id: string;
      project_id: string;
      task_key: string;
      title: string;
      due_date: string;
      assignee_id: string;
    }>;

    let createdCount = 0;
    for (const row of rows) {
      const isOverdue = row.due_date < todayStr;
      const type = isOverdue ? 'TASK_OVERDUE' : 'TASK_DUE_SOON';
      const dedupeKey = `${type}:${row.task_id}:${row.assignee_id}:${todayStr}`;
      const notifId = createNotification({
        workspaceId: row.workspace_id,
        recipientId: row.assignee_id,
        actorId: null,
        type,
        title: isOverdue
          ? `Overdue: ${row.task_key}`
          : `Due soon: ${row.task_key}`,
        message: isOverdue
          ? `"${row.title}" was due on ${row.due_date}.`
          : `"${row.title}" is due on ${row.due_date}.`,
        deepLink: `/projects/${row.project_id}?task=${row.task_id}`,
        dedupeKey,
      });

      if (notifId) {
        createdCount += 1;
        publishRealtimeEvent({
          type: 'NOTIFICATION_CREATED',
          workspaceId: row.workspace_id,
          projectId: row.project_id,
          taskId: row.task_id,
          payload: { recipientId: row.assignee_id, notificationId: notifId },
        });
      }
    }

    return NextResponse.json({ scanned: rows.length, createdCount });
  } catch (err) {
    return handleApiError(err);
  }
}

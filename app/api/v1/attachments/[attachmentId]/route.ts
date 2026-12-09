import fs from 'node:fs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { hasMinRole, requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import { ApiError, handleApiError, resolveSafeStoragePath } from '@/lib/server/security';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ attachmentId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { attachmentId } = await context.params;

    const db = getDb();
    const att = db
      .prepare('SELECT * FROM task_attachments WHERE id = ?')
      .get(attachmentId) as
      | { id: string; task_id: string; uploaded_by: string; storage_path: string }
      | undefined;

    if (!att) {
      throw new ApiError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }

    const { task, workspaceRole } = requireTaskAccess(att.task_id, actor.id, 'MEMBER');
    if (att.uploaded_by !== actor.id && !hasMinRole(workspaceRole, 'ADMIN')) {
      throw new ApiError(403, 'FORBIDDEN', 'Only the uploader or a workspace admin can delete this file.');
    }

    db.prepare('DELETE FROM task_attachments WHERE id = ?').run(attachmentId);
    try {
      const fullPath = resolveSafeStoragePath(att.storage_path);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch {
      // ignore missing file on disk
    }

    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId: task.id,
      actorId: actor.id,
      payload: { attachmentId, deleted: true },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

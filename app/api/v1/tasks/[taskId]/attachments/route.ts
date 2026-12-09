import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { listTaskAttachments } from '@/lib/server/queries';
import { publishRealtimeEvent } from '@/lib/server/realtime';
import { recordActivity, requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import {
  ApiError,
  getUploadRoot,
  handleApiError,
  sanitizeFileName,
  validateAttachmentFile,
} from '@/lib/server/security';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const actor = await requireSessionUser(req);
    const { taskId } = await context.params;
    const { task } = requireTaskAccess(taskId, actor.id, 'MEMBER');

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new ApiError(400, 'MISSING_FILE', 'A valid file upload is required.');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';
    validateAttachmentFile(file.name, mimeType, buffer.byteLength);

    const attachmentId = crypto.randomUUID();
    const safeName = sanitizeFileName(file.name);
    const relPath = path.join(task.workspace_id, taskId, `${attachmentId}_${safeName}`);
    const absDir = path.join(getUploadRoot(), task.workspace_id, taskId);
    fs.mkdirSync(absDir, { recursive: true });
    fs.writeFileSync(path.join(getUploadRoot(), relPath), buffer);

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO task_attachments (id, task_id, workspace_id, uploaded_by, file_name, mime_type, file_size, storage_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      attachmentId,
      taskId,
      task.workspace_id,
      actor.id,
      file.name,
      mimeType,
      buffer.byteLength,
      relPath,
      now
    );

    recordActivity({
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      action: 'ATTACHMENT_ADDED',
      entityType: 'ATTACHMENT',
      entityId: attachmentId,
      metadata: { taskKey: task.task_key, fileName: file.name },
    });

    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: task.workspace_id,
      projectId: task.project_id,
      taskId,
      actorId: actor.id,
      payload: { attachmentId },
    });

    const attachments = listTaskAttachments(taskId, actor.id);
    const attachment = attachments.find((a) => a.id === attachmentId);
    return NextResponse.json({ attachment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

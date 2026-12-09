import fs from 'node:fs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireSessionUser, requireTaskAccess } from '@/lib/server/rbac';
import {
  ApiError,
  handleApiError,
  resolveSafeStoragePath,
  verifyDownloadToken,
} from '@/lib/server/security';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ attachmentId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { attachmentId } = await context.params;
    const token = req.nextUrl.searchParams.get('token') || '';

    if (!verifyDownloadToken(token, attachmentId, user.id)) {
      throw new ApiError(403, 'INVALID_DOWNLOAD_TOKEN', 'Download signature is invalid or expired.');
    }

    const db = getDb();
    const att = db
      .prepare('SELECT * FROM task_attachments WHERE id = ?')
      .get(attachmentId) as
      | { id: string; task_id: string; file_name: string; mime_type: string; storage_path: string }
      | undefined;

    if (!att) {
      throw new ApiError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
    }

    requireTaskAccess(att.task_id, user.id, 'VIEWER');

    const absPath = resolveSafeStoragePath(att.storage_path);
    if (!fs.existsSync(absPath)) {
      throw new ApiError(404, 'FILE_MISSING', 'Attachment file not found on storage.');
    }

    const bytes = fs.readFileSync(absPath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': att.mime_type,
        'Content-Disposition': `attachment; filename="${att.file_name.replace(/"/g, '')}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

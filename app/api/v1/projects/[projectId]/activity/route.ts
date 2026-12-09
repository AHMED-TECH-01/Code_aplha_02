import { NextRequest, NextResponse } from 'next/server';
import { listActivityLogs } from '@/lib/server/queries';
import { requireProjectAccess, requireSessionUser } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { projectId } = await context.params;
    const { project } = requireProjectAccess(projectId, user.id, 'VIEWER');

    const limit = Number(req.nextUrl.searchParams.get('limit') || '50');
    const activity = listActivityLogs({
      workspaceId: project.workspace_id,
      projectId,
      limit,
    });
    return NextResponse.json({ activity });
  } catch (err) {
    return handleApiError(err);
  }
}

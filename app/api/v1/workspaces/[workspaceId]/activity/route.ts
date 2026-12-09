import { NextRequest, NextResponse } from 'next/server';
import { listActivityLogs } from '@/lib/server/queries';
import { requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    requireWorkspaceRole(workspaceId, user.id, 'VIEWER');

    const limit = Number(req.nextUrl.searchParams.get('limit') || '40');
    const activity = listActivityLogs({ workspaceId, limit });
    return NextResponse.json({ activity });
  } catch (err) {
    return handleApiError(err);
  }
}

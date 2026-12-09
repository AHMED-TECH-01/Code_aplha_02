import { NextRequest, NextResponse } from 'next/server';
import { listWorkspaceMembers } from '@/lib/server/queries';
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

    const members = listWorkspaceMembers(workspaceId);
    return NextResponse.json({ members });
  } catch (err) {
    return handleApiError(err);
  }
}

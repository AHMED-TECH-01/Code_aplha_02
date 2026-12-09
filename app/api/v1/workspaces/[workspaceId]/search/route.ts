import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { listProjectsInWorkspace, listTasksQuery, listWorkspaceMembers } from '@/lib/server/queries';
import { requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { handleApiError } from '@/lib/server/security';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  try {
    const user = await requireSessionUser(req);
    const { workspaceId } = await context.params;
    const wsRole = requireWorkspaceRole(workspaceId, user.id, 'VIEWER');

    const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
    if (!q) {
      return NextResponse.json({ projects: [], tasks: [], members: [] });
    }

    const projects = listProjectsInWorkspace(workspaceId, user.id, wsRole, true).filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.projectKey.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
    );

    const visibleProjectIds = new Set(projects.map((p) => p.id));
    // Also include all workspace projects user has access to so task filtering respects private projects
    const allAccessibleProjects = new Set(
      listProjectsInWorkspace(workspaceId, user.id, wsRole, true).map((p) => p.id)
    );
    const db = getDb();
    void db;
    void visibleProjectIds;

    const tasks = listTasksQuery({ workspaceId, search: q })
      .filter((t) => allAccessibleProjects.has(t.projectId))
      .slice(0, 15);

    const members = listWorkspaceMembers(workspaceId).filter(
      (m) =>
        m.user.fullName.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        (m.user.jobTitle || '').toLowerCase().includes(q)
    );

    return NextResponse.json({
      projects: projects.slice(0, 8),
      tasks,
      members: members.slice(0, 8),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

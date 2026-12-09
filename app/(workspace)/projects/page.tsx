'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, FolderKanban, Plus, RotateCcw } from 'lucide-react';
import { CreateProjectDialog } from '@/components/dialogs/CreateProjectDialog';
import { useCurrentUser, useWorkspaces } from '@/features/auth/queries';
import { useProjects } from '@/features/projects/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';

export default function ProjectsDirectoryPage() {
  const { data: me } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(me));
  const activeWorkspaceId = useUiStore((s) => s.activeWorkspaceId);
  const pushToast = useUiStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const wsId = activeWorkspace?.id || null;

  const [includeArchived, setIncludeArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const { data: projects = [], isLoading } = useProjects(wsId, includeArchived);
  const canManage =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  const toggleArchiveMutation = useMutation({
    mutationFn: async (vars: { id: string; nextStatus: 'ARCHIVED' | 'ACTIVE' }) => {
      if (vars.nextStatus === 'ARCHIVED') {
        return apiFetch(`/api/v1/projects/${vars.id}`, { method: 'DELETE' });
      }
      return apiFetch(`/api/v1/projects/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'ACTIVE' }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', wsId] });
      pushToast({ variant: 'success', title: 'Project status updated' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Unable to update project',
        description: err instanceof Error ? err.message : 'Check permissions.',
      });
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">Projects</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Workspace boards, sprint tracking, and delivery timelines in{' '}
            {activeWorkspace?.name || 'workspace'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="accent-blue-600"
            />
            <span>Include archived</span>
          </label>

          {canManage && wsId && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Project</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <p className="text-xs text-zinc-500">Loading workspace projects...</p>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center">
          <FolderKanban className="mx-auto h-8 w-8 text-zinc-300" />
          <p className="mt-2 text-sm font-semibold text-zinc-800">No projects found</p>
          <p className="mt-1 text-xs text-zinc-500">
            {canManage
              ? 'Create your first project to unlock Kanban boards, task workflows, and 3D sprint topology.'
              : 'Ask a workspace owner or admin to create a project.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((proj) => {
            const pct =
              proj.taskCounts.total > 0
                ? Math.round((proj.taskCounts.done / proj.taskCounts.total) * 100)
                : 0;
            const isArchived = proj.status === 'ARCHIVED';
            return (
              <div
                key={proj.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-5 ${
                  isArchived ? 'border-zinc-200 opacity-75' : 'border-zinc-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-blue-700">
                      {proj.projectKey}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {proj.status} · {proj.visibility}
                    </span>
                  </div>

                  <Link
                    href={`/projects/${proj.id}`}
                    className="mt-2 block text-base font-semibold text-zinc-900 hover:text-blue-700"
                  >
                    {proj.name}
                  </Link>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-600">
                    {proj.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-5 space-y-3 border-t border-zinc-100 pt-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span>
                        {proj.taskCounts.done}/{proj.taskCounts.total} tasks completed
                      </span>
                      <span className="font-mono-tabular font-semibold text-zinc-800">
                        {pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                      <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/projects/${proj.id}`}
                      className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                    >
                      Open Board
                    </Link>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() =>
                          toggleArchiveMutation.mutate({
                            id: proj.id,
                            nextStatus: isArchived ? 'ACTIVE' : 'ARCHIVED',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50"
                      >
                        {isArchived ? (
                          <>
                            <RotateCcw className="h-3 w-3" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <Archive className="h-3 w-3" />
                            <span>Archive</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {wsId && (
        <CreateProjectDialog
          open={createOpen}
          workspaceId={wsId}
          onClose={() => setCreateOpen(false)}
        />
      )}
    </div>
  );
}

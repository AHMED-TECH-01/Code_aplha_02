'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { FolderKanban, Search, Users, X } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { ProjectSummary, TaskItem, WorkspaceMemberItem } from '@/types/domain';
import { PriorityIndicator } from '@/components/ui/PriorityIndicator';

export function GlobalSearchDialog({
  open,
  workspaceId,
  onClose,
}: {
  open: boolean;
  workspaceId: string | null;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const router = useRouter();
  const openTaskDrawer = useUiStore((s) => s.openTaskDrawer);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useUiStore.getState().setSearchModalOpen(!useUiStore.getState().searchModalOpen);
      }
      if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const { data, isFetching } = useQuery({
    queryKey: ['global-search', workspaceId, query],
    queryFn: async () => {
      return apiFetch<{
        projects: ProjectSummary[];
        tasks: TaskItem[];
        members: WorkspaceMemberItem[];
      }>(
        `/api/v1/workspaces/${workspaceId}/search?q=${encodeURIComponent(query.trim())}`
      );
    },
    enabled: open && Boolean(workspaceId) && query.trim().length > 0,
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-16">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global workspace search"
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-200 px-4 py-3">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects, task keys, titles, or workspace members..."
            className="flex-1 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-3 space-y-4">
          {!query.trim() ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              Type to search across authorized projects, tasks, and members.
            </p>
          ) : isFetching ? (
            <p className="py-8 text-center text-xs text-zinc-500">Searching...</p>
          ) : (
            <>
              {data && data.projects.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold text-zinc-500">Projects</p>
                  {data.projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        router.push(`/projects/${p.id}`);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-zinc-50"
                    >
                      <span className="flex items-center gap-2 font-medium text-zinc-900">
                        <FolderKanban className="h-3.5 w-3.5 text-zinc-400" />
                        <span>{p.name}</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] text-zinc-500">
                        {p.projectKey}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {data && data.tasks.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold text-zinc-500">Tasks</p>
                  {data.tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        openTaskDrawer(t.id);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-zinc-50"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono-tabular shrink-0 text-[11px] font-semibold text-zinc-500">
                          {t.taskKey}
                        </span>
                        <span className="truncate font-medium text-zinc-900">{t.title}</span>
                      </div>
                      <PriorityIndicator priority={t.priority} compact />
                    </button>
                  ))}
                </div>
              )}

              {data && data.members.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold text-zinc-500">Members</p>
                  {data.members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        router.push('/members');
                        onClose();
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-zinc-50"
                    >
                      <span className="flex items-center gap-2 font-medium text-zinc-900">
                        <Users className="h-3.5 w-3.5 text-zinc-400" />
                        <span>{m.user.fullName}</span>
                      </span>
                      <span className="text-[11px] text-zinc-500">{m.user.email}</span>
                    </button>
                  ))}
                </div>
              )}

              {data &&
                data.projects.length === 0 &&
                data.tasks.length === 0 &&
                data.members.length === 0 && (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    No matching authorized results found.
                  </p>
                )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

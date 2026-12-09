'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Calendar, CheckSquare, Search } from 'lucide-react';
import { PriorityIndicator } from '@/components/ui/PriorityIndicator';
import { useCurrentUser, useWorkspaces } from '@/features/auth/queries';
import { useProjects } from '@/features/projects/queries';
import { useTasks } from '@/features/tasks/queries';
import { useUiStore } from '@/store/ui-store';
import type { TaskItem } from '@/types/domain';

export default function MyTasksPage() {
  const { data: me } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(me));
  const activeWorkspaceId = useUiStore((s) => s.activeWorkspaceId);
  const openTaskDrawer = useUiStore((s) => s.openTaskDrawer);

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const wsId = activeWorkspace?.id || null;

  const { data: projects = [] } = useProjects(wsId);
  const { data: tasks = [], isLoading } = useTasks({
    workspaceId: wsId,
    assigneeId: me?.id,
  });

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [showCompleted, setShowCompleted] = useState(true);

  const today = new Date().toISOString().slice(0, 10);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!showCompleted && t.status === 'DONE') return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (projectFilter !== 'ALL' && t.projectId !== projectFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.taskKey.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, search, priorityFilter, projectFilter, showCompleted]);

  const groups = useMemo(() => {
    const overdue: TaskItem[] = [];
    const upcoming: TaskItem[] = [];
    const active: TaskItem[] = [];
    const done: TaskItem[] = [];

    for (const t of filtered) {
      if (t.status === 'DONE') {
        done.push(t);
      } else if (t.dueDate && t.dueDate < today) {
        overdue.push(t);
      } else if (t.dueDate && t.dueDate >= today) {
        upcoming.push(t);
      } else {
        active.push(t);
      }
    }

    upcoming.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    return [
      { key: 'overdue', title: 'Overdue', items: overdue, urgentTone: true },
      { key: 'upcoming', title: 'Upcoming Deadlines', items: upcoming, urgentTone: false },
      { key: 'active', title: 'In Progress & Backlog', items: active, urgentTone: false },
      { key: 'done', title: 'Completed', items: done, urgentTone: false },
    ];
  }, [filtered, today]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">My Tasks</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Tasks assigned to {me?.fullName} in {activeWorkspace?.name || 'current workspace'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search my tasks..."
              className="w-48 rounded-lg border border-zinc-200 bg-white pl-8 pr-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700"
          >
            <option value="ALL">All priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700"
          >
            <option value="ALL">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="accent-blue-600"
            />
            <span>Show completed</span>
          </label>
        </div>
      </div>

      {isLoading ? (
        <p className="text-xs text-zinc-500">Loading your assigned tasks...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
          <CheckSquare className="mx-auto h-7 w-7 text-zinc-300" />
          <p className="mt-2 text-sm font-semibold text-zinc-800">No matching assigned tasks</p>
          <p className="mt-1 text-xs text-zinc-500">
            Open a project board to pick up tasks or adjust your active filters.
          </p>
          <Link
            href="/projects"
            className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            Browse Projects
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map(
            (group) =>
              group.items.length > 0 && (
                <section
                  key={group.key}
                  className="overflow-hidden rounded-xl border border-zinc-200 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5">
                    <h2
                      className={`text-xs font-semibold ${
                        group.urgentTone ? 'text-red-700' : 'text-zinc-800'
                      }`}
                    >
                      {group.title}
                    </h2>
                    <span className="font-mono-tabular text-xs text-zinc-500">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="divide-y divide-zinc-100">
                    {group.items.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openTaskDrawer(t.id)}
                        className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-zinc-50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                            <span className="font-mono-tabular font-semibold text-zinc-700">
                              {t.taskKey}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{t.projectName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{t.status.replace('_', ' ')}</span>
                            {t.subtaskCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  {t.completedSubtaskCount}/{t.subtaskCount} subtasks
                                </span>
                              </>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-sm font-medium text-zinc-900">
                            {t.title}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-4">
                          {t.dueDate && (
                            <span
                              className={`font-mono-tabular inline-flex items-center gap-1 text-xs ${
                                group.urgentTone ? 'font-semibold text-red-700' : 'text-zinc-500'
                              }`}
                            >
                              <Calendar className="h-3.5 w-3.5" />
                              {t.dueDate}
                            </span>
                          )}
                          <PriorityIndicator priority={t.priority} />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )
          )}
        </div>
      )}
    </div>
  );
}

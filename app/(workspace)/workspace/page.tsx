'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FolderKanban,
  Plus,
} from 'lucide-react';
import { CreateProjectDialog } from '@/components/dialogs/CreateProjectDialog';
import { formatActivityAction } from '@/components/tasks/TaskDetailsDrawer';
import { PriorityIndicator } from '@/components/ui/PriorityIndicator';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useCurrentUser, useWorkspaces } from '@/features/auth/queries';
import { useProjects, useWorkspaceActivity } from '@/features/projects/queries';
import { useTasks } from '@/features/tasks/queries';
import { useUiStore } from '@/store/ui-store';

export default function WorkspaceOverviewPage() {
  const { data: me } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(me));
  const activeWorkspaceId = useUiStore((s) => s.activeWorkspaceId);
  const openTaskDrawer = useUiStore((s) => s.openTaskDrawer);

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const wsId = activeWorkspace?.id || null;

  const { data: projects = [], isLoading: projectsLoading } = useProjects(wsId);
  const { data: allTasks = [] } = useTasks({ workspaceId: wsId });
  const { data: activity = [] } = useWorkspaceActivity(wsId);

  const [createProjOpen, setCreateProjOpen] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const myTasks = allTasks.filter((t) => t.assignees.some((a) => a.id === me?.id));
  const activeMyTasks = myTasks.filter((t) => t.status !== 'DONE');
  const overdueTasks = allTasks.filter(
    (t) => Boolean(t.dueDate) && t.dueDate! < today && t.status !== 'DONE'
  );
  const upcomingTasks = allTasks
    .filter((t) => Boolean(t.dueDate) && t.dueDate! >= today && t.status !== 'DONE')
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
  const completedCount = allTasks.filter((t) => t.status === 'DONE').length;

  const canCreateProject =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <p className="font-mono-tabular text-[11px] font-medium text-zinc-500">
            Workspace Overview · {activeWorkspace?.role || 'MEMBER'}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-zinc-900">
            {activeWorkspace?.name || 'Workspace'}
          </h1>
          {activeWorkspace?.description && (
            <p className="mt-1 text-xs text-zinc-600">{activeWorkspace.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/my-tasks"
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            View My Tasks
          </Link>
          {canCreateProject && wsId && (
            <button
              type="button"
              onClick={() => setCreateProjOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Real Workspace Summary Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Active Projects</p>
          <p className="font-mono-tabular mt-1.5 text-2xl font-bold text-zinc-900">
            {projects.length}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            {activeWorkspace?.memberCount || 0} workspace members
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Assigned To Me</p>
          <p className="font-mono-tabular mt-1.5 text-2xl font-bold text-zinc-900">
            {activeMyTasks.length}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            {myTasks.length - activeMyTasks.length} completed
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Overdue Tasks</p>
          <p
            className={`font-mono-tabular mt-1.5 text-2xl font-bold ${
              overdueTasks.length > 0 ? 'text-red-700' : 'text-zinc-900'
            }`}
          >
            {overdueTasks.length}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Across active boards</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Completed Tasks</p>
          <p className="font-mono-tabular mt-1.5 text-2xl font-bold text-emerald-700">
            {completedCount}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            {allTasks.length > 0
              ? `${Math.round((completedCount / allTasks.length) * 100)}% overall completion`
              : 'No tasks yet'}
          </p>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Active Projects + Assigned Tasks */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-zinc-900">Active Projects</h2>
              </div>
              <Link
                href="/projects"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
              >
                <span>All projects</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {projectsLoading ? (
              <p className="py-6 text-xs text-zinc-500">Loading projects...</p>
            ) : projects.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs font-medium text-zinc-700">No active projects yet</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Create a project to organize boards, tasks, and sprints.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {projects.map((proj) => {
                  const pct =
                    proj.taskCounts.total > 0
                      ? Math.round((proj.taskCounts.done / proj.taskCounts.total) * 100)
                      : 0;
                  return (
                    <Link
                      key={proj.id}
                      href={`/projects/${proj.id}`}
                      className="group rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 transition-colors hover:border-blue-400 hover:bg-white"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[11px] font-semibold text-blue-700">
                          {proj.projectKey}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {proj.visibility} · {proj.memberCount} members
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-zinc-900 group-hover:text-blue-700">
                        {proj.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs text-zinc-600">
                        {proj.description || 'No project description provided.'}
                      </p>

                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-zinc-500">
                          <span>
                            {proj.taskCounts.done}/{proj.taskCounts.total} tasks done
                          </span>
                          <span className="font-mono-tabular font-medium text-zinc-700">
                            {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                          <div
                            className="h-full bg-blue-600 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* My Assigned Queue */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-zinc-700" />
                <h2 className="text-sm font-semibold text-zinc-900">Your Active Task Queue</h2>
              </div>
              <Link
                href="/my-tasks"
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Open My Tasks
              </Link>
            </div>

            {activeMyTasks.length === 0 ? (
              <p className="py-6 text-xs text-zinc-500">
                You have no open tasks assigned in this workspace.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-zinc-100">
                {activeMyTasks.slice(0, 8).map((task) => {
                  const isOverdue = Boolean(task.dueDate && task.dueDate < today);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => openTaskDrawer(task.id)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-zinc-50 px-2 rounded-md"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                          <span className="font-mono-tabular font-semibold">{task.taskKey}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{task.projectName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.status.replace('_', ' ')}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-medium text-zinc-900">
                          {task.title}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {task.dueDate && (
                          <span
                            className={`font-mono-tabular text-[11px] ${
                              isOverdue ? 'font-semibold text-red-700' : 'text-zinc-500'
                            }`}
                          >
                            {task.dueDate}
                          </span>
                        )}
                        <PriorityIndicator priority={task.priority} compact />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Deadlines & Real Workspace Activity */}
        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
              <Calendar className="h-4 w-4 text-zinc-700" />
              <h2 className="text-sm font-semibold text-zinc-900">Upcoming & Overdue Deadlines</h2>
            </div>

            {overdueTasks.length === 0 && upcomingTasks.length === 0 ? (
              <p className="py-5 text-xs text-zinc-500">No upcoming due dates scheduled.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {overdueTasks.slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openTaskDrawer(t.id)}
                    className="flex w-full items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50/50 p-2.5 text-left hover:bg-red-50"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-red-700">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span className="font-mono-tabular">{t.taskKey}</span>
                        <span>· Overdue</span>
                      </p>
                      <p className="mt-0.5 truncate text-xs font-medium text-zinc-900">{t.title}</p>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-[11px] text-red-700">
                      {t.dueDate?.slice(5)}
                    </span>
                  </button>
                ))}

                {upcomingTasks.slice(0, 5).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openTaskDrawer(t.id)}
                    className="flex w-full items-start justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5 text-left hover:bg-zinc-100/70"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-[11px] font-medium text-zinc-500">
                        {t.taskKey}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-medium text-zinc-900">{t.title}</p>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-[11px] text-zinc-600">
                      {t.dueDate?.slice(5)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="border-b border-zinc-100 pb-3 text-sm font-semibold text-zinc-900">
              Recent Activity
            </h2>
            {activity.length === 0 ? (
              <p className="py-5 text-xs text-zinc-500">No recorded workspace activity yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {activity.slice(0, 10).map((act) => (
                  <div key={act.id} className="flex items-start gap-2.5 text-xs">
                    <UserAvatar name={act.actorName} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="leading-snug text-zinc-700">
                        <span className="font-semibold text-zinc-900">{act.actorName}</span>{' '}
                        <span>{formatActivityAction(act.action, act.metadata)}</span>
                      </p>
                      <p className="font-mono-tabular mt-0.5 text-[10px] text-zinc-400">
                        {new Date(act.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {wsId && (
        <CreateProjectDialog
          open={createProjOpen}
          workspaceId={wsId}
          onClose={() => setCreateProjOpen(false)}
        />
      )}
    </div>
  );
}

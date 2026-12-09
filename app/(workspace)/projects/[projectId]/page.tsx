'use client';

import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Box,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Columns3,
  LayoutList,
  Plus,
  Settings,
} from 'lucide-react';
import { KanbanBoard } from '@/components/board/KanbanBoard';
import { CreateTaskDialog } from '@/components/dialogs/CreateTaskDialog';
import { SpatialProject3D } from '@/components/projects/SpatialProject3D';
import { formatActivityAction } from '@/components/tasks/TaskDetailsDrawer';
import { PriorityIndicator } from '@/components/ui/PriorityIndicator';
import { UserAvatar } from '@/components/ui/UserAvatar';
import {
  useCurrentUser,
  useWorkspaceLabels,
  useWorkspaceMembers,
  useWorkspaces,
} from '@/features/auth/queries';
import { useProjectActivity, useProjectDetails } from '@/features/projects/queries';
import { useTasks } from '@/features/tasks/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { ProjectStatus, ProjectVisibility } from '@/types/domain';

type ProjectTab = 'board' | 'list' | 'calendar' | 'spatial' | 'overview' | 'activity';

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const { data: me } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(me));
  const openTaskDrawer = useUiStore((s) => s.openTaskDrawer);
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);
  const pushToast = useUiStore((s) => s.pushToast);

  const { data: details, isLoading, isError, error } = useProjectDetails(projectId);
  const project = details?.project;
  const board = details?.boards?.[0] || null;
  const columns = board?.columns || [];

  useEffect(() => {
    if (project?.workspaceId) {
      setActiveWorkspaceId(project.workspaceId);
    }
  }, [project?.workspaceId, setActiveWorkspaceId]);

  useEffect(() => {
    const deepTaskId = searchParams.get('task');
    if (deepTaskId) {
      openTaskDrawer(deepTaskId);
    }
  }, [searchParams, openTaskDrawer]);

  const { data: tasks = [] } = useTasks({
    workspaceId: project?.workspaceId || null,
    projectId,
  });
  const { data: members = [] } = useWorkspaceMembers(project?.workspaceId || null);
  const { data: labels = [] } = useWorkspaceLabels(project?.workspaceId || null);
  const { data: activity = [] } = useProjectActivity(projectId);

  const [tab, setTab] = useState<ProjectTab>('board');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [defaultColId, setDefaultColId] = useState<string | undefined>(undefined);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Project Settings Draft
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStatus, setEditStatus] = useState<ProjectStatus>('ACTIVE');
  const [editVisibility, setEditVisibility] = useState<ProjectVisibility>('WORKSPACE');

  // Calendar Month State
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const wsRole =
    workspaces.find((w) => w.id === project?.workspaceId)?.role || 'VIEWER';
  const canEdit = wsRole !== 'VIEWER';
  const canAdminProject = wsRole === 'OWNER' || wsRole === 'ADMIN';

  const updateProjectMutation = useMutation({
    mutationFn: async () => {
      return apiFetch(`/api/v1/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          description: editDesc,
          status: editStatus,
          visibility: editVisibility,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      if (project) {
        queryClient.invalidateQueries({ queryKey: ['projects', project.workspaceId] });
      }
      setSettingsOpen(false);
      pushToast({ variant: 'success', title: 'Project updated' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to save project settings.',
      });
    },
  });

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateStr: `${year}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [calMonth]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl py-12 text-xs text-zinc-500">
        Loading project workspace...
      </div>
    );
  }

  if (isError || !project) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-zinc-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-zinc-900">Unable to load project</p>
        <p className="mt-1 text-xs text-zinc-500">
          {error instanceof Error
            ? error.message
            : 'Project not found or you do not have access.'}
        </p>
        <Link
          href="/projects"
          className="mt-4 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white"
        >
          Back to Projects
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-5">
      {/* Project Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Link href="/projects" className="hover:text-zinc-900">
              Projects
            </Link>
            <span>/</span>
            <span className="font-mono-tabular font-semibold text-blue-700">
              {project.projectKey}
            </span>
            <span>·</span>
            <span>{project.status}</span>
            <span>·</span>
            <span>{project.visibility}</span>
          </div>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-zinc-900">
            {project.name}
          </h1>
          {project.description && (
            <p className="mt-1 max-w-2xl text-xs text-zinc-600">{project.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canEdit && board && (
            <button
              type="button"
              onClick={() => {
                setDefaultColId(columns[0]?.id);
                setCreateTaskOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Task</span>
            </button>
          )}

          {canAdminProject && (
            <button
              type="button"
              onClick={() => {
                setEditName(project.name);
                setEditDesc(project.description || '');
                setEditStatus(project.status);
                setEditVisibility(project.visibility);
                setSettingsOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Project Settings Drawer */}
      {settingsOpen && canAdminProject && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProjectMutation.mutate();
          }}
          className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
            <h2 className="text-sm font-semibold text-zinc-900">Project Configuration</h2>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="text-xs text-zinc-500 hover:text-zinc-900"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Project Name</label>
              <input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900"
              >
                <option value="ACTIVE">Active</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">Visibility</label>
              <select
                value={editVisibility}
                onChange={(e) => setEditVisibility(e.target.value as ProjectVisibility)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900"
              >
                <option value="WORKSPACE">Workspace</option>
                <option value="PRIVATE">Private</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700">Description</label>
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 p-2.5 text-xs text-zinc-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={updateProjectMutation.isPending}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              Save Project Settings
            </button>
          </div>
        </form>
      )}

      {/* Multi-View Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200 pb-2">
        {(
          [
            { id: 'board', label: 'Board', icon: Columns3 },
            { id: 'list', label: 'List', icon: LayoutList },
            { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
            { id: 'spatial', label: '3D Spatial', icon: Box },
            { id: 'overview', label: 'Overview', icon: Settings },
            { id: 'activity', label: 'Activity', icon: Activity },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active View Content */}
      {tab === 'board' && board && (
        <KanbanBoard
          workspaceId={project.workspaceId}
          projectId={project.id}
          boardId={board.id}
          columns={columns}
          tasks={tasks}
          members={members}
          labels={labels}
          canEdit={canEdit}
          onOpenCreateTask={(colId) => {
            setDefaultColId(colId || columns[0]?.id);
            setCreateTaskOpen(true);
          }}
        />
      )}

      {tab === 'list' && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assignees</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3 text-right">Subtasks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {tasks.map((t) => {
                const colName = columns.find((c) => c.id === t.columnId)?.name || t.status;
                return (
                  <tr
                    key={t.id}
                    onClick={() => openTaskDrawer(t.id)}
                    className="cursor-pointer hover:bg-zinc-50"
                  >
                    <td className="font-mono-tabular px-4 py-3 font-semibold text-zinc-600">
                      {t.taskKey}
                    </td>
                    <td className="px-4 py-3 font-medium text-zinc-900">{t.title}</td>
                    <td className="px-4 py-3 text-zinc-600">{colName}</td>
                    <td className="px-4 py-3">
                      <PriorityIndicator priority={t.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center -space-x-1">
                        {t.assignees.map((a) => (
                          <UserAvatar key={a.id} name={a.fullName} size="xs" />
                        ))}
                        {t.assignees.length === 0 && (
                          <span className="text-zinc-400">Unassigned</span>
                        )}
                      </div>
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-zinc-600">
                      {t.dueDate || '—'}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right text-zinc-600">
                      {t.subtaskCount > 0
                        ? `${t.completedSubtaskCount}/${t.subtaskCount}`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
              {tasks.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                    No tasks in this project yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">
              {calMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                }
                aria-label="Previous month"
                className="rounded-md border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                }
                aria-label="Next month"
                className="rounded-md border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-zinc-200 bg-zinc-200">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div
                key={d}
                className="bg-zinc-50 px-2 py-1.5 text-[11px] font-semibold text-zinc-500"
              >
                {d}
              </div>
            ))}
            {calendarDays.map((cell, idx) => {
              const dayTasks = cell.dateStr
                ? tasks.filter((t) => t.dueDate === cell.dateStr)
                : [];
              return (
                <div
                  key={idx}
                  className="min-h-[92px] bg-white p-1.5 text-[11px]"
                >
                  {cell.dayNum && (
                    <>
                      <span className="font-mono-tabular font-semibold text-zinc-500">
                        {cell.dayNum}
                      </span>
                      <div className="mt-1 space-y-1">
                        {dayTasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => openTaskDrawer(t.id)}
                            className="block w-full truncate rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-left text-[10px] font-medium text-blue-800 hover:bg-blue-100"
                          >
                            {t.taskKey} {t.title}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'spatial' && (
        <SpatialProject3D
          projectName={project.name}
          columns={columns}
          tasks={tasks}
          onSelectTask={(taskId) => openTaskDrawer(taskId)}
        />
      )}

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-8 space-y-4">
            <h2 className="text-sm font-semibold text-zinc-900">Task Distribution by Stage</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Backlog', count: project.taskCounts.backlog },
                { label: 'To Do', count: project.taskCounts.todo },
                { label: 'In Progress', count: project.taskCounts.inProgress },
                { label: 'In Review', count: project.taskCounts.inReview },
                { label: 'Done', count: project.taskCounts.done },
              ].map((s) => (
                <div key={s.label} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                  <p className="text-[11px] text-zinc-500">{s.label}</p>
                  <p className="font-mono-tabular mt-1 text-xl font-bold text-zinc-900">
                    {s.count}
                  </p>
                </div>
              ))}
            </div>
            <div className="border-t border-zinc-100 pt-4 text-xs text-zinc-600 space-y-1">
              <p>Start Date: {project.startDate || 'Not set'}</p>
              <p>Target Due Date: {project.dueDate || 'Not set'}</p>
              <p>Overdue Open Tasks: {project.taskCounts.overdue}</p>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-4">
            <h2 className="text-sm font-semibold text-zinc-900">
              Project Contributors ({details?.members.length || 0})
            </h2>
            <div className="mt-3 space-y-2.5">
              {details?.members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar name={m.fullName} size="xs" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-900">{m.fullName}</p>
                      <p className="truncate text-[11px] text-zinc-500">{m.jobTitle || m.email}</p>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[10px] text-zinc-500">{m.role}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="border-b border-zinc-100 pb-3 text-sm font-semibold text-zinc-900">
            Project Activity Log ({activity.length})
          </h2>
          {activity.length === 0 ? (
            <p className="py-6 text-xs text-zinc-500">No project events recorded yet.</p>
          ) : (
            <div className="mt-3 divide-y divide-zinc-100">
              {activity.map((act) => (
                <div key={act.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <UserAvatar name={act.actorName} size="xs" />
                    <div>
                      <p className="text-zinc-700">
                        <span className="font-semibold text-zinc-900">{act.actorName}</span>{' '}
                        <span>{formatActivityAction(act.action, act.metadata)}</span>
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-[11px] text-zinc-400">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {board && (
        <CreateTaskDialog
          open={createTaskOpen}
          workspaceId={project.workspaceId}
          projectId={project.id}
          boardId={board.id}
          columns={columns}
          defaultColumnId={defaultColId}
          onClose={() => setCreateTaskOpen(false)}
        />
      )}
    </div>
  );
}

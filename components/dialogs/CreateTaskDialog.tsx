'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useWorkspaceLabels, useWorkspaceMembers } from '@/features/auth/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { BoardColumnItem, TaskItem, TaskPriority } from '@/types/domain';

export function CreateTaskDialog({
  open,
  workspaceId,
  projectId,
  boardId,
  columns,
  defaultColumnId,
  onClose,
}: {
  open: boolean;
  workspaceId: string;
  projectId: string;
  boardId: string;
  columns: BoardColumnItem[];
  defaultColumnId?: string;
  onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [columnId, setColumnId] = useState(defaultColumnId || columns[0]?.id || '');
  const [dueDate, setDueDate] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [labelIds, setLabelIds] = useState<string[]>([]);

  const { data: members = [] } = useWorkspaceMembers(workspaceId);
  const { data: labels = [] } = useWorkspaceLabels(workspaceId);
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const activeColumnId =
    columns.some((c) => c.id === columnId) ? columnId : defaultColumnId || columns[0]?.id || '';

  const mutation = useMutation({
    mutationFn: async () => {
      return apiFetch<{ task: TaskItem }>('/api/v1/tasks', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          projectId,
          boardId,
          columnId: activeColumnId,
          title,
          description,
          priority,
          dueDate: dueDate || null,
          assigneeIds,
          labelIds,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      pushToast({ variant: 'success', title: 'Task created' });
      setTitle('');
      setDescription('');
      setDueDate('');
      setAssigneeIds([]);
      setLabelIds([]);
      onClose();
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Unable to create task',
        description: err instanceof Error ? err.message : 'Check fields and retry.',
      });
    },
  });

  if (!open) return null;

  const toggleItem = (list: string[], id: string, setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-task-title"
        className="w-full max-w-xl rounded-xl border border-zinc-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h2 id="create-task-title" className="text-base font-semibold text-zinc-900">
            New Task
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="mt-4 space-y-4"
        >
          <div>
            <label htmlFor="task-title" className="block text-xs font-medium text-zinc-700">
              Task Title
            </label>
            <input
              id="task-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Enforce rate-limiting on invitation endpoint"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="task-desc" className="block text-xs font-medium text-zinc-700">
              Description
            </label>
            <textarea
              id="task-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Acceptance criteria, implementation notes, or links..."
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="task-col" className="block text-xs font-medium text-zinc-700">
                Column
              </label>
              <select
                id="task-col"
                value={activeColumnId}
                onChange={(e) => setColumnId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                {columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-prio" className="block text-xs font-medium text-zinc-700">
                Priority
              </label>
              <select
                id="task-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor="task-due" className="block text-xs font-medium text-zinc-700">
                Due Date
              </label>
              <input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-700">Assignees</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {members.map((m) => {
                const selected = assigneeIds.includes(m.userId);
                return (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => toggleItem(assigneeIds, m.userId, setAssigneeIds)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {m.user.fullName}
                  </button>
                );
              })}
            </div>
          </div>

          {labels.length > 0 && (
            <div>
              <span className="block text-xs font-medium text-zinc-700">Labels</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {labels.map((lbl) => {
                  const selected = labelIds.includes(lbl.id);
                  return (
                    <button
                      key={lbl.id}
                      type="button"
                      onClick={() => toggleItem(labelIds, lbl.id, setLabelIds)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-xs"
                        style={{ backgroundColor: lbl.color }}
                        aria-hidden="true"
                      />
                      {lbl.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || !title.trim() || !activeColumnId}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AtSign,
  Calendar,
  Check,
  CheckSquare,
  Download,
  FileText,
  Link2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCurrentUser, useWorkspaceLabels, useWorkspaceMembers } from '@/features/auth/queries';
import { useProjectDetails } from '@/features/projects/queries';
import { useTaskDetails } from '@/features/tasks/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { TaskPriority } from '@/types/domain';
import { PriorityIndicator } from '@/components/ui/PriorityIndicator';
import { UserAvatar } from '@/components/ui/UserAvatar';

export function TaskDetailsDrawer({
  taskId,
  onClose,
  inline = false,
}: {
  taskId: string;
  onClose: () => void;
  inline?: boolean;
}) {
  const { data: me } = useCurrentUser();
  const { data, isLoading, isError, error } = useTaskDetails(taskId);
  const task = data?.task;
  const { data: members = [] } = useWorkspaceMembers(task?.workspaceId || null);
  const { data: labels = [] } = useWorkspaceLabels(task?.workspaceId || null);
  const { data: projectDetails } = useProjectDetails(task?.projectId || null);

  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [commentDraft, setCommentDraft] = useState('');
  const [mentionIds, setMentionIds] = useState<string[]>([]);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const myRole = members.find((m) => m.userId === me?.id)?.role || 'VIEWER';
  const canEdit = myRole !== 'VIEWER';

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['task', taskId] });
    if (task) {
      queryClient.invalidateQueries({ queryKey: ['tasks', task.workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['project', task.projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects', task.workspaceId] });
    }
  };

  const updateTaskMutation = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      return apiFetch(`/api/v1/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },
    onSuccess: () => {
      invalidateAll();
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Failed to update task',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  const updateAssigneesMutation = useMutation({
    mutationFn: async (assigneeIds: string[]) => {
      return apiFetch(`/api/v1/tasks/${taskId}/assignees`, {
        method: 'PATCH',
        body: JSON.stringify({ assigneeIds }),
      });
    },
    onSuccess: () => invalidateAll(),
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Assignee update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  const addSubtaskMutation = useMutation({
    mutationFn: async (title: string) => {
      return apiFetch(`/api/v1/tasks/${taskId}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
    },
    onSuccess: () => {
      setNewSubtaskTitle('');
      invalidateAll();
    },
  });

  const toggleSubtaskMutation = useMutation({
    mutationFn: async (vars: { id: string; isCompleted: boolean }) => {
      return apiFetch(`/api/v1/subtasks/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted: vars.isCompleted }),
      });
    },
    onSuccess: () => invalidateAll(),
  });

  const deleteSubtaskMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiFetch(`/api/v1/subtasks/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => invalidateAll(),
  });

  const addCommentMutation = useMutation({
    mutationFn: async () => {
      return apiFetch(`/api/v1/tasks/${taskId}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: commentDraft,
          mentionUserIds: mentionIds,
          clientRequestId: `${taskId}-${Date.now()}`,
        }),
      });
    },
    onSuccess: () => {
      setCommentDraft('');
      setMentionIds([]);
      invalidateAll();
      pushToast({ variant: 'success', title: 'Comment posted' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Comment failed',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    },
  });

  const editCommentMutation = useMutation({
    mutationFn: async (vars: { id: string; body: string }) => {
      return apiFetch(`/api/v1/comments/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: vars.body }),
      });
    },
    onSuccess: () => {
      setEditingCommentId(null);
      setEditingCommentBody('');
      invalidateAll();
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiFetch(`/api/v1/comments/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => invalidateAll(),
  });

  const uploadAttachmentMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiFetch(`/api/v1/tasks/${taskId}/attachments`, {
        method: 'POST',
        body: fd,
      });
    },
    onSuccess: () => {
      invalidateAll();
      pushToast({ variant: 'success', title: 'File attached' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Check file size and type.',
      });
    },
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiFetch(`/api/v1/attachments/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => invalidateAll(),
  });

  const deleteTaskMutation = useMutation({
    mutationFn: async () => {
      return apiFetch(`/api/v1/tasks/${taskId}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      invalidateAll();
      pushToast({ variant: 'success', title: 'Task deleted' });
      onClose();
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Unable to delete task',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    },
  });

  const boardColumns = projectDetails?.boards?.[0]?.columns || [];

  const content = (
    <div className="flex h-full flex-col bg-white">
      {isLoading ? (
        <div className="space-y-4 p-6">
          <div className="h-5 w-28 animate-pulse rounded bg-zinc-200" />
          <div className="h-7 w-3/4 animate-pulse rounded bg-zinc-200" />
          <div className="h-24 w-full animate-pulse rounded bg-zinc-100" />
        </div>
      ) : isError || !data || !task ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <p className="text-sm font-semibold text-zinc-900">Unable to load task</p>
          <p className="mt-1 text-xs text-zinc-500">
            {error instanceof Error
              ? error.message
              : 'This task may not exist or you may lack access.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Close
          </button>
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
            <div className="flex items-center gap-2.5">
              <span className="font-mono-tabular text-xs font-semibold text-zinc-500">
                {task.taskKey}
              </span>
              <span className="text-zinc-300" aria-hidden="true">
                /
              </span>
              <span className="text-xs font-medium text-zinc-600 truncate max-w-[180px]">
                {task.projectName || 'Project'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/tasks/${task.id}`;
                  navigator.clipboard?.writeText(url);
                  pushToast({ variant: 'success', title: 'Direct task link copied' });
                }}
                title="Copy direct task link"
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Copy link</span>
              </button>
              {canEdit && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete task"
                  className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              {confirmDelete && (
                <div className="flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1">
                  <span className="text-[11px] font-medium text-red-700">Delete?</span>
                  <button
                    type="button"
                    onClick={() => deleteTaskMutation.mutate()}
                    className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-700"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded px-1.5 py-0.5 text-[11px] text-zinc-600 hover:bg-white"
                  >
                    No
                  </button>
                </div>
              )}
              {!inline && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close panel"
                  className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Title & Description */}
            <div>
              {editingTitle && canEdit ? (
                <div className="space-y-2">
                  <input
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    className="w-full rounded-lg border border-blue-500 px-3 py-1.5 text-lg font-semibold text-zinc-900 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (titleDraft.trim()) {
                          updateTaskMutation.mutate({ title: titleDraft.trim() });
                        }
                        setEditingTitle(false);
                      }}
                      className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTitle(false)}
                      className="rounded-md border border-zinc-200 px-3 py-1 text-xs text-zinc-600"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <h2
                  onClick={() => {
                    if (!canEdit) return;
                    setTitleDraft(task.title);
                    setEditingTitle(true);
                  }}
                  className={`text-lg font-semibold leading-snug text-zinc-900 ${
                    canEdit ? 'cursor-pointer hover:text-blue-700' : ''
                  }`}
                >
                  {task.title}
                </h2>
              )}

              <div className="mt-3">
                {editingDesc && canEdit ? (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={descDraft}
                      onChange={(e) => setDescDraft(e.target.value)}
                      className="w-full rounded-lg border border-blue-500 p-3 text-sm text-zinc-800 focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          updateTaskMutation.mutate({ description: descDraft });
                          setEditingDesc(false);
                        }}
                        className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        Save Description
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingDesc(false)}
                        className="rounded-md border border-zinc-200 px-3 py-1 text-xs text-zinc-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => {
                      if (!canEdit) return;
                      setDescDraft(task.description || '');
                      setEditingDesc(true);
                    }}
                    className={`rounded-lg border border-zinc-200 bg-zinc-50/60 p-3 text-sm leading-relaxed text-zinc-700 ${
                      canEdit ? 'cursor-pointer hover:border-zinc-300' : ''
                    }`}
                  >
                    {task.description || (
                      <span className="text-zinc-400">Add a task description...</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Structured Properties Grid */}
            <div className="grid grid-cols-1 gap-4 border-y border-zinc-100 py-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-500">Column / Status</label>
                <select
                  disabled={!canEdit}
                  value={task.columnId}
                  onChange={(e) => updateTaskMutation.mutate({ columnId: e.target.value })}
                  className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 disabled:bg-zinc-50"
                >
                  {boardColumns.length > 0 ? (
                    boardColumns.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))
                  ) : (
                    <option value={task.columnId}>{task.status}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500">Priority</label>
                <div className="mt-1 flex items-center gap-2">
                  <PriorityIndicator priority={task.priority} />
                  {canEdit && (
                    <select
                      aria-label="Change task priority"
                      value={task.priority}
                      onChange={(e) =>
                        updateTaskMutation.mutate({ priority: e.target.value as TaskPriority })
                      }
                      className="flex-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-800"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500">Due Date</label>
                <div className="mt-1 flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={task.dueDate || ''}
                    onChange={(e) =>
                      updateTaskMutation.mutate({ dueDate: e.target.value || null })
                    }
                    className="font-mono-tabular flex-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-800 disabled:bg-zinc-50"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-zinc-500">Reporter</span>
                <div className="mt-1.5 flex items-center gap-2 text-xs text-zinc-800">
                  <UserAvatar name={task.reporterName || 'Reporter'} size="xs" />
                  <span>{task.reporterName || 'Workspace Member'}</span>
                </div>
              </div>

              <div className="sm:col-span-2">
                <span className="block text-xs font-medium text-zinc-500">Assignees</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const assigned = task.assignees.some((a) => a.id === m.userId);
                    return (
                      <button
                        key={m.userId}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => {
                          const current = task.assignees.map((a) => a.id);
                          const next = assigned
                            ? current.filter((id) => id !== m.userId)
                            : [...current, m.userId];
                          updateAssigneesMutation.mutate(next);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                          assigned
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                        } disabled:opacity-60`}
                      >
                        <UserAvatar name={m.user.fullName} size="xs" />
                        <span>{m.user.fullName}</span>
                        {assigned && <Check className="h-3 w-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {labels.length > 0 && (
                <div className="sm:col-span-2">
                  <span className="block text-xs font-medium text-zinc-500">Labels</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {labels.map((lbl) => {
                      const active = task.labels.some((l) => l.id === lbl.id);
                      return (
                        <button
                          key={lbl.id}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => {
                            const current = task.labels.map((l) => l.id);
                            const next = active
                              ? current.filter((id) => id !== lbl.id)
                              : [...current, lbl.id];
                            updateTaskMutation.mutate({ labelIds: next });
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
                            active
                              ? 'border-zinc-900 bg-zinc-900 text-white'
                              : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-xs"
                            style={{ backgroundColor: lbl.color }}
                          />
                          <span>{lbl.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Subtasks */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-800">
                  Subtasks ({data.subtasks.filter((s) => s.isCompleted).length}/{data.subtasks.length})
                </h3>
              </div>
              <div className="mt-2 space-y-1.5">
                {data.subtasks.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        toggleSubtaskMutation.mutate({
                          id: st.id,
                          isCompleted: !st.isCompleted,
                        })
                      }
                      className="flex flex-1 items-center gap-2 text-left text-xs"
                    >
                      {st.isCompleted ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-blue-600" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-zinc-400" />
                      )}
                      <span
                        className={
                          st.isCompleted ? 'line-through text-zinc-400' : 'text-zinc-800'
                        }
                      >
                        {st.title}
                      </span>
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => deleteSubtaskMutation.mutate(st.id)}
                        aria-label="Remove subtask"
                        className="rounded p-1 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {canEdit && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newSubtaskTitle.trim()) {
                        addSubtaskMutation.mutate(newSubtaskTitle.trim());
                      }
                    }}
                    className="flex gap-2 pt-1"
                  >
                    <input
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      placeholder="Add checklist item..."
                      className="flex-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-800 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!newSubtaskTitle.trim() || addSubtaskMutation.isPending}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Attachments */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                  <Paperclip className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Attachments ({data.attachments.length})</span>
                </h3>
                {canEdit && (
                  <label className="cursor-pointer rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                    <span>{uploadAttachmentMutation.isPending ? 'Uploading...' : 'Attach file'}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadAttachmentMutation.mutate(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              {data.attachments.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {data.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-zinc-400" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-zinc-800">{att.fileName}</p>
                          <p className="text-[11px] text-zinc-500">
                            {(att.fileSize / 1024).toFixed(1)} KB · Uploaded by {att.uploaderName}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <a
                          href={att.downloadUrl}
                          download={att.fileName}
                          className="rounded p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-blue-700"
                          title="Download via signed URL"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => deleteAttachmentMutation.mutate(att.id)}
                            className="rounded p-1.5 text-zinc-400 hover:text-red-600"
                            title="Delete attachment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Comments & Mentions */}
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                <MessageSquare className="h-3.5 w-3.5 text-zinc-500" />
                <span>Comments ({data.comments.length})</span>
              </h3>

              <div className="mt-3 space-y-3">
                {data.comments.map((c) => {
                  const isMine = c.authorId === me?.id;
                  return (
                    <div
                      key={c.id}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <UserAvatar name={c.author.fullName} size="xs" />
                          <span className="text-xs font-semibold text-zinc-900">
                            {c.author.fullName}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-zinc-400">
                            {new Date(c.createdAt).toLocaleString()}
                          </span>
                          {c.isEdited && (
                            <span className="text-[11px] text-zinc-400">· edited</span>
                          )}
                        </div>
                        {isMine && canEdit && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentId(c.id);
                                setEditingCommentBody(c.body);
                              }}
                              className="text-[11px] text-zinc-500 hover:text-zinc-900"
                            >
                              Edit
                            </button>
                            <span className="text-zinc-300">·</span>
                            <button
                              type="button"
                              onClick={() => deleteCommentMutation.mutate(c.id)}
                              className="text-[11px] text-zinc-500 hover:text-red-600"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>

                      {editingCommentId === c.id ? (
                        <div className="mt-2 space-y-2">
                          <textarea
                            rows={2}
                            value={editingCommentBody}
                            onChange={(e) => setEditingCommentBody(e.target.value)}
                            className="w-full rounded-md border border-blue-500 bg-white p-2 text-xs text-zinc-800 focus:outline-none"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                editCommentMutation.mutate({
                                  id: c.id,
                                  body: editingCommentBody,
                                })
                              }
                              className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCommentId(null)}
                              className="rounded border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-600"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-zinc-700">
                          {c.body}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {canEdit && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (commentDraft.trim()) {
                      addCommentMutation.mutate();
                    }
                  }}
                  className="mt-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <AtSign className="h-3 w-3" /> Mention:
                    </span>
                    {members
                      .filter((m) => m.userId !== me?.id)
                      .map((m) => (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() => {
                            setCommentDraft((prev) => `${prev}${prev ? ' ' : ''}@${m.user.fullName} `);
                            if (!mentionIds.includes(m.userId)) {
                              setMentionIds([...mentionIds, m.userId]);
                            }
                          }}
                          className="rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-50"
                        >
                          @{m.user.fullName}
                        </button>
                      ))}
                  </div>
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="Write a comment or @mention a teammate..."
                      className="flex-1 rounded-lg border border-zinc-300 bg-white p-2.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!commentDraft.trim() || addCommentMutation.isPending}
                      className="self-end inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Post</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Activity Timeline */}
            <div className="border-t border-zinc-100 pt-4">
              <h3 className="text-xs font-semibold text-zinc-800">Activity Timeline</h3>
              <div className="mt-2 space-y-2">
                {data.activity.map((act) => (
                  <div key={act.id} className="flex items-start justify-between gap-3 text-xs">
                    <div className="text-zinc-600">
                      <span className="font-medium text-zinc-900">{act.actorName}</span>{' '}
                      <span>{formatActivityAction(act.action, act.metadata)}</span>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-[11px] text-zinc-400">
                      {new Date(act.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (inline) {
    return (
      <div className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        className="relative z-10 h-full w-full max-w-2xl border-l border-zinc-200 bg-white shadow-2xl"
      >
        {content}
      </aside>
    </div>
  );
}

export function formatActivityAction(action: string, metadata: Record<string, unknown>): string {
  switch (action) {
    case 'TASK_CREATED':
      return `created ${metadata.taskKey || 'task'}`;
    case 'TASK_MOVED':
      return `moved ${metadata.taskKey || 'task'} from ${metadata.from || 'column'} to ${metadata.to || 'column'}`;
    case 'TASK_UPDATED':
      return `updated ${metadata.taskKey || 'task'}`;
    case 'TASK_ASSIGNED':
      return `updated assignees on ${metadata.taskKey || 'task'}`;
    case 'PRIORITY_CHANGED':
      return `changed priority from ${metadata.from} to ${metadata.to}`;
    case 'COMMENT_ADDED':
      return `commented on ${metadata.taskKey || 'task'}`;
    case 'ATTACHMENT_ADDED':
      return `attached ${metadata.fileName || 'a file'}`;
    case 'PROJECT_CREATED':
      return `created project ${metadata.name || ''}`;
    case 'PROJECT_UPDATED':
      return `updated project settings`;
    case 'PROJECT_ARCHIVED':
      return `archived project`;
    case 'MEMBER_INVITED':
      return `invited ${metadata.email || 'a member'} as ${metadata.role || 'MEMBER'}`;
    case 'MEMBER_JOINED':
      return `joined the workspace`;
    default:
      return action.toLowerCase().replace(/_/g, ' ');
  }
}

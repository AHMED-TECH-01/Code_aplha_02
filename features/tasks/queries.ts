'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type {
  ActivityLogItem,
  SubtaskItem,
  TaskAttachmentItem,
  TaskCommentItem,
  TaskItem,
} from '@/types/domain';

export function useTasks(params: {
  workspaceId: string | null;
  projectId?: string;
  boardId?: string;
  assigneeId?: string;
  priority?: string;
  status?: string;
  search?: string;
}) {
  return useQuery({
    queryKey: ['tasks', params.workspaceId, params.projectId || 'all', params.boardId || 'all', params.assigneeId || 'all', params.priority || 'all', params.status || 'all', params.search || ''],
    queryFn: async () => {
      const sp = new URLSearchParams();
      sp.set('workspaceId', params.workspaceId!);
      if (params.projectId) sp.set('projectId', params.projectId);
      if (params.boardId) sp.set('boardId', params.boardId);
      if (params.assigneeId) sp.set('assigneeId', params.assigneeId);
      if (params.priority) sp.set('priority', params.priority);
      if (params.status) sp.set('status', params.status);
      if (params.search) sp.set('search', params.search);
      const data = await apiFetch<{ tasks: TaskItem[] }>(`/api/v1/tasks?${sp.toString()}`);
      return data.tasks;
    },
    enabled: Boolean(params.workspaceId),
  });
}

export function useTaskDetails(taskId: string | null) {
  return useQuery({
    queryKey: ['task', taskId],
    queryFn: async () => {
      return apiFetch<{
        task: TaskItem;
        subtasks: SubtaskItem[];
        comments: TaskCommentItem[];
        attachments: TaskAttachmentItem[];
        activity: ActivityLogItem[];
      }>(`/api/v1/tasks/${taskId}`);
    },
    enabled: Boolean(taskId),
    retry: false,
  });
}

export function useMoveTaskMutation(workspaceId: string, projectId: string) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  return useMutation({
    mutationFn: async (vars: {
      taskId: string;
      targetColumnId: string;
      targetStatus?: TaskItem['status'];
      prevPosition: number | null;
      nextPosition: number | null;
      expectedVersion?: number;
    }) => {
      return apiFetch<{ task: TaskItem }>(`/api/v1/tasks/${vars.taskId}/move`, {
        method: 'PATCH',
        body: JSON.stringify({
          targetColumnId: vars.targetColumnId,
          prevPosition: vars.prevPosition,
          nextPosition: vars.nextPosition,
          expectedVersion: vars.expectedVersion,
        }),
      });
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ['tasks', workspaceId] });
      const snapshots = queryClient.getQueriesData<TaskItem[]>({
        queryKey: ['tasks', workspaceId],
      });

      const optimisticPos =
        vars.prevPosition !== null && vars.nextPosition !== null
          ? (vars.prevPosition + vars.nextPosition) / 2
          : vars.prevPosition !== null
          ? vars.prevPosition + 1024
          : vars.nextPosition !== null
          ? vars.nextPosition / 2
          : 1024;

      queryClient.setQueriesData<TaskItem[]>(
        { queryKey: ['tasks', workspaceId] },
        (old) => {
          if (!old) return old;
          return old.map((t) =>
            t.id === vars.taskId
              ? {
                  ...t,
                  columnId: vars.targetColumnId,
                  position: optimisticPos,
                  status: vars.targetStatus || t.status,
                }
              : t
          );
        }
      );

      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      pushToast({
        variant: 'error',
        title: 'Task move reverted',
        description: err instanceof Error ? err.message : 'Unable to save task order.',
      });
    },
    onSettled: (_data, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['task', vars.taskId] });
    },
  });
}

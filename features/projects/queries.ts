'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import type {
  ActivityLogItem,
  BoardColumnItem,
  BoardSummary,
  ProjectSummary,
} from '@/types/domain';

export function useProjects(workspaceId: string | null, includeArchived = false) {
  return useQuery({
    queryKey: ['projects', workspaceId, includeArchived],
    queryFn: async () => {
      const data = await apiFetch<{ projects: ProjectSummary[] }>(
        `/api/v1/projects?workspaceId=${encodeURIComponent(workspaceId!)}&includeArchived=${includeArchived}`
      );
      return data.projects;
    },
    enabled: Boolean(workspaceId),
  });
}

export function useProjectDetails(projectId: string | null) {
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => {
      return apiFetch<{
        project: ProjectSummary;
        boards: Array<BoardSummary & { columns: BoardColumnItem[] }>;
        members: Array<{
          userId: string;
          fullName: string;
          email: string;
          avatarUrl: string | null;
          jobTitle: string | null;
          role: string;
          addedAt: string;
        }>;
      }>(`/api/v1/projects/${projectId}`);
    },
    enabled: Boolean(projectId),
  });
}

export function useWorkspaceActivity(workspaceId: string | null) {
  return useQuery({
    queryKey: ['activity', workspaceId],
    queryFn: async () => {
      const data = await apiFetch<{ activity: ActivityLogItem[] }>(
        `/api/v1/workspaces/${workspaceId}/activity?limit=35`
      );
      return data.activity;
    },
    enabled: Boolean(workspaceId),
  });
}

export function useProjectActivity(projectId: string | null) {
  return useQuery({
    queryKey: ['project-activity', projectId],
    queryFn: async () => {
      const data = await apiFetch<{ activity: ActivityLogItem[] }>(
        `/api/v1/projects/${projectId}/activity?limit=50`
      );
      return data.activity;
    },
    enabled: Boolean(projectId),
  });
}

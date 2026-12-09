'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import type {
  LabelItem,
  NotificationItem,
  UserProfile,
  WorkspaceInvitationItem,
  WorkspaceMemberItem,
  WorkspaceSummary,
} from '@/types/domain';

export function useCurrentUser() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const data = await apiFetch<{ user: UserProfile }>('/api/v1/users/me');
      return data.user;
    },
    retry: false,
  });
}

export function useWorkspaces(enabled = true) {
  return useQuery({
    queryKey: ['workspaces'],
    queryFn: async () => {
      const data = await apiFetch<{ workspaces: WorkspaceSummary[] }>('/api/v1/workspaces');
      return data.workspaces;
    },
    enabled,
  });
}

export function useWorkspaceMembers(workspaceId: string | null) {
  return useQuery({
    queryKey: ['members', workspaceId],
    queryFn: async () => {
      const data = await apiFetch<{ members: WorkspaceMemberItem[] }>(
        `/api/v1/workspaces/${workspaceId}/members`
      );
      return data.members;
    },
    enabled: Boolean(workspaceId),
  });
}

export function useWorkspaceLabels(workspaceId: string | null) {
  return useQuery({
    queryKey: ['labels', workspaceId],
    queryFn: async () => {
      const data = await apiFetch<{ labels: LabelItem[] }>(
        `/api/v1/workspaces/${workspaceId}/labels`
      );
      return data.labels;
    },
    enabled: Boolean(workspaceId),
  });
}

export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      return apiFetch<{ items: NotificationItem[]; unreadCount: number }>(
        '/api/v1/notifications'
      );
    },
    enabled,
  });
}

export function usePendingInvitations(enabled = true) {
  return useQuery({
    queryKey: ['my-invitations'],
    queryFn: async () => {
      const data = await apiFetch<{ invitations: WorkspaceInvitationItem[] }>(
        '/api/v1/invitations'
      );
      return data.invitations;
    },
    enabled,
  });
}

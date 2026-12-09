'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, MailPlus, Shield, Trash2, X } from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import {
  useCurrentUser,
  usePendingInvitations,
  useWorkspaceMembers,
  useWorkspaces,
} from '@/features/auth/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { WorkspaceInvitationItem, WorkspaceRole } from '@/types/domain';

export default function MembersPage() {
  const { data: me } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(me));
  const activeWorkspaceId = useUiStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);
  const pushToast = useUiStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const wsId = activeWorkspace?.id || null;
  const canManage =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  const { data: members = [], isLoading } = useWorkspaceMembers(wsId);
  const { data: myInvitations = [] } = usePendingInvitations(Boolean(me));

  const { data: wsInvitations = [] } = useQuery({
    queryKey: ['workspace-invitations', wsId],
    queryFn: async () => {
      const data = await apiFetch<{ invitations: WorkspaceInvitationItem[] }>(
        `/api/v1/workspaces/${wsId}/invitations`
      );
      return data.invitations;
    },
    enabled: Boolean(wsId && canManage),
  });

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'MEMBER' | 'VIEWER'>('MEMBER');
  const [lastInviteToken, setLastInviteToken] = useState('');

  const invalidateMembers = () => {
    queryClient.invalidateQueries({ queryKey: ['members', wsId] });
    queryClient.invalidateQueries({ queryKey: ['workspace-invitations', wsId] });
    queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    queryClient.invalidateQueries({ queryKey: ['my-invitations'] });
  };

  const inviteMutation = useMutation({
    mutationFn: async () => {
      return apiFetch<{ invitation: WorkspaceInvitationItem; token: string }>(
        `/api/v1/workspaces/${wsId}/invitations`,
        {
          method: 'POST',
          body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
        }
      );
    },
    onSuccess: (res) => {
      setInviteEmail('');
      setLastInviteToken(res.token);
      invalidateMembers();
      pushToast({
        variant: 'success',
        title: 'Invitation sent',
        description: `Issued workspace invite for ${res.invitation.email}`,
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Unable to invite member',
        description: err instanceof Error ? err.message : 'Check email and permissions.',
      });
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async (vars: { memberId: string; role: 'ADMIN' | 'MEMBER' | 'VIEWER' }) => {
      return apiFetch(`/api/v1/workspaces/${wsId}/members/${vars.memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: vars.role }),
      });
    },
    onSuccess: () => {
      invalidateMembers();
      pushToast({ variant: 'success', title: 'Member role updated' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Role update failed',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      return apiFetch(`/api/v1/workspaces/${wsId}/members/${memberId}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      invalidateMembers();
      pushToast({ variant: 'success', title: 'Member removed from workspace' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Unable to remove member',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      return apiFetch(`/api/v1/workspaces/${wsId}/invitations/${invitationId}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      invalidateMembers();
      pushToast({ variant: 'default', title: 'Invitation revoked' });
    },
  });

  const respondMyInviteMutation = useMutation({
    mutationFn: async (vars: { id: string; action: 'accept' | 'reject' }) => {
      return apiFetch<{ workspaceId?: string }>(
        `/api/v1/invitations/${vars.id}/${vars.action}`,
        { method: 'POST' }
      );
    },
    onSuccess: (res, vars) => {
      invalidateMembers();
      if (vars.action === 'accept' && res.workspaceId) {
        setActiveWorkspaceId(res.workspaceId);
      }
      pushToast({
        variant: 'success',
        title: vars.action === 'accept' ? 'Invitation accepted' : 'Invitation declined',
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="border-b border-zinc-200 pb-4">
        <h1 className="font-display text-2xl font-bold text-zinc-900">Members & Access</h1>
        <p className="mt-1 text-xs text-zinc-500">
          Manage workspace roles, email invitations, and active team membership in{' '}
          {activeWorkspace?.name || 'workspace'}
        </p>
      </div>

      {/* My Pending Invitations */}
      {myInvitations.length > 0 && (
        <section className="rounded-xl border border-blue-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-zinc-900">
            Your Pending Workspace Invitations ({myInvitations.length})
          </h2>
          <div className="mt-3 space-y-2">
            {myInvitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
              >
                <div>
                  <p className="text-xs font-semibold text-zinc-900">
                    {inv.workspaceName || 'Workspace'}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Invited by {inv.inviterName} · Role: {inv.role}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      respondMyInviteMutation.mutate({ id: inv.id, action: 'accept' })
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      respondMyInviteMutation.mutate({ id: inv.id, action: 'reject' })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Invite Form (OWNER / ADMIN only) */}
      {canManage && wsId && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MailPlus className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-zinc-900">Invite Team Member</h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              inviteMutation.mutate();
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="min-w-[220px] flex-1">
              <label htmlFor="invite-email" className="block text-xs font-medium text-zinc-700">
                Email Address
              </label>
              <input
                id="invite-email"
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="teammate@company.com"
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="w-40">
              <label htmlFor="invite-role" className="block text-xs font-medium text-zinc-700">
                Workspace Role
              </label>
              <select
                id="invite-role"
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as 'ADMIN' | 'MEMBER' | 'VIEWER')
                }
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="ADMIN">Admin</option>
                <option value="MEMBER">Member</option>
                <option value="VIEWER">Viewer</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={inviteMutation.isPending || !inviteEmail.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {inviteMutation.isPending ? 'Sending...' : 'Send Invitation'}
            </button>
          </form>

          {lastInviteToken && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <span className="font-mono-tabular truncate">
                Invite token issued: {lastInviteToken}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(lastInviteToken);
                  pushToast({ variant: 'success', title: 'Invite token copied' });
                }}
                className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-1 text-[11px] font-medium text-emerald-800"
              >
                <Copy className="h-3 w-3" />
                <span>Copy token</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Active Workspace Members Table */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-zinc-600" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Workspace Members ({members.length})
            </h2>
          </div>
          <span className="text-[11px] text-zinc-500">Your role: {activeWorkspace?.role}</span>
        </div>

        {isLoading ? (
          <p className="p-5 text-xs text-zinc-500">Loading workspace members...</p>
        ) : (
          <div className="divide-y divide-zinc-100">
            {members.map((m) => {
              const isOwner = m.role === 'OWNER';
              const isSelf = m.userId === me?.id;
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar name={m.user.fullName} size="sm" />
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-900">
                        {m.user.fullName}{' '}
                        {isSelf && <span className="text-[11px] text-blue-600">(You)</span>}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {m.user.email}
                        {m.user.jobTitle ? ` · ${m.user.jobTitle}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {canManage && !isOwner && !isSelf ? (
                      <select
                        aria-label={`Role for ${m.user.fullName}`}
                        value={m.role}
                        onChange={(e) =>
                          updateRoleMutation.mutate({
                            memberId: m.id,
                            role: e.target.value as Exclude<WorkspaceRole, 'OWNER'>,
                          })
                        }
                        className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="MEMBER">MEMBER</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                    ) : (
                      <span className="font-mono-tabular text-xs font-semibold text-zinc-700">
                        {m.role}
                      </span>
                    )}

                    {canManage && !isOwner && !isSelf && (
                      <button
                        type="button"
                        onClick={() => removeMemberMutation.mutate(m.id)}
                        aria-label={`Remove ${m.user.fullName}`}
                        className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Issued Workspace Invitations Table (OWNER / ADMIN) */}
      {canManage && wsInvitations.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <div className="border-b border-zinc-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-900">
              Invitation History ({wsInvitations.length})
            </h2>
          </div>
          <div className="divide-y divide-zinc-100">
            {wsInvitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div>
                  <p className="font-medium text-zinc-900">{inv.email}</p>
                  <p className="text-[11px] text-zinc-500">
                    Role: {inv.role} · Invited by {inv.inviterName} · Status: {inv.status}
                  </p>
                </div>
                {inv.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => revokeInviteMutation.mutate(inv.id)}
                    className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

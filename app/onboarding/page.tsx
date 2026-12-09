'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, MailCheck, Plus } from 'lucide-react';
import {
  useCurrentUser,
  usePendingInvitations,
  useWorkspaces,
} from '@/features/auth/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { ProjectSummary, WorkspaceSummary } from '@/types/domain';

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);

  const { data: me, isLoading: meLoading, isError: meError } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(me));
  const { data: invitations = [] } = usePendingInvitations(Boolean(me));

  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');
  const [projName, setProjName] = useState('Core Platform Launch');
  const [projKey, setProjKey] = useState('CPL');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!meLoading && (meError || !me)) {
      router.replace('/login');
    }
  }, [meLoading, meError, me, router]);

  const handleAcceptInvitation = async (inviteId: string) => {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ workspaceId: string }>(`/api/v1/invitations/${inviteId}/accept`, {
        method: 'POST',
      });
      await apiFetch('/api/v1/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ onboardingCompleted: true }),
      });
      setActiveWorkspaceId(res.workspaceId);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      await queryClient.invalidateQueries({ queryKey: ['my-invitations'] });
      pushToast({ variant: 'success', title: 'Joined workspace' });
      router.push('/workspace');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to accept invitation',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateWorkspaceAndProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    setSubmitting(true);
    try {
      const wsRes = await apiFetch<{ workspace: WorkspaceSummary }>('/api/v1/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: wsName.trim(), description: wsDesc.trim() }),
      });

      let createdProjId: string | null = null;
      if (projName.trim().length >= 2 && projKey.trim().length >= 2) {
        const projRes = await apiFetch<{ project: ProjectSummary }>('/api/v1/projects', {
          method: 'POST',
          body: JSON.stringify({
            workspaceId: wsRes.workspace.id,
            name: projName.trim(),
            projectKey: projKey.trim().toUpperCase(),
            description: 'Initial workspace project with default Kanban workflow.',
            visibility: 'WORKSPACE',
          }),
        });
        createdProjId = projRes.project.id;
      }

      await apiFetch('/api/v1/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ onboardingCompleted: true }),
      });

      setActiveWorkspaceId(wsRes.workspace.id);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      pushToast({ variant: 'success', title: 'Workspace initialized' });
      router.push(createdProjId ? `/projects/${createdProjId}` : '/workspace');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Setup failed',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (meLoading || !me) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f8f7] text-xs text-zinc-500">
        Loading onboarding...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8f8f7] px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono-tabular text-xs font-medium text-blue-700">
              Meridian Workspace Setup
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold text-zinc-900">
              Welcome, {me.fullName}
            </h1>
            <p className="mt-1 text-xs text-zinc-600">
              Accept a pending team invitation or initialize your first workspace and Kanban project.
            </p>
          </div>
          {workspaces.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                await apiFetch('/api/v1/users/me', {
                  method: 'PATCH',
                  body: JSON.stringify({ onboardingCompleted: true }),
                });
                router.push('/workspace');
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Skip to Workspace
            </button>
          )}
        </div>

        {invitations.length > 0 && (
          <div className="rounded-xl border border-blue-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <MailCheck className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-zinc-900">
                Pending Workspace Invitations ({invitations.length})
              </h2>
            </div>
            <div className="mt-3 space-y-2">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-zinc-900">
                      {inv.workspaceName || 'Team Workspace'}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Invited by {inv.inviterName || 'Admin'} · Role: {inv.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleAcceptInvitation(inv.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Accept & Enter</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <form
          onSubmit={handleCreateWorkspaceAndProject}
          className="rounded-xl border border-zinc-200 bg-white p-6 shadow-xs space-y-5"
        >
          <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
            <Plus className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Create a New Workspace & First Project
            </h2>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="onb-ws-name" className="block text-xs font-medium text-zinc-700">
                Workspace Name
              </label>
              <input
                id="onb-ws-name"
                required
                minLength={2}
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="e.g. Acme Platform Engineering"
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="onb-ws-desc" className="block text-xs font-medium text-zinc-700">
                Workspace Description
              </label>
              <input
                id="onb-ws-desc"
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                placeholder="Product delivery, sprints, and release coordination"
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="onb-proj-name" className="block text-xs font-medium text-zinc-700">
                  Initial Project Name
                </label>
                <input
                  id="onb-proj-name"
                  required
                  minLength={2}
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="onb-proj-key" className="block text-xs font-medium text-zinc-700">
                  Project Key
                </label>
                <input
                  id="onb-proj-key"
                  required
                  maxLength={8}
                  value={projKey}
                  onChange={(e) =>
                    setProjKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  className="font-mono-tabular mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm uppercase text-zinc-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || wsName.trim().length < 2}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <span>{submitting ? 'Setting up...' : 'Create Workspace & Launch Board'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

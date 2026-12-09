'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Tag } from 'lucide-react';
import {
  useCurrentUser,
  useWorkspaceLabels,
  useWorkspaces,
} from '@/features/auth/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const activeWorkspaceId = useUiStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);

  const { data: me } = useCurrentUser();
  const { data: workspaces = [] } = useWorkspaces(Boolean(me));
  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const wsId = activeWorkspace?.id || null;
  const { data: labels = [] } = useWorkspaceLabels(wsId);

  // Derived-with-override state (avoids setState inside useEffect)
  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const [jobTitleDraft, setJobTitleDraft] = useState<string | null>(null);
  const [timezoneDraft, setTimezoneDraft] = useState<string | null>(null);

  const [wsNameDraft, setWsNameDraft] = useState<Record<string, string>>({});
  const [wsDescDraft, setWsDescDraft] = useState<Record<string, string>>({});

  const fullName = fullNameDraft ?? me?.fullName ?? '';
  const jobTitle = jobTitleDraft ?? me?.jobTitle ?? '';
  const timezone = timezoneDraft ?? me?.timezone ?? 'UTC';

  const wsName = wsId ? (wsNameDraft[wsId] ?? activeWorkspace?.name ?? '') : '';
  const wsDesc = wsId ? (wsDescDraft[wsId] ?? activeWorkspace?.description ?? '') : '';

  // Label creation state
  const [labelName, setLabelName] = useState('');
  const [labelColor, setLabelColor] = useState('#2563eb');

  // Danger delete state
  const [confirmDeleteText, setConfirmDeleteText] = useState('');

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      return apiFetch('/api/v1/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, jobTitle, timezone }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      setFullNameDraft(null);
      setJobTitleDraft(null);
      setTimezoneDraft(null);
      pushToast({ variant: 'success', title: 'Profile updated' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Profile update failed',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    },
  });

  const updateWorkspaceMutation = useMutation({
    mutationFn: async () => {
      return apiFetch(`/api/v1/workspaces/${wsId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: wsName, description: wsDesc }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      pushToast({ variant: 'success', title: 'Workspace settings saved' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Workspace update failed',
        description: err instanceof Error ? err.message : 'Check permissions.',
      });
    },
  });

  const createLabelMutation = useMutation({
    mutationFn: async () => {
      return apiFetch(`/api/v1/workspaces/${wsId}/labels`, {
        method: 'POST',
        body: JSON.stringify({ name: labelName.trim(), color: labelColor }),
      });
    },
    onSuccess: () => {
      setLabelName('');
      queryClient.invalidateQueries({ queryKey: ['labels', wsId] });
      pushToast({ variant: 'success', title: 'Label created' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Label failed',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    },
  });

  const deleteWorkspaceMutation = useMutation({
    mutationFn: async () => {
      return apiFetch(`/api/v1/workspaces/${wsId}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      setActiveWorkspaceId('');
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      pushToast({ variant: 'success', title: 'Workspace deleted' });
      router.push('/onboarding');
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Cannot delete workspace',
        description: err instanceof Error ? err.message : 'Owner permission required.',
      });
    },
  });

  const canAdminWorkspace =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';
  const isOwner = activeWorkspace?.role === 'OWNER';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-zinc-200 pb-4">
        <h1 className="font-display text-2xl font-bold text-zinc-900">Settings</h1>
        <p className="mt-1 text-xs text-zinc-500">
          Manage your user profile, workspace metadata, labels, and administrative safeguards.
        </p>
      </div>

      {/* User Profile */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateProfileMutation.mutate();
        }}
        className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4"
      >
        <h2 className="border-b border-zinc-100 pb-2.5 text-sm font-semibold text-zinc-900">
          Personal Profile
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-zinc-700">
              Full Name
            </label>
            <input
              id="set-name"
              required
              value={fullName}
              onChange={(e) => setFullNameDraft(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900"
            />
          </div>
          <div>
            <label htmlFor="set-title" className="block text-xs font-medium text-zinc-700">
              Job Title
            </label>
            <input
              id="set-title"
              value={jobTitle}
              onChange={(e) => setJobTitleDraft(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900"
            />
          </div>
          <div>
            <label htmlFor="set-tz" className="block text-xs font-medium text-zinc-700">
              Timezone
            </label>
            <input
              id="set-tz"
              value={timezone}
              onChange={(e) => setTimezoneDraft(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updateProfileMutation.isPending}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            {updateProfileMutation.isPending ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      {/* Workspace Settings */}
      {activeWorkspace && wsId && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateWorkspaceMutation.mutate();
          }}
          className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
            <h2 className="text-sm font-semibold text-zinc-900">Workspace Settings</h2>
            <span className="font-mono-tabular text-[11px] text-zinc-500">
              Slug: {activeWorkspace.slug}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="set-ws-name" className="block text-xs font-medium text-zinc-700">
                Workspace Name
              </label>
              <input
                id="set-ws-name"
                disabled={!canAdminWorkspace}
                value={wsName}
                onChange={(e) =>
                  setWsNameDraft((prev) => ({ ...prev, [wsId]: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900 disabled:bg-zinc-50"
              />
            </div>
            <div>
              <label htmlFor="set-ws-desc" className="block text-xs font-medium text-zinc-700">
                Description
              </label>
              <textarea
                id="set-ws-desc"
                rows={2}
                disabled={!canAdminWorkspace}
                value={wsDesc}
                onChange={(e) =>
                  setWsDescDraft((prev) => ({ ...prev, [wsId]: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-300 p-2.5 text-xs text-zinc-900 disabled:bg-zinc-50"
              />
            </div>
          </div>

          {canAdminWorkspace && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={updateWorkspaceMutation.isPending}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
              >
                Save Workspace
              </button>
            </div>
          )}
        </form>
      )}

      {/* Workspace Labels */}
      {wsId && (
        <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-zinc-100 pb-2.5">
            <Tag className="h-4 w-4 text-zinc-600" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Workspace Task Labels ({labels.length})
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {labels.map((lbl) => (
              <span
                key={lbl.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-800"
              >
                <span
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: lbl.color }}
                />
                {lbl.name}
              </span>
            ))}
          </div>

          {activeWorkspace?.role !== 'VIEWER' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (labelName.trim()) createLabelMutation.mutate();
              }}
              className="flex flex-wrap items-center gap-2 pt-2"
            >
              <input
                value={labelName}
                onChange={(e) => setLabelName(e.target.value)}
                placeholder="New label name..."
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900"
              />
              <input
                type="color"
                aria-label="Label color"
                value={labelColor}
                onChange={(e) => setLabelColor(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded border border-zinc-300 bg-white p-0.5"
              />
              <button
                type="submit"
                disabled={!labelName.trim() || createLabelMutation.isPending}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Label</span>
              </button>
            </form>
          )}
        </section>
      )}

      {/* Danger Zone (OWNER only) */}
      {isOwner && activeWorkspace && (
        <section className="rounded-xl border border-red-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-red-700">
            <AlertTriangle className="h-4 w-4" />
            <h2 className="text-sm font-semibold">Danger Zone · Delete Workspace</h2>
          </div>
          <p className="text-xs text-zinc-600">
            Deleting <span className="font-semibold">{activeWorkspace.name}</span> permanently
            removes all projects, boards, tasks, comments, and attachments. Type the exact workspace
            name below to unlock deletion.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={confirmDeleteText}
              onChange={(e) => setConfirmDeleteText(e.target.value)}
              placeholder={activeWorkspace.name}
              className="w-64 rounded-lg border border-red-300 px-3 py-1.5 text-xs text-zinc-900"
            />
            <button
              type="button"
              disabled={
                confirmDeleteText !== activeWorkspace.name || deleteWorkspaceMutation.isPending
              }
              onClick={() => deleteWorkspaceMutation.mutate()}
              className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-40"
            >
              Permanently Delete Workspace
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

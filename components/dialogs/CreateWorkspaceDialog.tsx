'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { WorkspaceSummary } from '@/types/domain';

export function CreateWorkspaceDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const queryClient = useQueryClient();
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);
  const pushToast = useUiStore((s) => s.pushToast);

  const mutation = useMutation({
    mutationFn: async () => {
      return apiFetch<{ workspace: WorkspaceSummary }>('/api/v1/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name, description }),
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      if (data.workspace) {
        setActiveWorkspaceId(data.workspace.id);
      }
      pushToast({ variant: 'success', title: 'Workspace created' });
      setName('');
      setDescription('');
      onClose();
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Unable to create workspace',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    },
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-ws-title"
        className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h2 id="create-ws-title" className="text-base font-semibold text-zinc-900">
            Create Workspace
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
            <label htmlFor="ws-name" className="block text-xs font-medium text-zinc-700">
              Workspace Name
            </label>
            <input
              id="ws-name"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Platform Infrastructure"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ws-desc" className="block text-xs font-medium text-zinc-700">
              Description
            </label>
            <textarea
              id="ws-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Purpose and scope of this collaboration boundary..."
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || name.trim().length < 2}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Creating...' : 'Create Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

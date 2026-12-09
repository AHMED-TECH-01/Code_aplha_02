'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type { ProjectSummary } from '@/types/domain';

export function CreateProjectDialog({
  open,
  workspaceId,
  onClose,
  onCreated,
}: {
  open: boolean;
  workspaceId: string;
  onClose: () => void;
  onCreated?: (project: ProjectSummary) => void;
}) {
  const [name, setName] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'WORKSPACE' | 'PRIVATE'>('WORKSPACE');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');

  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!projectKey || projectKey === suggestKey(name)) {
      setProjectKey(suggestKey(val));
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      return apiFetch<{ project: ProjectSummary }>('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          name,
          projectKey: projectKey.toUpperCase(),
          description,
          visibility,
          startDate: startDate || null,
          dueDate: dueDate || null,
        }),
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      pushToast({ variant: 'success', title: 'Project created' });
      setName('');
      setProjectKey('');
      setDescription('');
      setStartDate('');
      setDueDate('');
      onClose();
      if (data.project && onCreated) {
        onCreated(data.project);
      }
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Unable to create project',
        description: err instanceof Error ? err.message : 'Check your input and try again.',
      });
    },
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-proj-title"
        className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h2 id="create-proj-title" className="text-base font-semibold text-zinc-900">
            Create Project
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="proj-name" className="block text-xs font-medium text-zinc-700">
                Project Name
              </label>
              <input
                id="proj-name"
                required
                minLength={2}
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Mobile Checkout Rewrite"
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="proj-key" className="block text-xs font-medium text-zinc-700">
                Key
              </label>
              <input
                id="proj-key"
                required
                maxLength={8}
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="MCR"
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm uppercase text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="proj-desc" className="block text-xs font-medium text-zinc-700">
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deliverables, technical scope, and release milestones..."
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="proj-vis" className="block text-xs font-medium text-zinc-700">
                Visibility
              </label>
              <select
                id="proj-vis"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'WORKSPACE' | 'PRIVATE')}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="WORKSPACE">Workspace</option>
                <option value="PRIVATE">Private</option>
              </select>
            </div>
            <div>
              <label htmlFor="proj-start" className="block text-xs font-medium text-zinc-700">
                Start Date
              </label>
              <input
                id="proj-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="proj-due" className="block text-xs font-medium text-zinc-700">
                Target Due Date
              </label>
              <input
                id="proj-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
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
              disabled={mutation.isPending || name.trim().length < 2 || projectKey.length < 2}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function suggestKey(val: string): string {
  const words = val.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
  return words
    .map((w) => w[0])
    .join('')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 5)
    .toUpperCase();
}

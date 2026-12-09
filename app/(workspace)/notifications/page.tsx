'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Clock, ExternalLink } from 'lucide-react';
import { useCurrentUser, useNotifications } from '@/features/auth/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';

export default function NotificationsPage() {
  const { data: me } = useCurrentUser();
  const { data, isLoading } = useNotifications(Boolean(me));
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [unreadOnly, setUnreadOnly] = useState(false);

  const markReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      return apiFetch(`/api/v1/notifications/${notificationId}/read`, { method: 'PATCH' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: async () => {
      return apiFetch('/api/v1/notifications/read-all', { method: 'PATCH' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      pushToast({ variant: 'success', title: 'All notifications marked read' });
    },
  });

  const scanDueMutation = useMutation({
    mutationFn: async () => {
      return apiFetch<{ scanned: number; createdCount: number }>(
        '/api/v1/notifications/check-due',
        { method: 'POST' }
      );
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      pushToast({
        variant: 'default',
        title: 'Due-date check complete',
        description: `Scanned ${res.scanned} upcoming/overdue assignments (${res.createdCount} new alerts).`,
      });
    },
  });

  const items = (data?.items || []).filter((n) => (unreadOnly ? !n.isRead : true));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-900">Notifications</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Task assignments, @mentions, workspace invitations, and due-date reminders (
            {data?.unreadCount || 0} unread)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => scanDueMutation.mutate()}
            disabled={scanDueMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{scanDueMutation.isPending ? 'Scanning...' : 'Scan Due Reminders'}</span>
          </button>

          <button
            type="button"
            onClick={() => markAllMutation.mutate()}
            disabled={markAllMutation.isPending || (data?.unreadCount || 0) === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Mark All Read</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setUnreadOnly(false)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
            !unreadOnly ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200 text-zinc-700'
          }`}
        >
          All ({data?.items.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setUnreadOnly(true)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
            unreadOnly ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200 text-zinc-700'
          }`}
        >
          Unread ({data?.unreadCount || 0})
        </button>
      </div>

      {isLoading ? (
        <p className="text-xs text-zinc-500">Loading notifications...</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
          <Bell className="mx-auto h-7 w-7 text-zinc-300" />
          <p className="mt-2 text-sm font-semibold text-zinc-800">
            {unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Assignments, @mentions, and due reminders appear here in real time.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {items.map((n) => (
            <div
              key={n.id}
              className={`flex flex-wrap items-start justify-between gap-4 p-4 ${
                n.isRead ? 'bg-white' : 'bg-blue-50/40'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <span className="font-mono-tabular font-semibold text-zinc-700">
                    {n.type.replace(/_/g, ' ')}
                  </span>
                  <span>·</span>
                  <span className="font-mono-tabular">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                  {!n.isRead && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-blue-700">Unread</span>
                    </>
                  )}
                </div>
                <p className="mt-1 text-sm font-semibold text-zinc-900">{n.title}</p>
                <p className="mt-0.5 text-xs text-zinc-600">{n.message}</p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={n.deepLink || '/workspace'}
                  onClick={() => {
                    if (!n.isRead) markReadMutation.mutate(n.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  <span>Open</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markReadMutation.mutate(n.id)}
                    className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

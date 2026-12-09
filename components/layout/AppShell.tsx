'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CheckSquare,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Radio,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useCurrentUser, useNotifications, useWorkspaces } from '@/features/auth/queries';
import { useProjects } from '@/features/projects/queries';
import { useWorkspaceRealtime } from '@/hooks/use-workspace-realtime';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import { CreateWorkspaceDialog } from '@/components/dialogs/CreateWorkspaceDialog';
import { GlobalSearchDialog } from '@/components/dialogs/GlobalSearchDialog';
import { TaskDetailsDrawer } from '@/components/tasks/TaskDetailsDrawer';
import { UserAvatar } from '@/components/ui/UserAvatar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: me, isLoading: meLoading, isError: meError } = useCurrentUser();
  const { data: workspaces = [], isLoading: wsLoading } = useWorkspaces(Boolean(me));
  const { data: notifData } = useNotifications(Boolean(me));

  const activeWorkspaceId = useUiStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useUiStore((s) => s.setActiveWorkspaceId);
  const activeTaskId = useUiStore((s) => s.activeTaskId);
  const closeTaskDrawer = useUiStore((s) => s.closeTaskDrawer);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);
  const searchModalOpen = useUiStore((s) => s.searchModalOpen);
  const setSearchModalOpen = useUiStore((s) => s.setSearchModalOpen);

  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [createWsOpen, setCreateWsOpen] = useState(false);

  // Sync active workspace selection safely
  useEffect(() => {
    if (workspaces.length === 0) return;
    const saved =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('meridian_active_workspace')
        : null;
    if (activeWorkspaceId && workspaces.some((w) => w.id === activeWorkspaceId)) {
      return;
    }
    if (saved && workspaces.some((w) => w.id === saved)) {
      setActiveWorkspaceId(saved);
    } else {
      setActiveWorkspaceId(workspaces[0].id);
    }
  }, [workspaces, activeWorkspaceId, setActiveWorkspaceId]);

  useEffect(() => {
    if (!meLoading && (meError || !me)) {
      router.replace('/login');
    }
  }, [meLoading, meError, me, router]);

  useEffect(() => {
    if (me && !wsLoading && workspaces.length === 0 && pathname !== '/onboarding') {
      router.replace('/onboarding');
    }
  }, [me, wsLoading, workspaces.length, pathname, router]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const { data: projects = [] } = useProjects(activeWorkspace?.id || null);
  const { status: realtimeStatus, presence } = useWorkspaceRealtime(activeWorkspace?.id || null);

  const handleLogout = async () => {
    await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    queryClient.clear();
    router.push('/login');
  };

  if (meLoading || !me) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f8f7]">
        <div className="space-y-3 text-center">
          <div className="mx-auto h-6 w-32 animate-pulse rounded bg-zinc-200" />
          <p className="text-xs text-zinc-500">Verifying workspace session...</p>
        </div>
      </div>
    );
  }

  const navItems = [
    { href: '/workspace', label: 'Overview', icon: LayoutDashboard },
    { href: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
    { href: '/projects', label: 'Projects', icon: FolderKanban },
    {
      href: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: notifData?.unreadCount || 0,
    },
    { href: '/members', label: 'Members', icon: Users },
    { href: '/settings', label: 'Settings', icon: Settings },
    { href: '/docs', label: 'API & Docs', icon: BookOpen },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-zinc-200 bg-white">
      {/* Brand + Workspace Switcher */}
      <div className="border-b border-zinc-200 p-3">
        <div className="flex items-center justify-between px-1 pb-2.5">
          <Link
            href="/workspace"
            className="font-display text-sm font-bold tracking-tight text-zinc-900 whitespace-nowrap"
          >
            Meridian
          </Link>
          <span className="font-mono-tabular text-[11px] text-zinc-400">CodeAlpha</span>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setWsMenuOpen((o) => !o)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-left hover:bg-zinc-100"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-900">
                {activeWorkspace ? activeWorkspace.name : 'Select Workspace'}
              </p>
              {activeWorkspace && (
                <p className="text-[11px] text-zinc-500">
                  {activeWorkspace.role} · {activeWorkspace.memberCount} members
                </p>
              )}
            </div>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          </button>

          {wsMenuOpen && (
            <div className="absolute left-0 right-0 top-14 z-30 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg">
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setActiveWorkspaceId(ws.id);
                    setWsMenuOpen(false);
                    if (pathname.startsWith('/projects/')) {
                      router.push('/projects');
                    }
                  }}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-zinc-50 ${
                    ws.id === activeWorkspace?.id ? 'bg-blue-50/70 font-semibold text-blue-700' : 'text-zinc-800'
                  }`}
                >
                  <span className="truncate">{ws.name}</span>
                  <span className="font-mono-tabular text-[10px] text-zinc-400">{ws.role}</span>
                </button>
              ))}
              <div className="my-1 border-t border-zinc-100" />
              <button
                type="button"
                onClick={() => {
                  setWsMenuOpen(false);
                  setCreateWsOpen(true);
                }}
                className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-medium text-blue-600 hover:bg-zinc-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New workspace</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick Search */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={() => setSearchModalOpen(true)}
          className="flex w-full items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-500 hover:border-zinc-300 hover:bg-white"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>Search workspace</span>
          </span>
          <kbd className="font-mono-tabular text-[10px] text-zinc-400">⌘K</kbd>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        <div className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/workspace' && pathname.startsWith(item.href + '/'));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`font-mono-tabular text-[11px] font-semibold ${
                      active ? 'text-blue-200' : 'text-blue-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Workspace Projects Quick List */}
        {projects.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-2.5 pb-1.5">
              <span className="text-[11px] font-semibold text-zinc-400">Active Projects</span>
              <Link href="/projects" className="text-[11px] text-blue-600 hover:underline">
                All
              </Link>
            </div>
            <div className="space-y-0.5">
              {projects.slice(0, 6).map((proj) => {
                const active = pathname === `/projects/${proj.id}`;
                return (
                  <Link
                    key={proj.id}
                    href={`/projects/${proj.id}`}
                    onClick={() => setMobileSidebarOpen(false)}
                    className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                      active
                        ? 'bg-blue-50 font-semibold text-blue-700'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                    }`}
                  >
                    <span className="truncate">{proj.name}</span>
                    <span className="font-mono-tabular ml-2 shrink-0 text-[10px] text-zinc-400">
                      {proj.projectKey}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Realtime Presence + User Footer */}
      <div className="border-t border-zinc-200 p-3 space-y-2.5">
        <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <Radio
              className={`h-3.5 w-3.5 ${
                realtimeStatus === 'connected' ? 'text-emerald-600' : 'text-amber-600'
              }`}
            />
            <span>{realtimeStatus === 'connected' ? 'Live sync active' : 'Connecting...'}</span>
          </span>
          <span className="font-mono-tabular text-zinc-600">
            {presence.length} online
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <UserAvatar name={me.fullName} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-900">{me.fullName}</p>
              <p className="truncate text-[11px] text-zinc-500">{me.jobTitle || me.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-900"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f8f8f7]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[252px] shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[268px]">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation"
            className="relative z-10 m-3 self-start rounded-lg bg-white p-2 text-zinc-700 shadow"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open menu"
            className="rounded-md border border-zinc-200 p-1.5 text-zinc-700"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="font-display text-sm font-bold text-zinc-900">
            {activeWorkspace?.name || 'Meridian'}
          </span>
          <Link
            href="/notifications"
            aria-label="Notifications"
            className="relative rounded-md border border-zinc-200 p-1.5 text-zinc-700"
          >
            <Bell className="h-4 w-4" />
            {(notifData?.unreadCount || 0) > 0 && (
              <span className="font-mono-tabular absolute -right-1 -top-1 rounded bg-blue-600 px-1 text-[10px] font-semibold text-white">
                {notifData?.unreadCount}
              </span>
            )}
          </Link>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Global Task Details Slide-Over */}
      {activeTaskId && (
        <TaskDetailsDrawer taskId={activeTaskId} onClose={closeTaskDrawer} />
      )}

      <CreateWorkspaceDialog open={createWsOpen} onClose={() => setCreateWsOpen(false)} />
      <GlobalSearchDialog
        open={searchModalOpen}
        workspaceId={activeWorkspace?.id || null}
        onClose={() => setSearchModalOpen(false)}
      />
    </div>
  );
}

'use client';

import { create } from 'zustand';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'default' | 'success' | 'error';
}

interface UiState {
  activeWorkspaceId: string | null;
  activeTaskId: string | null;
  mobileSidebarOpen: boolean;
  searchModalOpen: boolean;
  toasts: ToastItem[];
  setActiveWorkspaceId: (id: string | null) => void;
  openTaskDrawer: (taskId: string) => void;
  closeTaskDrawer: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setSearchModalOpen: (open: boolean) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeWorkspaceId: null,
  activeTaskId: null,
  mobileSidebarOpen: false,
  searchModalOpen: false,
  toasts: [],
  setActiveWorkspaceId: (id) => {
    if (typeof window !== 'undefined' && id) {
      window.localStorage.setItem('meridian_active_workspace', id);
    }
    set({ activeWorkspaceId: id });
  },
  openTaskDrawer: (taskId) => set({ activeTaskId: taskId }),
  closeTaskDrawer: () => set({ activeTaskId: null }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  setSearchModalOpen: (open) => set({ searchModalOpen: open }),
  pushToast: (toast) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    }
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

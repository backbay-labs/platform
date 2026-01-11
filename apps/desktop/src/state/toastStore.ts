/**
 * Toast Store - Global notification state management
 *
 * Uses Zustand for simple, performant state management.
 * Supports multiple concurrent toasts with auto-dismiss.
 */

import { create } from "zustand";

// =============================================================================
// Types
// =============================================================================

export type ToastKind = "info" | "success" | "warning" | "error" | "mission";

export interface Toast {
  id: string;
  message: string;
  kind: ToastKind;
  title?: string;
  duration?: number; // ms, 0 = persistent
  action?: {
    label: string;
    onClick: () => void;
  };
  createdAt: number;
}

interface ToastState {
  toasts: Toast[];
  maxToasts: number;
}

interface ToastActions {
  showToast: (toast: Omit<Toast, "id" | "createdAt">) => string;
  dismissToast: (id: string) => void;
  dismissAll: () => void;
  updateToast: (id: string, updates: Partial<Toast>) => void;
}

// =============================================================================
// Store
// =============================================================================

const DEFAULT_DURATION = 4000; // 4 seconds
const MAX_TOASTS = 5;

export const useToastStore = create<ToastState & ToastActions>((set, get) => ({
  toasts: [],
  maxToasts: MAX_TOASTS,

  showToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const duration = toast.duration ?? DEFAULT_DURATION;

    set((state) => {
      // Remove oldest if at max
      let newToasts = [...state.toasts];
      if (newToasts.length >= state.maxToasts) {
        newToasts = newToasts.slice(1);
      }

      return {
        toasts: [
          ...newToasts,
          {
            ...toast,
            id,
            createdAt: Date.now(),
            duration,
          },
        ],
      };
    });

    // Auto-dismiss after duration (if not persistent)
    if (duration > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, duration);
    }

    return id;
  },

  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  dismissAll: () => {
    set({ toasts: [] });
  },

  updateToast: (id, updates) => {
    set((state) => ({
      toasts: state.toasts.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    }));
  },
}));

// =============================================================================
// Convenience Functions
// =============================================================================

export function toast(message: string, kind: ToastKind = "info"): string {
  return useToastStore.getState().showToast({ message, kind });
}

export function toastSuccess(message: string, title?: string): string {
  return useToastStore.getState().showToast({ message, kind: "success", title });
}

export function toastError(message: string, title?: string): string {
  return useToastStore.getState().showToast({ message, kind: "error", title, duration: 6000 });
}

export function toastWarning(message: string, title?: string): string {
  return useToastStore.getState().showToast({ message, kind: "warning", title });
}

export function toastInfo(message: string, title?: string): string {
  return useToastStore.getState().showToast({ message, kind: "info", title });
}

export function toastMission(message: string, action?: { label: string; onClick: () => void }): string {
  return useToastStore.getState().showToast({ message, kind: "mission", action });
}

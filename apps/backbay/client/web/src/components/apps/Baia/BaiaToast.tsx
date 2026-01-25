'use client';

import { useState, useCallback, useEffect, createContext, useContext, type ReactNode } from 'react';
import styled, { keyframes, css } from 'styled-components';

// =============================================================================
// Types
// =============================================================================

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

export interface ToastContextValue {
  toasts: Toast[];
  showToast: (message: string, type?: ToastType, duration?: number) => void;
  dismissToast: (id: string) => void;
}

// =============================================================================
// Animations
// =============================================================================

const slideIn = keyframes`
  from {
    opacity: 0;
    transform: translateX(100%);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
`;

const slideOut = keyframes`
  from {
    opacity: 1;
    transform: translateX(0);
  }
  to {
    opacity: 0;
    transform: translateX(100%);
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const ToastContainer = styled.div`
  position: fixed;
  bottom: 80px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 1000;
  pointer-events: none;
`;

const ToastItem = styled.div<{ $type: ToastType; $exiting?: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  min-width: 200px;
  max-width: 320px;
  background: ${({ theme }) => theme.colors.bgSurface}ee;
  backdrop-filter: blur(8px);
  border-radius: 6px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  pointer-events: auto;
  animation: ${({ $exiting }) => ($exiting ? slideOut : slideIn)} 0.25s ease forwards;

  border-left: 3px solid ${({ $type, theme }) => {
    switch ($type) {
      case 'success':
        return '#4CAF50';
      case 'warning':
        return '#FFA726';
      case 'error':
        return '#EF5350';
      default:
        return theme.colors.gold;
    }
  }};
`;

const ToastIcon = styled.span<{ $type: ToastType }>`
  font-size: 16px;
  flex-shrink: 0;
  color: ${({ $type }) => {
    switch ($type) {
      case 'success':
        return '#4CAF50';
      case 'warning':
        return '#FFA726';
      case 'error':
        return '#EF5350';
      default:
        return 'inherit';
    }
  }};
`;

const ToastMessage = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.4;
  flex: 1;
`;

const ToastDismiss = styled.button`
  background: none;
  border: none;
  padding: 2px;
  cursor: pointer;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 14px;
  line-height: 1;
  opacity: 0.6;
  transition: opacity 0.15s ease;

  &:hover {
    opacity: 1;
  }
`;

// =============================================================================
// Context
// =============================================================================

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

// =============================================================================
// Provider Component
// =============================================================================

interface ToastProviderProps {
  children: ReactNode;
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());

  const showToast = useCallback((message: string, type: ToastType = 'info', duration = 4000) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const toast: Toast = { id, message, type, duration };

    setToasts((prev) => [...prev, toast]);

    // Auto-dismiss
    if (duration > 0) {
      setTimeout(() => {
        dismissToast(id);
      }, duration);
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    // Start exit animation
    setExitingIds((prev) => new Set(prev).add(id));

    // Remove after animation
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
      setExitingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 250);
  }, []);

  const value: ToastContextValue = {
    toasts,
    showToast,
    dismissToast,
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer>
        {toasts.map((toast) => (
          <ToastItemComponent
            key={toast.id}
            toast={toast}
            exiting={exitingIds.has(toast.id)}
            onDismiss={() => dismissToast(toast.id)}
          />
        ))}
      </ToastContainer>
    </ToastContext.Provider>
  );
}

// =============================================================================
// Toast Item Component
// =============================================================================

interface ToastItemProps {
  toast: Toast;
  exiting: boolean;
  onDismiss: () => void;
}

function ToastItemComponent({ toast, exiting, onDismiss }: ToastItemProps) {
  const icon = {
    info: 'ℹ️',
    success: '✓',
    warning: '⚠',
    error: '✕',
  }[toast.type];

  return (
    <ToastItem $type={toast.type} $exiting={exiting}>
      <ToastIcon $type={toast.type}>{icon}</ToastIcon>
      <ToastMessage>{toast.message}</ToastMessage>
      <ToastDismiss onClick={onDismiss} aria-label="Dismiss">
        ✕
      </ToastDismiss>
    </ToastItem>
  );
}

export default ToastProvider;

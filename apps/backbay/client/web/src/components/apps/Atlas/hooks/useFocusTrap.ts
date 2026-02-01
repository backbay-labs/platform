'use client';

/**
 * useFocusTrap - Traps focus within a container element when active
 *
 * Prevents users from tabbing outside the modal, improving accessibility.
 * Restores focus to the previously focused element on close.
 */

import { useEffect, useRef, useCallback, type RefObject } from 'react';

const FOCUSABLE_SELECTORS = [
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(', ');

interface UseFocusTrapOptions {
  /** Whether focus trapping is active */
  isActive: boolean;
  /** Callback when escape key is pressed (optional) */
  onEscape?: () => void;
  /** Whether to auto-focus the first focusable element on mount */
  autoFocus?: boolean;
  /** Whether to restore focus on deactivation */
  restoreFocus?: boolean;
}

interface UseFocusTrapReturn<T extends HTMLElement> {
  /** Ref to attach to the container element */
  containerRef: RefObject<T | null>;
}

/**
 * Hook to trap focus within a container element
 */
export function useFocusTrap<T extends HTMLElement = HTMLElement>(
  options: UseFocusTrapOptions
): UseFocusTrapReturn<T> {
  const { isActive, onEscape, autoFocus = true, restoreFocus = true } = options;

  const containerRef = useRef<T | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const getFocusableElements = useCallback((): HTMLElement[] => {
    if (!containerRef.current) return [];
    return Array.from(
      containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS)
    ).filter(el => {
      // Filter out elements that are hidden or have display: none
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isActive || !containerRef.current) return;

      // Handle Escape key
      if (e.key === 'Escape' && onEscape) {
        e.preventDefault();
        onEscape();
        return;
      }

      // Handle Tab key for focus cycling
      if (e.key === 'Tab') {
        const focusableElements = getFocusableElements();
        if (focusableElements.length === 0) {
          e.preventDefault();
          return;
        }

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        const activeElement = document.activeElement as HTMLElement;

        // Shift + Tab on first element -> go to last
        if (e.shiftKey && activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
          return;
        }

        // Tab on last element -> go to first
        if (!e.shiftKey && activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
          return;
        }

        // If focus is outside container, bring it back
        if (!containerRef.current.contains(activeElement)) {
          e.preventDefault();
          if (e.shiftKey) {
            lastElement.focus();
          } else {
            firstElement.focus();
          }
        }
      }
    },
    [isActive, onEscape, getFocusableElements]
  );

  // Store previously focused element and set up focus trap
  useEffect(() => {
    if (!isActive) return;

    // Store the currently focused element
    if (restoreFocus) {
      previouslyFocusedRef.current = document.activeElement as HTMLElement;
    }

    // Auto-focus first focusable element
    if (autoFocus) {
      // Use requestAnimationFrame to ensure container is rendered
      requestAnimationFrame(() => {
        const focusableElements = getFocusableElements();
        if (focusableElements.length > 0) {
          focusableElements[0].focus();
        } else if (containerRef.current) {
          // If no focusable elements, focus the container itself
          containerRef.current.setAttribute('tabindex', '-1');
          containerRef.current.focus();
        }
      });
    }

    // Add keydown listener
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);

      // Restore focus to previously focused element
      if (restoreFocus && previouslyFocusedRef.current) {
        // Use requestAnimationFrame to ensure modal is unmounted
        requestAnimationFrame(() => {
          previouslyFocusedRef.current?.focus();
          previouslyFocusedRef.current = null;
        });
      }
    };
  }, [isActive, autoFocus, restoreFocus, handleKeyDown, getFocusableElements]);

  return { containerRef };
}

export default useFocusTrap;

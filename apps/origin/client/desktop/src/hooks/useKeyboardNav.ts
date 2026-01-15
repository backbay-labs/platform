/**
 * useKeyboardNav - Keyboard navigation utilities
 *
 * Provides:
 * - Focus trap for modals/dialogs
 * - Arrow key navigation for lists
 * - Roving tabindex management
 * - Focus restoration
 */

import {
  useEffect,
  useCallback,
  useRef,
  type RefObject,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";

// =============================================================================
// Types
// =============================================================================

export interface FocusTrapOptions {
  /** Enabled state */
  enabled?: boolean;
  /** Auto-focus first element on mount */
  autoFocus?: boolean;
  /** Restore focus on unmount */
  restoreFocus?: boolean;
  /** Initial focus selector */
  initialFocus?: string;
}

export interface RovingTabIndexOptions<T> {
  /** Currently selected item */
  selectedItem: T | null;
  /** Callback when selection changes */
  onSelect: (item: T) => void;
  /** Get item ID */
  getItemId: (item: T) => string;
  /** Orientation: vertical or horizontal */
  orientation?: "vertical" | "horizontal";
  /** Loop navigation */
  loop?: boolean;
}

// =============================================================================
// Focus Trap Hook
// =============================================================================

/**
 * Trap focus within a container element (for modals, dialogs)
 */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  options: FocusTrapOptions = {}
): void {
  const {
    enabled = true,
    autoFocus = true,
    restoreFocus = true,
    initialFocus,
  } = options;

  const previousActiveElement = useRef<HTMLElement | null>(null);

  // Get focusable elements
  const getFocusableElements = useCallback((): HTMLElement[] => {
    if (!containerRef.current) return [];

    const selector = [
      'a[href]:not([tabindex="-1"])',
      'button:not([disabled]):not([tabindex="-1"])',
      'input:not([disabled]):not([tabindex="-1"])',
      'select:not([disabled]):not([tabindex="-1"])',
      'textarea:not([disabled]):not([tabindex="-1"])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(",");

    return Array.from(containerRef.current.querySelectorAll<HTMLElement>(selector));
  }, [containerRef]);

  // Handle Tab key
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      if (!containerRef.current) return;

      const focusableElements = getFocusableElements();
      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      // Shift+Tab from first element → focus last
      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault();
        lastElement?.focus();
        return;
      }

      // Tab from last element → focus first
      if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault();
        firstElement?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [enabled, containerRef, getFocusableElements]);

  // Auto-focus on mount
  useEffect(() => {
    if (!enabled || !autoFocus) return;

    previousActiveElement.current = document.activeElement as HTMLElement;

    // Focus initial element or first focusable
    const focusTarget = initialFocus
      ? containerRef.current?.querySelector<HTMLElement>(initialFocus)
      : getFocusableElements()[0];

    if (focusTarget) {
      // Small delay to ensure element is rendered
      requestAnimationFrame(() => {
        focusTarget.focus();
      });
    }
  }, [enabled, autoFocus, initialFocus, containerRef, getFocusableElements]);

  // Restore focus on unmount
  useEffect(() => {
    if (!enabled || !restoreFocus) return;

    return () => {
      if (previousActiveElement.current) {
        previousActiveElement.current.focus();
      }
    };
  }, [enabled, restoreFocus]);
}

// =============================================================================
// Roving Tab Index Hook
// =============================================================================

/**
 * Roving tabindex for arrow key navigation in lists
 */
export function useRovingTabIndex<T>(
  items: T[],
  options: RovingTabIndexOptions<T>
): {
  getItemProps: (item: T, index: number) => {
    tabIndex: number;
    onKeyDown: (e: ReactKeyboardEvent) => void;
    onFocus: () => void;
    "data-item-id": string;
  };
} {
  const {
    selectedItem,
    onSelect,
    getItemId,
    orientation = "vertical",
    loop = true,
  } = options;

  const getItemProps = useCallback(
    (item: T, index: number) => {
      const isSelected = selectedItem
        ? getItemId(item) === getItemId(selectedItem)
        : index === 0;

      const handleKeyDown = (e: ReactKeyboardEvent) => {
        const prevKey = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
        const nextKey = orientation === "vertical" ? "ArrowDown" : "ArrowRight";

        let targetIndex = index;

        if (e.key === prevKey) {
          e.preventDefault();
          targetIndex = loop
            ? (index - 1 + items.length) % items.length
            : Math.max(0, index - 1);
        } else if (e.key === nextKey) {
          e.preventDefault();
          targetIndex = loop ? (index + 1) % items.length : Math.min(items.length - 1, index + 1);
        } else if (e.key === "Home") {
          e.preventDefault();
          targetIndex = 0;
        } else if (e.key === "End") {
          e.preventDefault();
          targetIndex = items.length - 1;
        } else {
          return;
        }

        const targetItem = items[targetIndex];
        if (targetItem) {
          onSelect(targetItem);

          // Focus the target element
          const targetId = getItemId(targetItem);
          const targetElement = document.querySelector(
            `[data-item-id="${targetId}"]`
          ) as HTMLElement;
          targetElement?.focus();
        }
      };

      const handleFocus = () => {
        if (!isSelected) {
          onSelect(item);
        }
      };

      return {
        tabIndex: isSelected ? 0 : -1,
        onKeyDown: handleKeyDown,
        onFocus: handleFocus,
        "data-item-id": getItemId(item),
      };
    },
    [items, selectedItem, onSelect, getItemId, orientation, loop]
  );

  return { getItemProps };
}

// =============================================================================
// Focus Management Hook
// =============================================================================

/**
 * Focus management for dynamic content
 */
export function useFocusManagement() {
  const focusRef = useRef<HTMLElement | null>(null);

  const setFocus = useCallback((element: HTMLElement | null) => {
    focusRef.current = element;
    element?.focus();
  }, []);

  const restoreFocus = useCallback(() => {
    focusRef.current?.focus();
  }, []);

  const clearFocus = useCallback(() => {
    focusRef.current = null;
  }, []);

  return {
    focusRef,
    setFocus,
    restoreFocus,
    clearFocus,
  };
}

// =============================================================================
// Skip Link Hook
// =============================================================================

/**
 * Skip to main content link for accessibility
 */
export function useSkipLink(mainContentId = "main-content"): {
  skipLinkProps: {
    href: string;
    onClick: (e: ReactMouseEvent) => void;
    className: string;
  };
} {
  const handleClick = useCallback(
    (e: ReactMouseEvent) => {
      e.preventDefault();
      const mainContent = document.getElementById(mainContentId);
      if (mainContent) {
        mainContent.tabIndex = -1;
        mainContent.focus();
        mainContent.removeAttribute("tabindex");
      }
    },
    [mainContentId]
  );

  return {
    skipLinkProps: {
      href: `#${mainContentId}`,
      onClick: handleClick,
      className: "skip-link",
    },
  };
}

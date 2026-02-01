import { useState, useCallback, useEffect, useRef } from "react";
import type { ShellMode } from "../shell/modes/types";

const MIN_WIDTH = 80;
const MAX_WIDTH = 360;
const DEFAULT_WIDTH = 280;
const COLLAPSE_THRESHOLD = 120;

const STORAGE_KEY_PREFIX = "drawer-width-";
const EXPANDED_WIDTH_KEY = "drawer-expanded-width";

interface UseResizableDrawerOptions {
  mode: ShellMode;
}

interface UseResizableDrawerReturn {
  width: number;
  collapsed: boolean;
  isDragging: boolean;
  handleMouseDown: (e: React.MouseEvent) => void;
  handleDoubleClick: () => void;
}

function getStorageKey(mode: ShellMode): string {
  return `${STORAGE_KEY_PREFIX}${mode}`;
}

function loadWidth(mode: ShellMode): number {
  try {
    const stored = localStorage.getItem(getStorageKey(mode));
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!isNaN(parsed) && parsed >= MIN_WIDTH && parsed <= MAX_WIDTH) {
        return parsed;
      }
    }
  } catch {
    // localStorage not available
  }
  return DEFAULT_WIDTH;
}

function saveWidth(mode: ShellMode, width: number): void {
  try {
    localStorage.setItem(getStorageKey(mode), String(width));
  } catch {
    // localStorage not available
  }
}

function loadExpandedWidth(): number {
  try {
    const stored = localStorage.getItem(EXPANDED_WIDTH_KEY);
    if (stored) {
      const parsed = parseInt(stored, 10);
      if (!isNaN(parsed) && parsed > COLLAPSE_THRESHOLD && parsed <= MAX_WIDTH) {
        return parsed;
      }
    }
  } catch {
    // localStorage not available
  }
  return DEFAULT_WIDTH;
}

function saveExpandedWidth(width: number): void {
  try {
    localStorage.setItem(EXPANDED_WIDTH_KEY, String(width));
  } catch {
    // localStorage not available
  }
}

export function useResizableDrawer({ mode }: UseResizableDrawerOptions): UseResizableDrawerReturn {
  const [width, setWidth] = useState(() => loadWidth(mode));
  const [isDragging, setIsDragging] = useState(false);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(0);
  const currentWidthRef = useRef(width);
  currentWidthRef.current = width;

  // Load width when mode changes
  useEffect(() => {
    setWidth(loadWidth(mode));
  }, [mode]);

  const collapsed = width <= COLLAPSE_THRESHOLD;

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartX.current = e.clientX;
    dragStartWidth.current = width;
  }, [width]);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientX - dragStartX.current;
      const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, dragStartWidth.current + delta));
      setWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      // Save on drag end - use ref to get current width (avoids stale closure)
      const finalWidth = currentWidthRef.current;
      saveWidth(mode, finalWidth);
      if (finalWidth > COLLAPSE_THRESHOLD) {
        saveExpandedWidth(finalWidth);
      }
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, mode, width]);

  const handleDoubleClick = useCallback(() => {
    if (collapsed) {
      // Expand to last expanded width
      const expandedWidth = loadExpandedWidth();
      setWidth(expandedWidth);
      saveWidth(mode, expandedWidth);
    } else {
      // Save current as expanded width, then collapse
      saveExpandedWidth(width);
      setWidth(MIN_WIDTH);
      saveWidth(mode, MIN_WIDTH);
    }
  }, [collapsed, mode, width]);

  return {
    width,
    collapsed,
    isDragging,
    handleMouseDown,
    handleDoubleClick,
  };
}

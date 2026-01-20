'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type { PanelConfig, PanelType, AtlasLayout, PanelPosition } from '../types';
import { PANEL_DEFAULTS } from '../types';

const STORAGE_KEY = 'atlas-layouts';
const ACTIVE_LAYOUT_KEY = 'atlas-active-layout';
const PERSIST_DEBOUNCE_MS = 500;

/**
 * Creates a debounced function that delays invoking fn until after wait ms
 * have elapsed since the last time the debounced function was invoked.
 */
function debounce<T extends (...args: Parameters<T>) => void>(
  fn: T,
  wait: number
): { (...args: Parameters<T>): void; cancel: () => void } {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const debounced = (...args: Parameters<T>) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
      timeoutId = null;
    }, wait);
  };

  debounced.cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };

  return debounced;
}

function generateId(): string {
  return `panel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function getDefaultPosition(type: PanelType, existingPanels: PanelConfig[]): PanelPosition {
  const defaults = PANEL_DEFAULTS[type];
  // Cascade new panels slightly offset from existing ones
  const offset = existingPanels.length * 30;
  return {
    x: 20 + offset,
    y: 20 + offset,
    w: defaults.w,
    h: defaults.h,
  };
}

const DEFAULT_LAYOUT: AtlasLayout = {
  id: 'default',
  name: 'Default',
  panels: [
    // Left column: Watch + Quote
    {
      id: 'watch-default',
      type: 'watch',
      position: { x: 16, y: 16, w: 320, h: 320 },
      props: {},
    },
    {
      id: 'quote-default',
      type: 'quote',
      position: { x: 16, y: 352, w: 320, h: 280 },
      props: { symbol: 'BTCUSDT' },
    },
    // Center: Chart
    {
      id: 'chart-default',
      type: 'chart',
      position: { x: 352, y: 16, w: 520, h: 340 },
      props: { symbol: 'BTCUSDT' },
    },
    // Right column: News
    {
      id: 'news-default',
      type: 'news',
      position: { x: 888, y: 16, w: 340, h: 340 },
      props: {},
    },
    // Bottom: Matrix
    {
      id: 'matrix-default',
      type: 'matrix',
      position: { x: 352, y: 372, w: 876, h: 260 },
      props: {},
    },
  ],
};

export function useAtlasLayout() {
  const [panels, setPanels] = useState<PanelConfig[]>(DEFAULT_LAYOUT.panels);
  const [savedLayouts, setSavedLayouts] = useState<AtlasLayout[]>([]);
  const [activeLayoutName, setActiveLayoutName] = useState<string>('Default');
  const [focusedPanelId, setFocusedPanelId] = useState<string | null>(null);

  // O(1) panel lookup map - derived from panels array
  const panelMap = useMemo(() => {
    const map = new Map<string, PanelConfig>();
    for (const panel of panels) {
      map.set(panel.id, panel);
    }
    return map;
  }, [panels]);

  // Create debounced persist function with stable reference
  const debouncedPersistRef = useRef<ReturnType<typeof debounce<(layoutPanels: PanelConfig[], name: string) => void>> | null>(null);

  if (!debouncedPersistRef.current) {
    debouncedPersistRef.current = debounce((layoutPanels: PanelConfig[], name: string) => {
      try {
        const layout: AtlasLayout = { id: name.toLowerCase().replace(/\s+/g, '-'), name, panels: layoutPanels };
        localStorage.setItem(ACTIVE_LAYOUT_KEY, JSON.stringify(layout));
      } catch (e) {
        console.warn('Failed to persist layout:', e);
      }
    }, PERSIST_DEBOUNCE_MS);
  }

  const debouncedPersist = debouncedPersistRef.current;

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      debouncedPersistRef.current?.cancel();
    };
  }, []);

  // Load layouts from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const layouts: AtlasLayout[] = JSON.parse(stored);
        setSavedLayouts(layouts);
      }

      const activeLayout = localStorage.getItem(ACTIVE_LAYOUT_KEY);
      if (activeLayout) {
        const layout = JSON.parse(activeLayout) as AtlasLayout;
        setPanels(layout.panels);
        setActiveLayoutName(layout.name);
      }
    } catch (e) {
      console.warn('Failed to load Atlas layouts:', e);
    }
  }, []);

  // Persist active layout (debounced wrapper for external use)
  const persistLayout = useCallback((layoutPanels: PanelConfig[], name: string) => {
    debouncedPersist(layoutPanels, name);
  }, [debouncedPersist]);

  const addPanel = useCallback((type: PanelType, props: Record<string, unknown> = {}) => {
    setPanels((prev) => {
      const newPanel: PanelConfig = {
        id: generateId(),
        type,
        position: getDefaultPosition(type, prev),
        props,
      };
      const updated = [...prev, newPanel];
      persistLayout(updated, activeLayoutName);
      setFocusedPanelId(newPanel.id);
      return updated;
    });
  }, [activeLayoutName, persistLayout]);

  const removePanel = useCallback((panelId: string) => {
    setPanels((prev) => {
      const updated = prev.filter((p) => p.id !== panelId);
      persistLayout(updated, activeLayoutName);
      return updated;
    });
    if (focusedPanelId === panelId) {
      setFocusedPanelId(null);
    }
  }, [activeLayoutName, focusedPanelId, persistLayout]);

  const updatePanelPosition = useCallback((panelId: string, position: Partial<PanelPosition>) => {
    setPanels((prev) => {
      const updated = prev.map((p) =>
        p.id === panelId ? { ...p, position: { ...p.position, ...position } } : p
      );
      persistLayout(updated, activeLayoutName);
      return updated;
    });
  }, [activeLayoutName, persistLayout]);

  const updatePanelProps = useCallback((panelId: string, props: Record<string, unknown>) => {
    setPanels((prev) => {
      const updated = prev.map((p) =>
        p.id === panelId ? { ...p, props: { ...p.props, ...props } } : p
      );
      persistLayout(updated, activeLayoutName);
      return updated;
    });
  }, [activeLayoutName, persistLayout]);

  const bringToFront = useCallback((panelId: string) => {
    // Use panelMap for O(1) existence check
    if (!panelMap.has(panelId)) return;

    setPanels((prev) => {
      const panel = panelMap.get(panelId);
      if (!panel) return prev;
      const others = prev.filter((p) => p.id !== panelId);
      return [...others, panel];
    });
    setFocusedPanelId(panelId);
  }, [panelMap]);

  const saveLayout = useCallback((name: string) => {
    const layout: AtlasLayout = {
      id: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      panels,
    };
    setSavedLayouts((prev) => {
      const filtered = prev.filter((l) => l.name !== name);
      const updated = [...filtered, layout];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {
        console.warn('Failed to save layouts:', e);
      }
      return updated;
    });
    setActiveLayoutName(name);
    persistLayout(panels, name);
  }, [panels, persistLayout]);

  const loadLayout = useCallback((name: string) => {
    const layout = savedLayouts.find((l) => l.name === name);
    if (layout) {
      setPanels(layout.panels);
      setActiveLayoutName(name);
      persistLayout(layout.panels, name);
    }
  }, [savedLayouts, persistLayout]);

  const resetLayout = useCallback(() => {
    setPanels(DEFAULT_LAYOUT.panels);
    setActiveLayoutName('Default');
    persistLayout(DEFAULT_LAYOUT.panels, 'Default');
  }, [persistLayout]);

  const cycleFocus = useCallback(() => {
    if (panels.length === 0) return;
    // Use panelMap for O(1) validation of focusedPanelId
    const currentIndex = (focusedPanelId && panelMap.has(focusedPanelId))
      ? panels.findIndex((p) => p.id === focusedPanelId)
      : -1;
    const nextIndex = (currentIndex + 1) % panels.length;
    const nextPanel = panels[nextIndex];
    if (nextPanel) {
      setFocusedPanelId(nextPanel.id);
      bringToFront(nextPanel.id);
    }
  }, [panels, panelMap, focusedPanelId, bringToFront]);

  return {
    panels,
    panelMap,
    savedLayouts,
    activeLayoutName,
    focusedPanelId,
    addPanel,
    removePanel,
    updatePanelPosition,
    updatePanelProps,
    bringToFront,
    saveLayout,
    loadLayout,
    resetLayout,
    setFocusedPanelId,
    cycleFocus,
  };
}

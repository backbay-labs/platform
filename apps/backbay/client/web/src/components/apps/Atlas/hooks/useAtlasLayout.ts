'use client';

import { useState, useCallback, useEffect } from 'react';
import type { PanelConfig, PanelType, AtlasLayout, PanelPosition } from '../types';
import { PANEL_DEFAULTS } from '../types';

const STORAGE_KEY = 'atlas-layouts';
const ACTIVE_LAYOUT_KEY = 'atlas-active-layout';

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
    {
      id: 'watch-default',
      type: 'watch',
      position: { x: 20, y: 20, w: 300, h: 350 },
      props: {},
    },
    {
      id: 'news-default',
      type: 'news',
      position: { x: 340, y: 20, w: 350, h: 350 },
      props: {},
    },
  ],
};

export function useAtlasLayout() {
  const [panels, setPanels] = useState<PanelConfig[]>(DEFAULT_LAYOUT.panels);
  const [savedLayouts, setSavedLayouts] = useState<AtlasLayout[]>([]);
  const [activeLayoutName, setActiveLayoutName] = useState<string>('Default');
  const [focusedPanelId, setFocusedPanelId] = useState<string | null>(null);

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

  // Persist active layout
  const persistLayout = useCallback((layoutPanels: PanelConfig[], name: string) => {
    try {
      const layout: AtlasLayout = { id: name.toLowerCase().replace(/\s+/g, '-'), name, panels: layoutPanels };
      localStorage.setItem(ACTIVE_LAYOUT_KEY, JSON.stringify(layout));
    } catch (e) {
      console.warn('Failed to persist layout:', e);
    }
  }, []);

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
    setPanels((prev) => {
      const panel = prev.find((p) => p.id === panelId);
      if (!panel) return prev;
      const others = prev.filter((p) => p.id !== panelId);
      return [...others, panel];
    });
    setFocusedPanelId(panelId);
  }, []);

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
    const currentIndex = focusedPanelId ? panels.findIndex((p) => p.id === focusedPanelId) : -1;
    const nextIndex = (currentIndex + 1) % panels.length;
    const nextPanel = panels[nextIndex];
    if (nextPanel) {
      setFocusedPanelId(nextPanel.id);
      bringToFront(nextPanel.id);
    }
  }, [panels, focusedPanelId, bringToFront]);

  return {
    panels,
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

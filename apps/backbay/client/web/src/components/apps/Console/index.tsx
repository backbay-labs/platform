'use client';

import { useState, useCallback, useEffect, useRef, useMemo, Fragment } from 'react';
import styled from 'styled-components';
import dynamic from 'next/dynamic';
import { useIsWindowFocused } from '@/state/windowStore';
import { AppControlStrip } from '@/components/shared/AppControlStrip';
import {
  useNexusStore,
  useNexusItems,
  useNexusClusters,
  useActiveItems,
  useSprawlStack,
  useSprawledClusters,
  useGlobalLayoutMode,
  useFocusedItem,
  useFeedVisible,
  useOrderedClusterIds,
  useCarouselFocused,
  useActiveClusterId,
  nexusActions,
  type NexusItem,
  type NexusCluster,
  type LayoutMode,
} from '@/state/nexusStore';
import { DetailPanel } from './DetailPanel';
import { BreadcrumbGraph } from './BreadcrumbGraph';
import { ActivityFeed } from './ActivityFeed';
import {
  LAYOUT_METADATA,
  ALL_LAYOUT_MODES,
  getLayoutModeFromShortcut,
} from './layouts';

// Dynamic import for 3D canvas (avoid SSR)
const NexusCanvas = dynamic(
  () => import('./NexusCanvas').then(mod => ({ default: mod.NexusCanvas })),
  { ssr: false }
);

// =============================================================================
// Types
// =============================================================================

type ViewMode = 'galaxy' | 'grid';

interface ContextMenuState {
  x: number;
  y: number;
  itemId: string;
}

interface ConsoleProps {
  id: string;
}

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.mono};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  height: 48px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const HeaderLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0;
`;

const Breadcrumb = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

const BreadcrumbItem = styled.button<{ $active?: boolean }>`
  background: transparent;
  border: none;
  padding: 4px 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

const BreadcrumbSeparator = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  opacity: 0.5;
  font-size: 10px;
`;

const BreadcrumbWrapper = styled.div`
  position: relative;
  display: inline-flex;
`;

const HeaderRight = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const SearchButton = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBase};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }

  kbd {
    padding: 2px 6px;
    background: ${({ theme }) => theme.colors.bgSurface};
    border: 1px solid ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;
    font-size: 10px;
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const WindowControls = styled.div`
  display: flex;
  gap: 6px;
`;

const WindowControl = styled.div<{ $color: string }>`
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  opacity: 0.8;
  cursor: pointer;
  transition: opacity 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    opacity: 1;
  }
`;

const CanvasContainer = styled.div`
  flex: 1;
  min-height: 0; /* Critical: allows flex to constrain height for 3D canvas */
  position: relative;
  overflow: hidden;
`;

const StatusBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  height: 32px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const StatusLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const StatusItem = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;

  strong {
    color: ${({ theme }) => theme.colors.textBase};
    font-weight: ${({ theme }) => theme.fontWeights.semibold};
  }
`;

const StatusSeparator = styled.span`
  color: ${({ theme }) => theme.colors.borderMid};
`;

const StatusRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ViewToggle = styled.button`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBase};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

const FieldToggle = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: ${({ $active, theme }) => $active ? `${theme.colors.gold}15` : 'transparent'};
  border: 1px solid ${({ $active, theme }) => $active ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ $active, theme }) => $active ? theme.colors.gold : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }
`;

const ContextMenu = styled.div<{ $x: number; $y: number }>`
  position: fixed;
  top: ${({ $y }) => $y}px;
  left: ${({ $x }) => $x}px;
  min-width: 160px;
  padding: 4px 0;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  z-index: 1000;
`;

const ContextMenuItem = styled.button<{ $disabled?: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 12px;
  background: transparent;
  border: none;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme, $disabled }) =>
    $disabled ? theme.colors.textMuted : theme.colors.textBase};
  text-align: left;
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};
  transition: all 0.1s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover:not(:disabled) {
    background: ${({ theme, $disabled }) =>
      $disabled ? 'transparent' : theme.colors.bgRaised};
  }
`;

const ContextMenuIcon = styled.span`
  width: 16px;
  text-align: center;
  opacity: 0.7;
`;

const ContextMenuDivider = styled.div`
  height: 1px;
  margin: 4px 8px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const SearchOverlay = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(1, 1, 0, 0.8);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 120px;
  z-index: 100;
`;

const SearchModal = styled.div`
  width: 480px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
  overflow: hidden;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 16px 20px;
  background: transparent;
  border: none;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBase};
  outline: none;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const SearchHint = styled.div`
  padding: 12px 20px;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LayoutSwitcher = styled.div`
  position: relative;
  display: flex;
  align-items: center;
`;

const LayoutButton = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: ${({ $active, theme }) => $active ? `${theme.colors.gold}15` : 'transparent'};
  border: 1px solid ${({ $active, theme }) => $active ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ $active, theme }) => $active ? theme.colors.gold : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }

  .icon {
    font-size: 12px;
  }

  .shortcut {
    opacity: 0.6;
    font-size: 9px;
    margin-left: 2px;
  }
`;

const LayoutDropdown = styled.div<{ $visible: boolean }>`
  position: absolute;
  bottom: 100%;
  right: 0;
  margin-bottom: 4px;
  min-width: 220px;
  padding: 4px 0;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  visibility: ${({ $visible }) => ($visible ? 'visible' : 'hidden')};
  transform: translateY(${({ $visible }) => ($visible ? '0' : '4px')});
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  z-index: 100;
`;

const LayoutOption = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 12px;
  background: ${({ $active, theme }) => $active ? `${theme.colors.gold}10` : 'transparent'};
  border: none;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ $active, theme }) => $active ? theme.colors.gold : theme.colors.textBase};
  text-align: left;
  cursor: pointer;
  transition: all 0.1s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: -2px;
  }

  .left {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .icon {
    width: 16px;
    text-align: center;
    opacity: 0.8;
  }

  .shortcut {
    padding: 2px 6px;
    background: ${({ theme }) => theme.colors.bgVoid};
    border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 3px;
    font-size: 10px;
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const LayoutDropdownHeader = styled.div`
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 6px 12px 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin-bottom: 4px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const FeedToggle = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: ${({ $active, theme }) => ($active ? `${theme.colors.gold}15` : 'transparent')};
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textDim)};
  cursor: pointer;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.gold};
    outline-offset: 2px;
  }

  .shortcut {
    font-size: 9px;
    opacity: 0.6;
  }
`;

// =============================================================================
// Component
// =============================================================================

export function Console({ id }: ConsoleProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('galaxy');
  const [fieldVisible, setFieldVisible] = useState(true); // Quantum field visibility
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [layoutDropdownOpen, setLayoutDropdownOpen] = useState(false);
  const [detailPanelOpen, setDetailPanelOpen] = useState(false);
  const [hoveredBreadcrumbId, setHoveredBreadcrumbId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const layoutSwitcherRef = useRef<HTMLDivElement>(null);
  const breadcrumbHoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Get window focus state for AppControlStrip
  const isFocused = useIsWindowFocused(id);

  // Nexus store state - using Record<string, T> structure
  const itemsRecord = useNexusItems();
  const clustersRecord = useNexusClusters();
  const selectedIds = useNexusStore((s) => s.selectedIds);
  const setSelected = useNexusStore((s) => s.setSelected);
  const collapseCluster = useNexusStore((s) => s.collapseCluster);
  const collapseTopLayer = useNexusStore((s) => s.collapseTopLayer);
  const sprawlCluster = useNexusStore((s) => s.sprawlCluster);
  const setActiveCluster = useNexusStore((s) => s.setActiveCluster);
  const setLayoutMode = useNexusStore((s) => s.setLayoutMode);
  const focusItem = useNexusStore((s) => s.focusItem);
  const selectAllInFocusedCluster = useNexusStore((s) => s.selectAllInFocusedCluster);
  const archiveSelected = useNexusStore((s) => s.archiveSelected);
  const toggleFeedVisible = useNexusStore((s) => s.toggleFeedVisible);
  const activeItems = useActiveItems();
  const sprawlStack = useSprawlStack();
  const sprawledClusters = useSprawledClusters();
  const globalLayoutMode = useGlobalLayoutMode();
  const focusedItem = useFocusedItem();
  const feedVisible = useFeedVisible();
  const orderedClusterIds = useOrderedClusterIds();

  // Carousel state
  const carouselFocused = useCarouselFocused();
  const activeClusterId = useActiveClusterId();
  const setCarouselFocused = useNexusStore((s) => s.setCarouselFocused);
  const navigateCarousel = useNexusStore((s) => s.navigateCarousel);
  const confirmKeyboardSelection = useNexusStore((s) => s.confirmKeyboardSelection);

  // Open detail panel when an item is focused
  useEffect(() => {
    if (focusedItem) {
      setDetailPanelOpen(true);
    }
  }, [focusedItem]);

  // Convert records to arrays for counting
  const items = useMemo(() => Object.values(itemsRecord), [itemsRecord]);
  const clusters = useMemo(() => Object.values(clustersRecord), [clustersRecord]);

  // Calculate stats
  const clusterCount = clusters.length;
  const itemCount = items.length;
  const activeCount = activeItems.length;

  // Clear selection helper
  const clearSelection = useCallback(() => {
    setSelected([]);
  }, [setSelected]);

  // Keep carousel + sprawl stack in sync when navigating to a cluster from non-carousel controls.
  const focusSprawlCluster = useCallback((clusterId: string) => {
    const stackIndex = sprawlStack.indexOf(clusterId);
    if (stackIndex >= 0) {
      // Collapse everything above this cluster so it becomes the active (top) layer.
      const toCollapse = sprawlStack.slice(stackIndex + 1);
      [...toCollapse].reverse().forEach((id) => collapseCluster(id));
    }

    // If this cluster isn't the active carousel selection, activate it (rotates carousel + auto-sprawls).
    if (clusterId !== activeClusterId) {
      setActiveCluster(clusterId);
      return;
    }

    // If already active, ensure it is sprawled (but don't toggle-collapse).
    if (!clustersRecord[clusterId]?.sprawled) {
      sprawlCluster(clusterId);
    }
  }, [activeClusterId, collapseCluster, clustersRecord, setActiveCluster, sprawlCluster, sprawlStack]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip if user is typing in an input
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return;
      }

      // Home: Reset camera to default view
      if (e.key === 'Home') {
        e.preventDefault();
        nexusActions.requestCameraReset();
        return;
      }

      // Cmd+K: Open search
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }

      // Cmd+A: Select all items in focused cluster
      if ((e.metaKey || e.ctrlKey) && e.key === 'a') {
        e.preventDefault();
        selectAllInFocusedCluster();
        return;
      }

      // Escape: Close modals, unfocus carousel, collapse top layer, then clear selection
      // Priority order: search -> context menu -> layout dropdown -> detail panel -> carousel unfocus -> collapse top layer -> clear selection
      if (e.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          setSearchQuery('');
        } else if (contextMenu) {
          setContextMenu(null);
        } else if (layoutDropdownOpen) {
          setLayoutDropdownOpen(false);
        } else if (detailPanelOpen) {
          setDetailPanelOpen(false);
          focusItem(null);
        } else if (carouselFocused) {
          // Unfocus the carousel
          setCarouselFocused(false);
        } else if (sprawlStack.length > 0) {
          // Collapse the top-most sprawled layer
          collapseTopLayer();
        } else {
          clearSelection();
        }
        return;
      }

      // Arrow keys: Navigate carousel when focused (up/down for left-edge arc)
      if (
        carouselFocused &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const isPrev = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
        navigateCarousel(isPrev ? 'left' : 'right');
        return;
      }

      // Enter: When carousel is focused, confirm keyboard selection or toggle sprawl on active
      if (carouselFocused && e.key === 'Enter') {
        e.preventDefault();
        confirmKeyboardSelection();
        return;
      }

      // Delete / Backspace: Archive selected items
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          archiveSelected();
          return;
        }
      }

      // Space: Toggle activity feed
      if (e.key === ' ') {
        e.preventDefault();
        toggleFeedVisible();
        return;
      }

      // Enter: Drill into selected item or open focused item
      if (e.key === 'Enter') {
        e.preventDefault();
        if (selectedIds.length === 1) {
          const selectedItem = itemsRecord[selectedIds[0]];
          if (selectedItem) {
            // Focus the item (camera snap + detail panel)
            focusItem(selectedItem.id);
          }
        } else if (focusedItem) {
          // If item is already focused, trigger "open" action
          console.log('Open item:', focusedItem.id, focusedItem.type);
        }
        return;
      }

      // Tab: Focus the carousel (Shift+Tab unfocuses)
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) {
          // Shift+Tab: Unfocus carousel
          setCarouselFocused(false);
        } else {
          // Tab: Focus carousel for keyboard navigation
          setCarouselFocused(true);
        }
        return;
      }

      // Number keys 1-4: Focus cluster by index (only when no modifiers)
      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        const numKey = parseInt(e.key, 10);
        if (numKey >= 1 && numKey <= 4 && numKey <= orderedClusterIds.length) {
          e.preventDefault();
          const clusterId = orderedClusterIds[numKey - 1];
          focusSprawlCluster(clusterId);
          return;
        }

        // Layout shortcuts (G, F, L, R)
        const layoutMode = getLayoutModeFromShortcut(e.key);
        if (layoutMode) {
          e.preventDefault();
          setLayoutMode(layoutMode);
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    searchOpen,
    contextMenu,
    layoutDropdownOpen,
    detailPanelOpen,
    clearSelection,
    sprawlStack,
    collapseTopLayer,
    setLayoutMode,
    focusItem,
    selectedIds,
    itemsRecord,
    focusedItem,
    selectAllInFocusedCluster,
    archiveSelected,
    toggleFeedVisible,
    orderedClusterIds,
    focusSprawlCluster,
    carouselFocused,
    setCarouselFocused,
    navigateCarousel,
    confirmKeyboardSelection,
    activeClusterId,
  ]);

  // Close layout dropdown on click outside
  useEffect(() => {
    if (!layoutDropdownOpen) return;

    const handleClick = (e: MouseEvent) => {
      if (layoutSwitcherRef.current && !layoutSwitcherRef.current.contains(e.target as Node)) {
        setLayoutDropdownOpen(false);
      }
    };

    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, [layoutDropdownOpen]);

  // Focus search input when opened
  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  // Close context menu on click outside
  useEffect(() => {
    if (!contextMenu) return;

    const handleClick = () => setContextMenu(null);
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, [contextMenu]);

  // Handlers
  const handleSearchClick = useCallback(() => {
    setSearchOpen(true);
  }, []);

  const handleSearchClose = useCallback(() => {
    setSearchOpen(false);
    setSearchQuery('');
  }, []);

  const handleViewToggle = useCallback(() => {
    setViewMode((prev) => (prev === 'galaxy' ? 'grid' : 'galaxy'));
  }, []);

  const handleFieldToggle = useCallback(() => {
    setFieldVisible((prev) => !prev);
  }, []);

  const handleLayoutToggle = useCallback(() => {
    setLayoutDropdownOpen((prev) => !prev);
  }, []);

  const handleLayoutSelect = useCallback((mode: LayoutMode) => {
    setLayoutMode(mode);
    setLayoutDropdownOpen(false);
  }, [setLayoutMode]);

  // Handle breadcrumb click - collapse to that level
  const handleBreadcrumbClick = useCallback(
    (index: number) => {
      // If clicking NEXUS (index -1), collapse all
      if (index < 0) {
        // Collapse all sprawled clusters from top to bottom
        [...sprawlStack].reverse().forEach((id) => {
          collapseCluster(id);
        });
        return;
      }

      const clusterId = sprawlStack[index];
      if (!clusterId) return;
      focusSprawlCluster(clusterId);
    },
    [sprawlStack, collapseCluster, focusSprawlCluster]
  );

  const handleContextMenu = useCallback((itemId: string, x: number, y: number) => {
    setContextMenu({ itemId, x, y });
  }, []);

  // Handle breadcrumb hover - show mini-graph popup
  const handleBreadcrumbMouseEnter = useCallback((clusterId: string) => {
    // Clear any existing timeout
    if (breadcrumbHoverTimeoutRef.current) {
      clearTimeout(breadcrumbHoverTimeoutRef.current);
    }
    // Small delay to prevent flickering
    breadcrumbHoverTimeoutRef.current = setTimeout(() => {
      setHoveredBreadcrumbId(clusterId);
    }, 150);
  }, []);

  const handleBreadcrumbMouseLeave = useCallback(() => {
    // Clear any pending hover
    if (breadcrumbHoverTimeoutRef.current) {
      clearTimeout(breadcrumbHoverTimeoutRef.current);
    }
    // Delay hiding to allow moving to popup
    breadcrumbHoverTimeoutRef.current = setTimeout(() => {
      setHoveredBreadcrumbId(null);
    }, 200);
  }, []);

  // Keep popup open when mouse enters it
  const handleBreadcrumbGraphMouseEnter = useCallback(() => {
    if (breadcrumbHoverTimeoutRef.current) {
      clearTimeout(breadcrumbHoverTimeoutRef.current);
    }
  }, []);

  const handleBreadcrumbGraphMouseLeave = useCallback(() => {
    setHoveredBreadcrumbId(null);
  }, []);

  // Handle clicking a node in breadcrumb graph
  const handleBreadcrumbNodeClick = useCallback((itemId: string) => {
    setHoveredBreadcrumbId(null);
    focusItem(itemId);
  }, [focusItem]);

  // Handle clicking cluster header in breadcrumb graph - sprawl that cluster
  const handleBreadcrumbClusterClick = useCallback((clusterId: string) => {
    setHoveredBreadcrumbId(null);
    focusSprawlCluster(clusterId);
  }, [focusSprawlCluster]);

  // Get the hovered cluster for breadcrumb graph
  const hoveredBreadcrumbCluster: NexusCluster | null = hoveredBreadcrumbId
    ? clustersRecord[hoveredBreadcrumbId] ?? null
    : null;

  // Handle detail panel close
  const handleDetailPanelClose = useCallback(() => {
    setDetailPanelOpen(false);
    focusItem(null);
  }, [focusItem]);

  // Handle "Open" action from detail panel
  const handleDetailPanelOpen = useCallback((item: NexusItem) => {
    // TODO: Implement opening the item in its native application
    console.log('Open item:', item.id, item.type);
  }, []);

  // Handle clicking a related item in detail panel
  const handleRelatedItemClick = useCallback((itemId: string) => {
    // Focus the related item - camera will animate to it
    focusItem(itemId);
  }, [focusItem]);

  // Get store actions for context menu
  const toggleItemPinned = useNexusStore((s) => s.toggleItemPinned);
  const toggleItemArchived = useNexusStore((s) => s.toggleItemArchived);
  const closeItem = useNexusStore((s) => s.closeItem);

  const handleContextMenuAction = useCallback(
    (action: string) => {
      if (!contextMenu) return;

      switch (action) {
        case 'focus':
          // Focus on the item (snap camera + open detail panel)
          focusItem(contextMenu.itemId);
          break;
        case 'pin':
          toggleItemPinned(contextMenu.itemId);
          break;
        case 'archive':
          toggleItemArchived(contextMenu.itemId);
          break;
        case 'close':
          closeItem(contextMenu.itemId);
          break;
      }

      setContextMenu(null);
    },
    [contextMenu, focusItem, toggleItemPinned, toggleItemArchived, closeItem]
  );

  // Get item for context menu
  const contextMenuItem: NexusItem | null = contextMenu
    ? itemsRecord[contextMenu.itemId] ?? null
    : null;

  // Check if item is closeable (terminals and browser tabs can be closed)
  const isItemCloseable = contextMenuItem
    ? ['terminal', 'browser-tab', 'app-window'].includes(contextMenuItem.type)
    : false;

  // Check if item is pinned/archived for context menu display
  const isItemPinned = contextMenuItem?.pinned ?? false;
  const isItemArchived = contextMenuItem?.archived ?? false;

  return (
    <Container>
      <AppControlStrip
        windowId={id}
        glyph="◈"
        connectionStatus="live"
        isFocused={isFocused}
      />
      <Header>
        <HeaderLeft>
          {sprawlStack.length === 0 ? (
            <Title>Nexus</Title>
          ) : (
            <Breadcrumb>
              <BreadcrumbItem onClick={() => handleBreadcrumbClick(-1)}>
                NEXUS
              </BreadcrumbItem>
              {sprawledClusters.map((cluster, index) => (
                <Fragment key={cluster.id}>
                  <BreadcrumbSeparator>&gt;</BreadcrumbSeparator>
                  <BreadcrumbWrapper
                    onMouseEnter={() => handleBreadcrumbMouseEnter(cluster.id)}
                    onMouseLeave={handleBreadcrumbMouseLeave}
                  >
                    <BreadcrumbItem
                      $active={index === sprawledClusters.length - 1}
                      onClick={() => handleBreadcrumbClick(index)}
                    >
                      {cluster.name}
                    </BreadcrumbItem>
                    {hoveredBreadcrumbId === cluster.id && hoveredBreadcrumbCluster && (
                      <div
                        onMouseEnter={handleBreadcrumbGraphMouseEnter}
                        onMouseLeave={handleBreadcrumbGraphMouseLeave}
                      >
                        <BreadcrumbGraph
                          cluster={hoveredBreadcrumbCluster}
                          focusedItemId={focusedItem?.id ?? null}
                          onNodeClick={handleBreadcrumbNodeClick}
                          onClusterClick={handleBreadcrumbClusterClick}
                        />
                      </div>
                    )}
                  </BreadcrumbWrapper>
                </Fragment>
              ))}
            </Breadcrumb>
          )}
        </HeaderLeft>

        <HeaderRight>
          <SearchButton onClick={handleSearchClick} aria-label="Search items and clusters (Command K)">
            <kbd>&#8984;K</kbd>
            Search
          </SearchButton>
          <WindowControls role="group" aria-label="Window controls">
            <WindowControl $color="#ff5f57" role="button" aria-label="Close window" tabIndex={0} />
            <WindowControl $color="#febc2e" role="button" aria-label="Minimize window" tabIndex={0} />
            <WindowControl $color="#28c840" role="button" aria-label="Maximize window" tabIndex={0} />
          </WindowControls>
        </HeaderRight>
      </Header>

      <CanvasContainer>
        <NexusCanvas
          viewMode={viewMode}
          fieldVisible={fieldVisible}
          onItemSelect={(id, modifiers) => {
            if (!id) {
              // Clicked empty space
              clearSelection();
              return;
            }

            // Multi-select handling
            if (modifiers?.shiftKey) {
              // Shift+click: Add to selection
              if (!selectedIds.includes(id)) {
                setSelected([...selectedIds, id]);
              }
            } else if (modifiers?.metaKey || modifiers?.ctrlKey) {
              // Cmd/Ctrl+click: Toggle selection
              if (selectedIds.includes(id)) {
                setSelected(selectedIds.filter((sid) => sid !== id));
              } else {
                setSelected([...selectedIds, id]);
              }
            } else {
              // Simple click: Select only this item
              setSelected([id]);
            }
          }}
          onItemRightClick={(id, event) => handleContextMenu(id, event.clientX, event.clientY)}
        />
      </CanvasContainer>

      <StatusBar>
        <StatusLeft>
          <StatusItem>
            Clusters: <strong>{clusterCount}</strong>
          </StatusItem>
          <StatusSeparator>|</StatusSeparator>
          <StatusItem>
            Items: <strong>{itemCount}</strong>
          </StatusItem>
          <StatusSeparator>|</StatusSeparator>
          <StatusItem>
            Active: <strong>{activeCount}</strong>
          </StatusItem>
        </StatusLeft>

        <StatusRight>
          <LayoutSwitcher ref={layoutSwitcherRef}>
            <LayoutButton
              onClick={handleLayoutToggle}
              $active={layoutDropdownOpen}
              aria-label={`Current layout: ${LAYOUT_METADATA[globalLayoutMode].name}. Press to change layout.`}
              aria-expanded={layoutDropdownOpen}
              aria-haspopup="listbox"
            >
              <span className="icon">{LAYOUT_METADATA[globalLayoutMode].icon}</span>
              {LAYOUT_METADATA[globalLayoutMode].name}
              <span className="shortcut">{LAYOUT_METADATA[globalLayoutMode].shortcut}</span>
            </LayoutButton>
            <LayoutDropdown $visible={layoutDropdownOpen}>
              <LayoutDropdownHeader>Layout Mode</LayoutDropdownHeader>
              {ALL_LAYOUT_MODES.map((mode) => {
                const meta = LAYOUT_METADATA[mode];
                return (
                  <LayoutOption
                    key={mode}
                    $active={mode === globalLayoutMode}
                    onClick={() => handleLayoutSelect(mode)}
                  >
                    <span className="left">
                      <span className="icon">{meta.icon}</span>
                      {meta.name}
                    </span>
                    <span className="shortcut">{meta.shortcut}</span>
                  </LayoutOption>
                );
              })}
            </LayoutDropdown>
          </LayoutSwitcher>
          <FeedToggle
            $active={feedVisible}
            onClick={toggleFeedVisible}
            aria-label={`Activity feed ${feedVisible ? 'visible' : 'hidden'}. Press Space to toggle.`}
            aria-pressed={feedVisible}
          >
            {'\u25B6'} Feed <span className="shortcut">Space</span>
          </FeedToggle>
          <FieldToggle
            $active={fieldVisible}
            onClick={handleFieldToggle}
            aria-label={`Quantum field ${fieldVisible ? 'visible' : 'hidden'}. Press to toggle.`}
            aria-pressed={fieldVisible}
          >
            &#x25A6; Field
          </FieldToggle>
          <ViewToggle
            onClick={handleViewToggle}
            aria-label={`Current view mode: ${viewMode}. Press to switch.`}
          >
            View: {viewMode.charAt(0).toUpperCase() + viewMode.slice(1)} &#x25BE;
          </ViewToggle>
        </StatusRight>
      </StatusBar>

      {/* Search overlay */}
      {searchOpen && (
        <SearchOverlay onClick={handleSearchClose}>
          <SearchModal onClick={(e) => e.stopPropagation()}>
            <SearchInput
              ref={searchInputRef}
              type="text"
              placeholder="Search items, clusters, or commands..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <SearchHint>
              Type to search. Press Escape to close.
            </SearchHint>
          </SearchModal>
        </SearchOverlay>
      )}

      {/* Context menu */}
      {contextMenu && (
        <ContextMenu $x={contextMenu.x} $y={contextMenu.y}>
          <ContextMenuItem onClick={() => handleContextMenuAction('focus')}>
            <ContextMenuIcon>{'\u25CE'}</ContextMenuIcon>
            Focus
          </ContextMenuItem>
          <ContextMenuItem onClick={() => handleContextMenuAction('pin')}>
            <ContextMenuIcon>{'\u{1F4CC}'}</ContextMenuIcon>
            {isItemPinned ? 'Unpin' : 'Pin'}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => handleContextMenuAction('archive')}>
            <ContextMenuIcon>{'\u{1F4C1}'}</ContextMenuIcon>
            {isItemArchived ? 'Unarchive' : 'Archive'}
          </ContextMenuItem>
          <ContextMenuDivider />
          <ContextMenuItem
            onClick={() => handleContextMenuAction('close')}
            $disabled={!isItemCloseable}
          >
            <ContextMenuIcon>{'\u2715'}</ContextMenuIcon>
            Close
          </ContextMenuItem>
        </ContextMenu>
      )}

      {/* Detail panel - slides in from right when item is focused */}
      <DetailPanel
        isOpen={detailPanelOpen}
        onClose={handleDetailPanelClose}
        onOpen={handleDetailPanelOpen}
        onRelatedClick={handleRelatedItemClick}
      />

      {/* Activity feed - slides in from right */}
      <ActivityFeed
        isOpen={feedVisible}
        onClose={toggleFeedVisible}
        onItemClick={handleRelatedItemClick}
      />
    </Container>
  );
}

export default Console;

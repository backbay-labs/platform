'use client';

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useProcessStore } from '@/state/processStore';
import { useUiStore } from '@/state/uiStore';
import { allApps, type DesktopIconConfig } from '@/state/processRegistry';
import { useRecentApps } from '@/hooks/useRecentApps';
import { useIntercepts } from '@/hooks/useIntercepts';
import { InterceptsPanel } from './InterceptsPanel';
import { OperatorHeader } from './OperatorHeader';
import { IncantationPlaceholder } from './IncantationPlaceholder';
import { BackbayIcon } from '@/components/icons/BackbayIcon';
import { AppGlyph } from '@/components/icons/AppGlyph';
import { GridGlyph, VaultGlyph, PurseGlyph } from '@/components/icons/BackbayGlyphs';
import { usePurseStore } from '@/state/purseStore';
import type { Intercept } from '@/content/intercepts';

// ============================================================================
// Styled Components - Gothic Industrial Aesthetic
// ============================================================================

const Overlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 8999;
`;

const MenuContainer = styled(motion.nav)`
  position: fixed;
  bottom: ${({ theme }) => theme.spacing.taskbarHeight};
  left: 8px;
  display: flex;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 2px solid ${({ theme }) => theme.colors.borderMid};
  border-bottom: none;
  border-radius: 2px 2px 0 0;
  z-index: 9001;
  overflow: hidden;
  box-shadow:
    0 -4px 24px rgba(0, 0, 0, 0.6),
    inset 0 1px 0 rgba(212, 168, 75, 0.1);
`;

// Sidebar - Gothic reliquary panel style
const Sidebar = styled.div<{ $expanded: boolean }>`
  width: ${({ $expanded }) => ($expanded ? '160px' : '52px')};
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 2px solid ${({ theme }) => theme.colors.borderMid};
  display: flex;
  flex-direction: column;
  transition: width 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
  position: relative;

  /* Gold accent line at top */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(
      90deg,
      transparent,
      ${({ theme }) => theme.colors.gold}40,
      ${({ theme }) => theme.colors.gold},
      ${({ theme }) => theme.colors.gold}40,
      transparent
    );
  }
`;

const SidebarSection = styled.div`
  padding: 12px 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const SidebarDivider = styled.div`
  height: 1px;
  margin: 0 12px;
  background: linear-gradient(
    90deg,
    transparent,
    ${({ theme }) => theme.colors.borderMid},
    transparent
  );
`;

const SidebarBottom = styled.div`
  margin-top: auto;
  background: linear-gradient(
    180deg,
    rgba(212, 168, 75, 0.06) 0%,
    rgba(212, 168, 75, 0.12) 100%
  );
  border-top: 1px solid ${({ theme }) => theme.colors.gold}40;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;

  /* Gold accent line at top */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 8px;
    right: 8px;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent,
      ${({ theme }) => theme.colors.gold}60,
      transparent
    );
  }
`;

const SidebarBottomToggle = styled.button<{ $expanded: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  background: transparent;
  border: none;
  cursor: pointer;
  color: ${({ theme }) => theme.colors.gold};
  opacity: 0.6;
  transition: all 0.2s ease;

  &:hover {
    opacity: 1;
  }

  svg {
    width: 12px;
    height: 12px;
    transition: transform 0.25s ease;
    transform: rotate(${({ $expanded }) => ($expanded ? '180deg' : '0deg')});
  }
`;

const SidebarBottomContent = styled(motion.div)`
  padding: 4px 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 0;
`;

const QuickAccessDivider = styled.div`
  height: 1px;
  margin: 4px 10px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(120, 30, 30, 0.5),
    transparent
  );
`;

// Quick access button for Vault/Purse - deep crimson accent
const QuickAccessButton = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  width: 100%;
  border-radius: 2px;
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
  white-space: nowrap;
  overflow: hidden;
  position: relative;

  &:hover {
    background: rgba(120, 30, 30, 0.2);
    border-color: rgba(120, 30, 30, 0.35);
  }

  /* Active state */
  ${({ $active }) =>
    $active &&
    `
    background: rgba(120, 30, 30, 0.25);
    border-color: rgba(120, 30, 30, 0.4);
  `}

  /* Connected wallet indicator glow */
  ${({ $hasIndicator }) =>
    $hasIndicator &&
    `
    &::after {
      content: '';
      position: absolute;
      right: 10px;
      top: 50%;
      transform: translateY(-50%);
      width: 6px;
      height: 6px;
      background: #8b2020;
      border-radius: 50%;
      box-shadow: 0 0 8px #8b2020;
    }
  `}
`;

const QuickAccessIcon = styled.span<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: ${({ $active }) => ($active ? '#a33030' : '#8b2020')};
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  transition: all 0.2s ease;

  ${QuickAccessButton}:hover & {
    color: #c04040;
    filter: drop-shadow(0 0 6px rgba(120, 30, 30, 0.6));
  }
`;

const QuickAccessLabel = styled(motion.span)`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  color: #8b2020;
  text-transform: uppercase;

  ${QuickAccessButton}:hover & {
    color: #c04040;
    text-shadow: 0 0 8px rgba(120, 30, 30, 0.5);
  }
`;

const SidebarButton = styled.button<{ $active?: boolean; $danger?: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  width: 100%;
  border-radius: 2px;
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
  white-space: nowrap;
  overflow: hidden;

  &:hover {
    background: ${({ $danger }) =>
      $danger ? 'rgba(180, 60, 60, 0.15)' : 'rgba(212, 168, 75, 0.08)'};
    border-color: ${({ $danger, theme }) =>
      $danger ? 'rgba(180, 60, 60, 0.3)' : theme.colors.borderMid};
  }
`;

const SidebarIcon = styled.span<{ $active?: boolean; $danger?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: ${({ $active, $danger, theme }) =>
    $danger ? '#b84040' : $active ? theme.colors.gold : theme.colors.textDim};
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  transition: color 0.2s ease, text-shadow 0.2s ease;

  ${SidebarButton}:hover & {
    color: ${({ $danger, theme }) => ($danger ? '#e07070' : theme.colors.gold)};
    text-shadow: ${({ $danger }) =>
      $danger ? '0 0 8px rgba(224, 112, 112, 0.4)' : '0 0 8px rgba(212, 168, 75, 0.4)'};
  }
`;

const SidebarLabel = styled(motion.span)`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.03em;
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;

  ${SidebarButton}:hover & {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

// Main Content
const MainContent = styled.div`
  width: 360px;
  max-height: 540px;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgBase};
`;

// Search - Industrial input style with corner accents
const SearchContainer = styled.div`
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SearchInputWrapper = styled.div`
  position: relative;

  /* Corner accents on focus */
  &::before {
    content: '';
    position: absolute;
    top: -1px;
    left: -1px;
    right: -1px;
    bottom: -1px;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.2s ease;
    background:
      /* Top-left corner */
      linear-gradient(to right, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 0 0,
      linear-gradient(to bottom, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 0 0,
      /* Top-right corner */
      linear-gradient(to left, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 100% 0,
      linear-gradient(to bottom, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 100% 0,
      /* Bottom-left corner */
      linear-gradient(to right, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 0 100%,
      linear-gradient(to top, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 0 100%,
      /* Bottom-right corner */
      linear-gradient(to left, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 100% 100%,
      linear-gradient(to top, ${({ theme }) => theme.colors.gold} 8px, transparent 8px) 100% 100%;
    background-repeat: no-repeat;
    background-size: 10px 1px, 1px 10px;
    border-radius: 2px;
  }

  &:focus-within::before {
    opacity: 1;
  }
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 12px 40px 12px 14px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  outline: none;
  transition: all 0.2s ease;

  &::placeholder {
    /* Hide native placeholder - we use overlay instead */
    color: transparent;
  }

  &:focus {
    background: ${({ theme }) => theme.colors.bgSurface};
  }
`;

// Ornamental search sigil
const SearchSigil = styled.div`
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  pointer-events: none;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.6;
  transition: opacity 0.2s ease, color 0.2s ease;

  ${SearchInputWrapper}:focus-within & {
    color: ${({ theme }) => theme.colors.gold};
    opacity: 0.8;
  }

  svg {
    width: 100%;
    height: 100%;
  }
`;

// Sections
const ScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px 0;

  &::-webkit-scrollbar {
    width: 8px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border: 2px solid ${({ theme }) => theme.colors.bgVoid};

    &:hover {
      background: ${({ theme }) => theme.colors.textMuted};
    }
  }
`;

const Section = styled.div`
  padding: 0 16px;
  margin-bottom: 20px;

  &:last-child {
    margin-bottom: 12px;
  }
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 10px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin-bottom: 12px;
`;

const SectionTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const SectionAction = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  background: none;
  border: none;
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 4px 8px;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    text-shadow: 0 0 8px ${({ theme }) => theme.colors.goldGlow};
  }
`;

// App Grid - Gothic icon arrangement
const AppGrid = styled(motion.div)`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
`;

const AppButton = styled(motion.button)<{ $selected: boolean; $running: boolean; $pinned?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px 8px;
  border-radius: 2px;
  background: ${({ $selected }) =>
    $selected ? 'rgba(212, 168, 75, 0.1)' : 'transparent'};
  border: 1px solid ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;
  position: relative;

  &:hover {
    background: rgba(212, 168, 75, 0.08);
    border-color: ${({ theme }) => theme.colors.borderMid};
  }

  /* Pinned indicator - small pin icon in corner */
  ${({ $pinned, theme }) =>
    $pinned &&
    `
    &::before {
      content: '';
      position: absolute;
      top: 4px;
      right: 4px;
      width: 10px;
      height: 10px;
      border: 1px solid ${theme.colors.borderMid};
      background:
        linear-gradient(135deg, transparent 45%, ${theme.colors.goldDim} 45%, ${theme.colors.goldDim} 55%, transparent 55%);
      opacity: 0.7;
    }
  `}

  /* Running indicator - gold dot with glow */
  ${({ $running, theme }) =>
    $running &&
    `
    &::after {
      content: '';
      position: absolute;
      bottom: 6px;
      left: 50%;
      transform: translateX(-50%);
      width: 6px;
      height: 6px;
      background: ${theme.colors.gold};
      border-radius: 50%;
      box-shadow: 0 0 8px ${theme.colors.gold};
    }
  `}
`;

const AppIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  color: ${({ theme }) => theme.colors.textBase};
  transition: all 0.15s ease;

  ${AppButton}:hover & {
    color: ${({ theme }) => theme.colors.gold};
    text-shadow: 0 0 12px rgba(212, 168, 75, 0.3);
  }
`;

const AppLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.textDim};
  text-align: center;
  line-height: 1.3;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-transform: uppercase;

  ${AppButton}:hover & {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

// Recent list - Gothic list style
const RecentList = styled(motion.div)`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const RecentItem = styled(motion.button)<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 2px;
  background: ${({ $selected }) =>
    $selected ? 'rgba(212, 168, 75, 0.1)' : 'transparent'};
  border: 1px solid ${({ $selected, theme }) =>
    $selected ? theme.colors.borderMid : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;
  text-align: left;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    border-color: ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const RecentIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const RecentLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RecentMeta = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

// All Apps Link
const AllAppsLink = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 12px 16px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    border-color: ${({ theme }) => theme.colors.borderMid};
  }
`;

const AllAppsText = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};

  ${AllAppsLink}:hover & {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const AllAppsArrow = styled.span`
  font-size: 14px;
  color: ${({ theme }) => theme.colors.textMuted};

  ${AllAppsLink}:hover & {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// ============================================================================
// Animation Variants
// ============================================================================

const containerVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.25,
      ease: [0.25, 0.46, 0.45, 0.94] as [number, number, number, number],
      staggerChildren: 0.04,
      delayChildren: 0.1,
    },
  },
  exit: {
    opacity: 0,
    y: 10,
    transition: { duration: 0.15 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2 },
  },
};

// ============================================================================
// Component
// ============================================================================

interface StartMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export function StartMenu({ isOpen, onClose }: StartMenuProps) {
  const openProcess = useProcessStore((state) => state.open);
  const processesMap = useProcessStore((state) => state.processes);
  const sidebarApps = useUiStore((state) => state.sidebarApps);
  const addSidebarApp = useUiStore((state) => state.addSidebarApp);
  const removeSidebarApp = useUiStore((state) => state.removeSidebarApp);
  const { recentApps, addRecentApp, clearRecentApps } = useRecentApps();
  const { clearanceLevel, getNextIntercept } = useIntercepts();

  // Purse state
  const isPurseOpen = usePurseStore((state) => state.isOpen);
  const togglePurse = usePurseStore((state) => state.toggle);
  const purseConnections = usePurseStore((state) => state.connections);
  const hasWallet = Object.keys(purseConnections).length > 0;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [showAllApps, setShowAllApps] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [quickAccessOpen, setQuickAccessOpen] = useState(false);

  const menuRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Check if an app is pinned to sidebar
  const isAppPinned = useCallback(
    (appId: string) => sidebarApps.some((a) => a.id === appId),
    [sidebarApps]
  );

  // Toggle pin status for an app
  const togglePinApp = useCallback(
    (app: DesktopIconConfig) => {
      if (isAppPinned(app.id)) {
        removeSidebarApp(app.id);
      } else {
        addSidebarApp({
          id: app.id,
          processId: app.processId,
          icon: app.icon,
          label: app.label,
        });
      }
    },
    [isAppPinned, addSidebarApp, removeSidebarApp]
  );

  // Handle opening Brief window from InterceptsPanel
  const handleOpenBrief = useCallback((intercept: Intercept) => {
    openProcess('brief', { interceptId: intercept.id });
  }, [openProcess]);

  // Get running process IDs
  const runningProcessIds = useMemo(() => {
    return new Set(Array.from(processesMap.values()).map((p) => p.processId));
  }, [processesMap]);

  // Filter apps based on search
  const filteredApps = useMemo(() => {
    if (!searchQuery.trim()) return allApps;
    const query = searchQuery.toLowerCase();
    return allApps.filter(
      (app) =>
        app.label.toLowerCase().includes(query) ||
        app.processId.toLowerCase().includes(query)
    );
  }, [searchQuery]);

  // Build navigable items list for keyboard nav
  const navigableItems = useMemo(() => {
    const items: DesktopIconConfig[] = [];

    if (searchQuery) {
      items.push(...filteredApps);
    } else if (showAllApps) {
      items.push(...allApps);
    } else {
      // Home view - only recent apps (Intercepts panel handles its own interaction)
      recentApps.forEach((recent) => {
        const app = allApps.find(
          (a) => a.id === recent.id || (a.documentId && a.documentId === recent.documentId)
        );
        if (app) items.push(app);
      });
    }

    return items;
  }, [searchQuery, filteredApps, showAllApps, recentApps]);

  // Focus search on open and get new intercept
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setSelectedIndex(-1);
      setShowAllApps(false);
      setTimeout(() => searchInputRef.current?.focus(), 100);
      // Get a new intercept on each menu open
      getNextIntercept();
    }
  }, [isOpen, getNextIntercept]);

  // Handle click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setTimeout(onClose, 0);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          onClose();
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) =>
            prev < navigableItems.length - 1 ? prev + 1 : 0
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) =>
            prev > 0 ? prev - 1 : navigableItems.length - 1
          );
          break;
        case 'ArrowRight':
          e.preventDefault();
          setSelectedIndex((prev) => {
            const newIndex = prev + 4;
            return newIndex < navigableItems.length ? newIndex : prev;
          });
          break;
        case 'ArrowLeft':
          e.preventDefault();
          setSelectedIndex((prev) => {
            const newIndex = prev - 4;
            return newIndex >= 0 ? newIndex : prev;
          });
          break;
        case 'Enter':
          if (selectedIndex >= 0 && selectedIndex < navigableItems.length) {
            handleAppClick(navigableItems[selectedIndex]);
          }
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, selectedIndex, navigableItems]);

  const handleAppClick = useCallback(
    (app: DesktopIconConfig) => {
      const args: Record<string, unknown> = {};
      if (app.documentId) {
        args.documentId = app.documentId;
      }

      addRecentApp({
        id: app.id,
        processId: app.processId,
        label: app.label,
        icon: app.icon,
        documentId: app.documentId,
      });

      openProcess(app.processId, args);
      onClose();
    },
    [openProcess, onClose, addRecentApp]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <Overlay
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          />
          <MenuContainer
            ref={menuRef}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            {/* Sidebar - Reliquary Panel */}
            <Sidebar
              $expanded={sidebarExpanded}
              onMouseEnter={() => setSidebarExpanded(true)}
              onMouseLeave={() => setSidebarExpanded(false)}
            >
              <SidebarSection>
                <SidebarButton
                  $active={!showAllApps && !searchQuery}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllApps(false);
                    setSearchQuery('');
                  }}
                >
                  <SidebarIcon $active={!showAllApps && !searchQuery}><BackbayIcon size={18} /></SidebarIcon>
                  <AnimatePresence>
                    {sidebarExpanded && (
                      <SidebarLabel
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.15, delay: 0 }}
                      >
                        Home
                      </SidebarLabel>
                    )}
                  </AnimatePresence>
                </SidebarButton>

                <SidebarButton
                  $active={showAllApps}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllApps(true);
                    setSearchQuery('');
                  }}
                >
                  <SidebarIcon $active={showAllApps}>
                    <GridGlyph size={16} />
                  </SidebarIcon>
                  <AnimatePresence>
                    {sidebarExpanded && (
                      <SidebarLabel
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.15, delay: 0.03 }}
                      >
                        All Apps
                      </SidebarLabel>
                    )}
                  </AnimatePresence>
                </SidebarButton>
              </SidebarSection>

              <SidebarDivider />

              <SidebarSection>
                {sidebarApps.map((app, index) => (
                  <SidebarButton
                    key={app.id}
                    onClick={() => {
                      const fullApp = allApps.find(a => a.processId === app.processId);
                      if (fullApp) handleAppClick(fullApp);
                      else openProcess(app.processId, {});
                      onClose();
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      removeSidebarApp(app.id);
                    }}
                    title={sidebarExpanded ? undefined : `${app.label} (right-click to unpin)`}
                  >
                  <SidebarIcon>
                    <AppGlyph name={app.icon} size={16} />
                  </SidebarIcon>
                    <AnimatePresence>
                      {sidebarExpanded && (
                        <SidebarLabel
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -8 }}
                          transition={{ duration: 0.15, delay: 0.06 + index * 0.03 }}
                        >
                          {app.label}
                        </SidebarLabel>
                      )}
                    </AnimatePresence>
                  </SidebarButton>
                ))}
              </SidebarSection>

              <SidebarBottom>
                <SidebarBottomToggle
                  $expanded={quickAccessOpen}
                  onClick={() => setQuickAccessOpen(!quickAccessOpen)}
                  title={quickAccessOpen ? 'Collapse' : 'Expand'}
                >
                  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M2 4.5L6 8.5L10 4.5" />
                  </svg>
                </SidebarBottomToggle>

                <AnimatePresence initial={false}>
                  {quickAccessOpen && (
                    <SidebarBottomContent
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: 'easeInOut' }}
                    >
                      {/* Vault - File System */}
                      <QuickAccessButton
                        $active={runningProcessIds.has('vault')}
                        onClick={() => {
                          openProcess('vault', {});
                          onClose();
                        }}
                        title={sidebarExpanded ? undefined : 'Vault'}
                      >
                        <QuickAccessIcon $active={runningProcessIds.has('vault')}>
                          <VaultGlyph size={17} />
                        </QuickAccessIcon>
                        <AnimatePresence>
                          {sidebarExpanded && (
                            <QuickAccessLabel
                              initial={{ opacity: 0, x: -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.15, delay: 0.1 }}
                            >
                              Vault
                            </QuickAccessLabel>
                          )}
                        </AnimatePresence>
                      </QuickAccessButton>

                      <QuickAccessDivider />

                      {/* Purse - Wallet */}
                      <QuickAccessButton
                        $active={isPurseOpen}
                        onClick={() => {
                          togglePurse();
                          onClose();
                        }}
                        title={sidebarExpanded ? undefined : 'Purse'}
                      >
                        <QuickAccessIcon $active={isPurseOpen}>
                          <PurseGlyph size={17} />
                        </QuickAccessIcon>
                        <AnimatePresence>
                          {sidebarExpanded && (
                            <QuickAccessLabel
                              initial={{ opacity: 0, x: -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.15, delay: 0.13 }}
                            >
                              Purse
                            </QuickAccessLabel>
                          )}
                        </AnimatePresence>
                      </QuickAccessButton>
                    </SidebarBottomContent>
                  )}
                </AnimatePresence>
              </SidebarBottom>
            </Sidebar>

            {/* Main Content */}
            <MainContent>
              {/* Operator Identity Panel */}
              <OperatorHeader clearanceLevel={clearanceLevel} />

              {/* Search with Incantation Placeholder */}
              <SearchContainer>
                <SearchInputWrapper>
                  <SearchInput
                    ref={searchInputRef}
                    type="text"
                    aria-label="Search markets, listings, realms"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSelectedIndex(-1);
                    }}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setSearchFocused(false)}
                  />
                  <IncantationPlaceholder
                    value={searchQuery}
                    isFocused={searchFocused}
                    focusBehavior="fade"
                    fontSize={12}
                    padding="12px 14px"
                    onClick={() => searchInputRef.current?.focus()}
                  />
                  {/* Ornamental search sigil */}
                  <SearchSigil>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      {/* Outer eye/lens shape */}
                      <ellipse cx="10" cy="10" rx="7" ry="7" />
                      {/* Inner circle - pupil */}
                      <circle cx="10" cy="10" r="3" />
                      {/* Center dot */}
                      <circle cx="10" cy="10" r="1" fill="currentColor" stroke="none" />
                      {/* Handle with crossbar */}
                      <line x1="15" y1="15" x2="22" y2="22" strokeLinecap="round" />
                      <line x1="18" y1="17" x2="20" y2="19" strokeLinecap="round" opacity="0.5" />
                      {/* Cardinal points on lens */}
                      <line x1="10" y1="3" x2="10" y2="5" strokeLinecap="round" opacity="0.4" />
                      <line x1="10" y1="15" x2="10" y2="17" strokeLinecap="round" opacity="0.4" />
                      <line x1="3" y1="10" x2="5" y2="10" strokeLinecap="round" opacity="0.4" />
                      <line x1="15" y1="10" x2="17" y2="10" strokeLinecap="round" opacity="0.4" />
                    </svg>
                  </SearchSigil>
                </SearchInputWrapper>
              </SearchContainer>

              {/* Content */}
              <ScrollArea>
                {searchQuery ? (
                  <Section>
                    <SectionHeader>
                      <SectionTitle>
                        Query Results ({filteredApps.length})
                      </SectionTitle>
                    </SectionHeader>
                    <AppGrid>
                      {filteredApps.map((app, index) => (
                        <AppButton
                          key={app.id}
                          variants={itemVariants}
                          $selected={selectedIndex === index}
                          $running={runningProcessIds.has(app.processId)}
                          $pinned={isAppPinned(app.id)}
                          onClick={() => handleAppClick(app)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            togglePinApp(app);
                          }}
                          onMouseEnter={() => setSelectedIndex(index)}
                          title="Right-click to pin/unpin from sidebar"
                        >
                          <AppIcon>
                            <AppGlyph name={app.icon} size={24} />
                          </AppIcon>
                          <AppLabel>{app.label}</AppLabel>
                        </AppButton>
                      ))}
                    </AppGrid>
                    {filteredApps.length === 0 && (
                      <SectionTitle style={{ padding: '24px', textAlign: 'center', display: 'block' }}>
                        No systems found
                      </SectionTitle>
                    )}
                  </Section>
                ) : showAllApps ? (
                  <Section key="all-apps">
                    <SectionHeader>
                      <SectionTitle>All Systems ({allApps.length})</SectionTitle>
                      <SectionAction style={{ cursor: 'default' }}>
                        Right-click to pin
                      </SectionAction>
                    </SectionHeader>
                    <AppGrid
                      initial={false}
                      animate={{ opacity: 1 }}
                    >
                      {allApps.map((app, index) => (
                        <AppButton
                          key={app.id}
                          initial={false}
                          $selected={selectedIndex === index}
                          $running={runningProcessIds.has(app.processId)}
                          $pinned={isAppPinned(app.id)}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAppClick(app);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            togglePinApp(app);
                          }}
                          onMouseEnter={() => setSelectedIndex(index)}
                          title="Right-click to pin/unpin from sidebar"
                        >
                          <AppIcon>
                            <AppGlyph name={app.icon} size={24} />
                          </AppIcon>
                          <AppLabel>{app.label}</AppLabel>
                        </AppButton>
                      ))}
                    </AppGrid>
                  </Section>
                ) : (
                  <>
                    {/* Intercepts Panel - Living ARG Feed */}
                    <Section>
                      <InterceptsPanel onOpenBrief={handleOpenBrief} />
                    </Section>

                    {/* Recent */}
                    {recentApps.length > 0 && (
                      <Section>
                        <SectionHeader>
                          <SectionTitle>Recent</SectionTitle>
                          <SectionAction onClick={clearRecentApps}>
                            Clear
                          </SectionAction>
                        </SectionHeader>
                        <RecentList>
                          {recentApps.map((recent, index) => {
                            return (
                              <RecentItem
                                key={`${recent.id}-${recent.documentId || ''}`}
                                variants={itemVariants}
                                $selected={selectedIndex === index}
                                onClick={() => {
                                  const app = allApps.find(
                                    (a) => a.id === recent.id || a.documentId === recent.documentId
                                  );
                                  if (app) handleAppClick(app);
                                }}
                                onMouseEnter={() => setSelectedIndex(index)}
                              >
                                <RecentIcon>
                                  <AppGlyph name={recent.icon} size={16} />
                                </RecentIcon>
                                <RecentLabel>{recent.label}</RecentLabel>
                                <RecentMeta>Dossier</RecentMeta>
                              </RecentItem>
                            );
                          })}
                        </RecentList>
                      </Section>
                    )}

                    {/* Exchange CTA */}
                    <Section>
                      <AllAppsLink onClick={() => {
                        openProcess('exchange');
                        onClose();
                      }}>
                        <AllAppsText>Sell your Industry!</AllAppsText>
                        <AllAppsArrow>→</AllAppsArrow>
                      </AllAppsLink>
                    </Section>
                  </>
                )}
              </ScrollArea>
            </MainContent>
          </MenuContainer>
        </>
      )}
    </AnimatePresence>
  );
}

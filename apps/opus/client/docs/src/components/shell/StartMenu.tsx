'use client';

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { useDesktopOS } from '@backbay/bb-ui/desktop';
import { OpusSigil } from '@/components/icons/OpusSigil';
import { OpusClusterSigil } from '@/components/icons/OpusClusterSigil';
import { OpusAppGlyph, type OpusIconName } from '@/components/icons/OpusAppGlyph';
import { processDefinitions, desktopIcons, type DesktopIconConfig } from '@/state/processRegistry';

// ============================================================================
// Styled Components - Clinical Precision Aesthetic
// ============================================================================

const Overlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 8999;
`;

const MenuContainer = styled(motion.nav)`
  position: fixed;
  bottom: 52px;
  left: 8px;
  display: flex;
  background: var(--bg-base);
  border: 1px solid var(--border-mid);
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  z-index: 9001;
  overflow: hidden;
  box-shadow:
    0 -8px 32px rgba(0, 0, 0, 0.5),
    0 0 1px rgba(91, 164, 212, 0.3),
    inset 0 1px 0 rgba(91, 164, 212, 0.08);
`;

// Sidebar - Clinical panel style
const Sidebar = styled.div<{ $expanded: boolean }>`
  width: ${({ $expanded }) => ($expanded ? '148px' : '48px')};
  background: var(--bg-void);
  border-right: 1px solid var(--border-mid);
  display: flex;
  flex-direction: column;
  transition: width 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(91, 164, 212, 0.2),
      rgba(91, 164, 212, 0.5),
      rgba(91, 164, 212, 0.2),
      transparent
    );
  }
`;

const SidebarSection = styled.div`
  padding: 10px 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const SidebarDivider = styled.div`
  height: 1px;
  margin: 0 10px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--border-mid),
    transparent
  );
`;

const SidebarBottom = styled.div`
  margin-top: auto;
  padding: 10px 0;
  border-top: 1px solid var(--border-subtle);
`;

const SidebarButton = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  width: 100%;
  border-radius: 4px;
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
  white-space: nowrap;
  overflow: hidden;

  &:hover {
    background: rgba(91, 164, 212, 0.08);
    border-color: var(--border-mid);
  }
`;

const SidebarIcon = styled.span<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  transition: color 0.15s ease;

  ${SidebarButton}:hover & {
    color: var(--accent);
  }
`;

const SidebarLabel = styled(motion.span)`
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--text-dim);
  text-transform: uppercase;

  ${SidebarButton}:hover & {
    color: var(--text-bright);
  }
`;

// Main Content
const MainContent = styled.div`
  width: 340px;
  max-height: 480px;
  display: flex;
  flex-direction: column;
  background: var(--bg-base);
`;

// Header
const Header = styled.div`
  padding: 16px 18px;
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  gap: 12px;
`;

const HeaderSigil = styled.div`
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: rgba(91, 164, 212, 0.1);
  border: 1px solid rgba(91, 164, 212, 0.25);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent);
`;

const HeaderInfo = styled.div`
  flex: 1;
`;

const HeaderTitle = styled.div`
  font-family: var(--font-display);
  font-size: 14px;
  font-weight: 600;
  color: var(--text-bright);
  letter-spacing: 0.02em;
`;

const HeaderMeta = styled.div`
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-top: 2px;
`;

// Search
const SearchContainer = styled.div`
  padding: 12px 18px;
  border-bottom: 1px solid var(--border-subtle);
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 10px 14px;
  background: var(--bg-void);
  border: 1px solid var(--border-mid);
  border-radius: 6px;
  font-family: var(--font-body);
  font-size: 12px;
  color: var(--text-base);
  outline: none;
  transition: all 0.15s ease;

  &::placeholder {
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-size: 10px;
  }

  &:focus {
    border-color: var(--accent);
    background: var(--bg-surface);
    box-shadow: 0 0 0 2px rgba(91, 164, 212, 0.15);
  }
`;

// Sections
const ScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 10px 0;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: var(--bg-void);
  }

  &::-webkit-scrollbar-thumb {
    background: var(--border-mid);
    border-radius: 3px;

    &:hover {
      background: var(--text-muted);
    }
  }
`;

const Section = styled.div`
  padding: 0 14px;
  margin-bottom: 16px;

  &:last-child {
    margin-bottom: 10px;
  }
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 8px;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 10px;
`;

const SectionTitle = styled.span`
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--text-muted);
`;

// App Grid
const AppGrid = styled(motion.div)`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
`;

const AppButton = styled(motion.button)<{ $selected: boolean; $running: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 6px;
  border-radius: 6px;
  background: ${({ $selected }) =>
    $selected ? 'rgba(91, 164, 212, 0.12)' : 'transparent'};
  border: 1px solid ${({ $selected }) =>
    $selected ? 'var(--accent)' : 'transparent'};
  cursor: pointer;
  transition: all 0.12s ease;
  position: relative;

  &:hover {
    background: rgba(91, 164, 212, 0.08);
    border-color: var(--border-mid);
  }

  ${({ $running }) =>
    $running &&
    `
    &::after {
      content: '';
      position: absolute;
      bottom: 4px;
      left: 50%;
      transform: translateX(-50%);
      width: 5px;
      height: 5px;
      background: var(--accent);
      border-radius: 50%;
      box-shadow: 0 0 6px var(--accent);
    }
  `}
`;

const AppIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  color: var(--text-base);
  transition: all 0.12s ease;

  ${AppButton}:hover & {
    color: var(--accent);
  }
`;

const AppLabel = styled.span`
  font-family: var(--font-body);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--text-dim);
  text-align: center;
  line-height: 1.2;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  ${AppButton}:hover & {
    color: var(--text-bright);
  }
`;

// Grid icon for sidebar
function GridIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

// Refresh icon for sidebar
function RefreshIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 12a9 9 0 019-9 9 9 0 016.36 2.64" />
      <path d="M21 3v6h-6" />
      <path d="M21 12a9 9 0 01-9 9 9 9 0 01-6.36-2.64" />
      <path d="M3 21v-6h6" />
    </svg>
  );
}

// ============================================================================
// Animation Variants
// ============================================================================

const containerVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.2,
      ease: [0.25, 0.46, 0.45, 0.94],
      staggerChildren: 0.03,
      delayChildren: 0.08,
    },
  },
  exit: {
    opacity: 0,
    y: 8,
    transition: { duration: 0.12 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.15 },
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
  const { processes } = useDesktopOS();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [showAllApps, setShowAllApps] = useState(false);

  const menuRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Get running process IDs from instances
  const runningProcessIds = useMemo(() => {
    const ids = new Set<string>();
    processes.instances.forEach((instance) => {
      ids.add(instance.processId);
    });
    return ids;
  }, [processes.instances]);

  // All launchable apps
  const allApps = useMemo(() => desktopIcons, []);

  // Filter apps based on search
  const filteredApps = useMemo(() => {
    if (!searchQuery.trim()) return allApps;
    const query = searchQuery.toLowerCase();
    return allApps.filter(
      (app) =>
        app.label.toLowerCase().includes(query) ||
        app.processId.toLowerCase().includes(query)
    );
  }, [allApps, searchQuery]);

  // Navigable items for keyboard
  const navigableItems = useMemo(() => {
    if (searchQuery) {
      return filteredApps;
    } else if (showAllApps) {
      return allApps;
    }
    // Home view - show subset
    return allApps.slice(0, 8);
  }, [searchQuery, filteredApps, showAllApps, allApps]);

  // Focus search on open
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setSelectedIndex(-1);
      setShowAllApps(false);
      setTimeout(() => searchInputRef.current?.focus(), 80);
    }
  }, [isOpen]);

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
      const args = app.templateId ? { templateId: app.templateId } : undefined;
      processes.launch(app.processId, args);
      onClose();
    },
    [processes, onClose]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <Overlay
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
          />
          <MenuContainer
            ref={menuRef}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            {/* Sidebar */}
            <Sidebar
              $expanded={sidebarExpanded}
              onMouseEnter={() => setSidebarExpanded(true)}
              onMouseLeave={() => setSidebarExpanded(false)}
            >
              <SidebarSection>
                <SidebarButton
                  $active={!showAllApps && !searchQuery}
                  onClick={() => {
                    setShowAllApps(false);
                    setSearchQuery('');
                  }}
                >
                  <SidebarIcon $active={!showAllApps && !searchQuery}>
                    <OpusClusterSigil size={16} />
                  </SidebarIcon>
                  <AnimatePresence>
                    {sidebarExpanded && (
                      <SidebarLabel
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -6 }}
                        transition={{ duration: 0.12 }}
                      >
                        Home
                      </SidebarLabel>
                    )}
                  </AnimatePresence>
                </SidebarButton>

                <SidebarButton
                  $active={showAllApps}
                  onClick={() => {
                    setShowAllApps(true);
                    setSearchQuery('');
                  }}
                >
                  <SidebarIcon $active={showAllApps}>
                    <GridIcon size={14} />
                  </SidebarIcon>
                  <AnimatePresence>
                    {sidebarExpanded && (
                      <SidebarLabel
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -6 }}
                        transition={{ duration: 0.12, delay: 0.02 }}
                      >
                        All Apps
                      </SidebarLabel>
                    )}
                  </AnimatePresence>
                </SidebarButton>
              </SidebarSection>

              <SidebarDivider />

              <SidebarBottom>
                <SidebarButton onClick={() => window.location.reload()}>
                  <SidebarIcon>
                    <RefreshIcon size={14} />
                  </SidebarIcon>
                  <AnimatePresence>
                    {sidebarExpanded && (
                      <SidebarLabel
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -6 }}
                        transition={{ duration: 0.12, delay: 0.06 }}
                      >
                        Refresh
                      </SidebarLabel>
                    )}
                  </AnimatePresence>
                </SidebarButton>
              </SidebarBottom>
            </Sidebar>

            {/* Main Content */}
            <MainContent>
              {/* Header */}
              <Header>
                <HeaderSigil>
                  <OpusClusterSigil size={20} />
                </HeaderSigil>
                <HeaderInfo>
                  <HeaderTitle>Opus Clinical</HeaderTitle>
                  <HeaderMeta>Cura et Claritas</HeaderMeta>
                </HeaderInfo>
              </Header>

              {/* Search */}
              <SearchContainer>
                <SearchInput
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search systems..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedIndex(-1);
                  }}
                />
              </SearchContainer>

              {/* Content */}
              <ScrollArea>
                {searchQuery ? (
                  <Section>
                    <SectionHeader>
                      <SectionTitle>
                        Results ({filteredApps.length})
                      </SectionTitle>
                    </SectionHeader>
                    <AppGrid>
                      {filteredApps.map((app, index) => (
                        <AppButton
                          key={app.id}
                          variants={itemVariants}
                          $selected={selectedIndex === index}
                          $running={runningProcessIds.has(app.processId)}
                          onClick={() => handleAppClick(app)}
                          onMouseEnter={() => setSelectedIndex(index)}
                        >
                          <AppIcon>
                            <OpusAppGlyph name={app.icon} size={20} />
                          </AppIcon>
                          <AppLabel>{app.label}</AppLabel>
                        </AppButton>
                      ))}
                    </AppGrid>
                    {filteredApps.length === 0 && (
                      <SectionTitle style={{ padding: '20px', textAlign: 'center', display: 'block' }}>
                        No systems found
                      </SectionTitle>
                    )}
                  </Section>
                ) : showAllApps ? (
                  <Section>
                    <SectionHeader>
                      <SectionTitle>All Systems ({allApps.length})</SectionTitle>
                    </SectionHeader>
                    <AppGrid>
                      {allApps.map((app, index) => (
                        <AppButton
                          key={app.id}
                          variants={itemVariants}
                          $selected={selectedIndex === index}
                          $running={runningProcessIds.has(app.processId)}
                          onClick={() => handleAppClick(app)}
                          onMouseEnter={() => setSelectedIndex(index)}
                        >
                          <AppIcon>
                            <OpusAppGlyph name={app.icon} size={20} />
                          </AppIcon>
                          <AppLabel>{app.label}</AppLabel>
                        </AppButton>
                      ))}
                    </AppGrid>
                  </Section>
                ) : (
                  <>
                    <Section>
                      <SectionHeader>
                        <SectionTitle>Quick Access</SectionTitle>
                      </SectionHeader>
                      <AppGrid>
                        {allApps.slice(0, 8).map((app, index) => (
                          <AppButton
                            key={app.id}
                            variants={itemVariants}
                            $selected={selectedIndex === index}
                            $running={runningProcessIds.has(app.processId)}
                            onClick={() => handleAppClick(app)}
                            onMouseEnter={() => setSelectedIndex(index)}
                          >
                            <AppIcon>
                              <OpusAppGlyph name={app.icon} size={20} />
                            </AppIcon>
                            <AppLabel>{app.label}</AppLabel>
                          </AppButton>
                        ))}
                      </AppGrid>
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

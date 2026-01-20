'use client';

import { useMemo } from 'react';
import styled from 'styled-components';
import { AnimatePresence, motion } from 'motion/react';
import { useUiStore } from '@/state/uiStore';
import { useProcessStore } from '@/state/processStore';
import { useWindowStore } from '@/state/windowStore';
import { desktopIcons } from '@/state/processRegistry';

const MenuOverlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 999998;
`;

const Menu = styled(motion.div)`
  position: fixed;
  min-width: 200px;
  background: ${({ theme }) => theme.colors.bgSurface}f2;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  backdrop-filter: blur(16px);
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.5),
    0 0 1px rgba(212, 168, 75, 0.15);
  padding: 6px;
  z-index: 999999;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const Item = styled.button<{ $destructive?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 8px 12px;
  background: transparent;
  border: 0;
  color: ${({ $destructive, theme }) =>
    $destructive ? '#c45c5c' : theme.colors.textBase};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: default;
  border-radius: 3px;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: all 0.1s ease;

  &:hover {
    background: ${({ $destructive }) =>
      $destructive ? 'rgba(196, 92, 92, 0.12)' : 'rgba(212, 168, 75, 0.10)'};
    color: ${({ $destructive, theme }) =>
      $destructive ? '#d77' : theme.colors.textBright};
  }

  &:disabled {
    opacity: 0.4;
    pointer-events: none;
  }
`;

const ItemIcon = styled.span`
  font-size: 14px;
  width: 18px;
  text-align: center;
`;

const Sep = styled.div`
  height: 1px;
  margin: 5px 8px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

interface MenuItem {
  icon?: string;
  label: string;
  action: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export function ContextMenu() {
  const cm = useUiStore((s) => s.contextMenu);
  const closeContextMenu = useUiStore((s) => s.closeContextMenu);
  const selectedIconIds = useUiStore((s) => s.selectedIconIds);
  const clearSelection = useUiStore((s) => s.clearSelection);

  const openProcess = useProcessStore((s) => s.open);
  const closeByProcessId = useProcessStore((s) => s.closeByProcessId);
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const minimizeWindow = useWindowStore((s) => s.minimizeWindow);

  const items = useMemo<MenuItem[]>(() => {
    if (!cm.open) return [];

    switch (cm.target) {
      case 'desktop':
      case 'purse':
        return [
          {
            icon: '☠',
            label: 'New Terminal',
            action: () => openProcess('terminal', {}),
          },
          {
            icon: '♫',
            label: 'Open Musicae',
            action: () => openProcess('musicae', {}),
          },
          {
            icon: '⟳',
            label: 'Refresh',
            action: () => window.location.reload(),
          },
        ];

      case 'icon': {
        const iconConfig = desktopIcons.find((i) => i.id === cm.id);
        if (!iconConfig) return [];

        const hasMultipleSelected = selectedIconIds.size > 1;

        if (hasMultipleSelected) {
          return [
            {
              icon: '▶',
              label: `Open ${selectedIconIds.size} Items`,
              action: () => {
                selectedIconIds.forEach((id) => {
                  const cfg = desktopIcons.find((i) => i.id === id);
                  if (cfg) {
                    const args: Record<string, unknown> = {};
                    if (cfg.documentId) args.documentId = cfg.documentId;
                    openProcess(cfg.processId, args);
                  }
                });
              },
            },
            {
              icon: '✕',
              label: 'Clear Selection',
              action: () => clearSelection(),
            },
          ];
        }

        return [
          {
            icon: '▶',
            label: 'Open',
            action: () => {
              const args: Record<string, unknown> = {};
              if (iconConfig.documentId) args.documentId = iconConfig.documentId;
              openProcess(iconConfig.processId, args);
            },
          },
          {
            icon: '📋',
            label: 'Properties',
            action: () =>
              openProcess('dossier', { documentId: iconConfig.id }),
          },
        ];
      }

      case 'window':
        return [
          {
            icon: '−',
            label: 'Minimize',
            action: () => cm.id && minimizeWindow(cm.id),
          },
          {
            icon: '✕',
            label: 'Close',
            action: () => cm.id && closeWindow(cm.id),
            destructive: true,
          },
        ];

      case 'taskbar':
        return [
          {
            icon: '☠',
            label: 'New Terminal',
            action: () => openProcess('terminal', {}),
          },
          {
            icon: '⚙',
            label: 'System Info',
            action: () => openProcess('brief', {}),
          },
        ];

      default:
        return [];
    }
  }, [
    cm,
    selectedIconIds,
    openProcess,
    closeWindow,
    minimizeWindow,
    clearSelection,
  ]);

  if (!cm.open) return null;

  // Clamp menu position to viewport
  const x = Math.min(cm.x, globalThis.innerWidth - 220);
  const y = Math.min(cm.y, globalThis.innerHeight - items.length * 40 - 20);

  return (
    <AnimatePresence>
      <MenuOverlay
        key="context-menu-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={closeContextMenu}
        onContextMenu={(e) => {
          e.preventDefault();
          closeContextMenu();
        }}
      />
      <Menu
        key="context-menu"
        style={{ left: x, top: y }}
        initial={{ opacity: 0, scale: 0.95, y: -4 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -4 }}
        transition={{ duration: 0.12 }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {items.map((item, idx) => (
          <div key={item.label}>
            {/* Add separator before "Close" or destructive actions */}
            {idx > 0 && item.destructive && <Sep />}
            <Item
              $destructive={item.destructive}
              disabled={item.disabled}
              onClick={() => {
                item.action();
                closeContextMenu();
              }}
            >
              {item.icon && <ItemIcon>{item.icon}</ItemIcon>}
              {item.label}
            </Item>
          </div>
        ))}
      </Menu>
    </AnimatePresence>
  );
}

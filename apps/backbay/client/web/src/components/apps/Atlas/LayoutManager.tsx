'use client';

/**
 * LayoutManager - UI for saving and loading layouts
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import styled from 'styled-components';
import { useAtlasLayoutStore } from '@/state/atlasLayoutStore';
import { useFocusTrap } from './hooks/useFocusTrap';

interface LayoutManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

const Overlay = styled.div<{ $isOpen: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  opacity: ${({ $isOpen }) => $isOpen ? 1 : 0};
  visibility: ${({ $isOpen }) => $isOpen ? 'visible' : 'hidden'};
  transition: opacity 0.2s, visibility 0.2s;
`;

const Container = styled.div`
  width: 400px;
  max-height: 70vh;
  background: var(--bg-surface, #141414);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 8px;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid var(--border-subtle, #333);
`;

const Title = styled.h3`
  margin: 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 16px;
  color: var(--gold, #d4a84b);
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  color: var(--text-muted, #888);
  font-size: 20px;
  cursor: pointer;
  padding: 0;
  line-height: 1;

  &:hover {
    color: var(--text-bright, #fff);
  }
`;

const Content = styled.div`
  padding: 16px;
  max-height: calc(70vh - 120px);
  overflow-y: auto;
`;

const SaveSection = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
`;

const Input = styled.input`
  flex: 1;
  padding: 8px 12px;
  background: var(--bg-base, #0a0a0a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-bright, #fff);
  outline: none;

  &:focus {
    border-color: var(--gold, #d4a84b);
  }
`;

const Button = styled.button<{ $primary?: boolean }>`
  padding: 8px 16px;
  background: ${({ $primary }) => $primary ? 'var(--gold, #d4a84b)' : 'var(--bg-raised, #1a1a1a)'};
  border: 1px solid ${({ $primary }) => $primary ? 'var(--gold, #d4a84b)' : 'var(--border-subtle, #333)'};
  border-radius: 4px;
  color: ${({ $primary }) => $primary ? 'var(--bg-void, #010100)' : 'var(--text-base, #ccc)'};
  font-family: var(--font-mono);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    opacity: 0.9;
  }
`;

const SectionTitle = styled.h4`
  margin: 0 0 12px 0;
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted, #888);
`;

const LayoutList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  outline: none;

  &:focus-visible {
    outline: 2px solid var(--gold, #d4a84b);
    outline-offset: 2px;
    border-radius: 4px;
  }
`;

const LayoutItem = styled.div<{ $active: boolean; $selected?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  background: ${({ $active, $selected }) =>
    $selected ? 'rgba(212, 168, 75, 0.15)' :
    $active ? 'rgba(212, 168, 75, 0.1)' :
    'var(--bg-base, #0a0a0a)'};
  border: 1px solid ${({ $active, $selected }) =>
    $selected ? 'var(--gold, #d4a84b)' :
    $active ? 'var(--gold, #d4a84b)' :
    'var(--border-subtle, #333)'};
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;

  ${({ $selected }) => $selected && `
    outline: 2px solid var(--gold, #d4a84b);
    outline-offset: -2px;
  `}

  &:hover {
    background: rgba(212, 168, 75, 0.08);
  }
`;

const LayoutInfo = styled.div`
  flex: 1;
`;

const LayoutName = styled.div`
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--text-bright, #fff);
  margin-bottom: 2px;
`;

const LayoutMeta = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--text-muted, #888);
`;

const LayoutActions = styled.div`
  display: flex;
  gap: 4px;
`;

const IconButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  color: var(--text-muted, #888);
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: var(--gold, #d4a84b);
    color: var(--gold, #d4a84b);
  }

  &.danger:hover {
    border-color: var(--negative, #e74c3c);
    color: var(--negative, #e74c3c);
  }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 24px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted, #888);
`;

export function LayoutManager({ isOpen, onClose }: LayoutManagerProps) {
  const [newLayoutName, setNewLayoutName] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);

  // Focus trap for modal accessibility
  const { containerRef } = useFocusTrap<HTMLDivElement>({
    isActive: isOpen,
    onEscape: onClose,
    autoFocus: true,
    restoreFocus: true,
  });

  const {
    savedLayouts,
    activeLayoutId,
    saveLayout,
    loadLayout,
    deleteLayout,
    resetToDefault,
  } = useAtlasLayoutStore();

  // Reset selected index when modal closes or layouts change
  useEffect(() => {
    if (!isOpen) {
      setSelectedIndex(-1);
    }
  }, [isOpen]);

  // Keyboard navigation handler for the layout list
  const handleListKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (savedLayouts.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev =>
          prev < savedLayouts.length - 1 ? prev + 1 : 0
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev =>
          prev > 0 ? prev - 1 : savedLayouts.length - 1
        );
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < savedLayouts.length) {
          loadLayout(savedLayouts[selectedIndex].id);
        }
        break;
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < savedLayouts.length) {
          const layoutId = savedLayouts[selectedIndex].id;
          deleteLayout(layoutId);
          // Adjust selected index if needed
          setSelectedIndex(prev =>
            prev >= savedLayouts.length - 1 ? Math.max(0, prev - 1) : prev
          );
        }
        break;
      case 'Home':
        e.preventDefault();
        setSelectedIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setSelectedIndex(savedLayouts.length - 1);
        break;
    }
  }, [savedLayouts, selectedIndex, loadLayout, deleteLayout]);

  const handleSave = useCallback(() => {
    if (newLayoutName.trim()) {
      saveLayout(newLayoutName.trim());
      setNewLayoutName('');
    }
  }, [newLayoutName, saveLayout]);

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <Overlay $isOpen={isOpen} onClick={onClose} role="dialog" aria-modal="true" aria-label="Layout Manager">
      <Container ref={containerRef} onClick={e => e.stopPropagation()}>
        <Header>
          <Title>Layouts</Title>
          <CloseButton onClick={onClose} aria-label="Close">×</CloseButton>
        </Header>

        <Content>
          <SectionTitle>Save Current Layout</SectionTitle>
          <SaveSection>
            <Input
              type="text"
              placeholder="Layout name..."
              value={newLayoutName}
              onChange={e => setNewLayoutName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSave()}
            />
            <Button $primary onClick={handleSave}>Save</Button>
          </SaveSection>

          <SectionTitle id="saved-layouts-label">Saved Layouts</SectionTitle>
          <LayoutList
            ref={listRef}
            role="listbox"
            aria-labelledby="saved-layouts-label"
            aria-activedescendant={selectedIndex >= 0 ? `layout-${savedLayouts[selectedIndex]?.id}` : undefined}
            tabIndex={savedLayouts.length > 0 ? 0 : -1}
            onKeyDown={handleListKeyDown}
          >
            {savedLayouts.length === 0 ? (
              <EmptyState>No saved layouts yet</EmptyState>
            ) : (
              savedLayouts.map((layout, index) => (
                <LayoutItem
                  key={layout.id}
                  id={`layout-${layout.id}`}
                  role="option"
                  aria-selected={index === selectedIndex}
                  $active={layout.id === activeLayoutId}
                  $selected={index === selectedIndex}
                  onClick={() => setSelectedIndex(index)}
                  onDoubleClick={() => loadLayout(layout.id)}
                >
                  <LayoutInfo>
                    <LayoutName>{layout.name}</LayoutName>
                    <LayoutMeta>
                      {layout.panels.length} panels · {formatDate(layout.updatedAt)}
                    </LayoutMeta>
                  </LayoutInfo>
                  <LayoutActions>
                    <IconButton
                      onClick={(e) => {
                        e.stopPropagation();
                        loadLayout(layout.id);
                      }}
                      aria-label={`Load ${layout.name} layout`}
                    >
                      Load
                    </IconButton>
                    <IconButton
                      className="danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteLayout(layout.id);
                      }}
                      aria-label={`Delete ${layout.name} layout`}
                    >
                      ×
                    </IconButton>
                  </LayoutActions>
                </LayoutItem>
              ))
            )}
          </LayoutList>

          <div style={{ marginTop: 20 }}>
            <Button onClick={resetToDefault}>Reset to Default</Button>
          </div>
        </Content>
      </Container>
    </Overlay>
  );
}

export default LayoutManager;

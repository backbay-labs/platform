'use client';

import { useState, useRef, useEffect } from 'react';
import styled from 'styled-components';
import type { Workcell } from '@/lib/api/terminal';

const Container = styled.div`
  position: relative;
`;

const TriggerButton = styled.button`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.steel};
    color: ${({ theme }) => theme.colors.textBase};
  }

  svg {
    width: 12px;
    height: 12px;
  }
`;

const Dropdown = styled.div<{ $open: boolean }>`
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  min-width: 240px;
  max-height: 300px;
  overflow-y: auto;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 6px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  z-index: 100;
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  visibility: ${({ $open }) => ($open ? 'visible' : 'hidden')};
  transform: translateY(${({ $open }) => ($open ? 0 : -8)}px);
  transition: all 0.15s ease;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;
  }
`;

const DropdownHeader = styled.div`
  padding: 8px 12px;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textMuted};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const DropdownItem = styled.button`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &:not(:last-child) {
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const ItemIcon = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.steel};
  font-size: 12px;
`;

const ItemContent = styled.div`
  flex: 1;
  min-width: 0;
`;

const ItemTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBase};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ItemPath = styled.div`
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ItemBranch = styled.span`
  color: ${({ theme }) => theme.colors.gold};
`;

const StatusBadge = styled.span<{ $status: Workcell['status'] }>`
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  border-radius: 3px;
  background: ${({ theme, $status }) => {
    switch ($status) {
      case 'active':
        return theme.colors.goldGlow;
      case 'locked':
        return theme.colors.crimsonGlow;
      default:
        return theme.colors.steelGlow;
    }
  }};
  color: ${({ theme, $status }) => {
    switch ($status) {
      case 'active':
        return theme.colors.gold;
      case 'locked':
        return theme.colors.crimson;
      default:
        return theme.colors.steel;
    }
  }};
`;

const EmptyState = styled.div`
  padding: 20px 12px;
  text-align: center;
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 12px;
`;

const NewTerminalItem = styled(DropdownItem)`
  border-top: 1px solid ${({ theme }) => theme.colors.borderMid};
  margin-top: 4px;
  padding-top: 12px;

  ${ItemIcon} {
    color: ${({ theme }) => theme.colors.gold};
  }
`;

interface WorkcellSelectorProps {
  workcells: Workcell[];
  onSelect: (workcellId?: string) => void;
}

export function WorkcellSelector({ workcells, onSelect }: WorkcellSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (workcellId?: string) => {
    onSelect(workcellId);
    setIsOpen(false);
  };

  return (
    <Container ref={containerRef}>
      <TriggerButton onClick={() => setIsOpen(!isOpen)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <line x1="3" y1="9" x2="21" y2="9" />
          <line x1="9" y1="21" x2="9" y2="9" />
        </svg>
        Workcell
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginLeft: 2 }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </TriggerButton>

      <Dropdown $open={isOpen}>
        <DropdownHeader>Cyntra Workcells</DropdownHeader>

        {workcells.length === 0 ? (
          <EmptyState>No workcells available</EmptyState>
        ) : (
          workcells.map((workcell) => (
            <DropdownItem
              key={workcell.id}
              onClick={() => handleSelect(workcell.id)}
            >
              <ItemIcon>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                  <path d="M3 3h6l2 2h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                </svg>
              </ItemIcon>
              <ItemContent>
                <ItemTitle>
                  {workcell.id}
                  {workcell.branch && (
                    <ItemBranch> ({workcell.branch})</ItemBranch>
                  )}
                </ItemTitle>
                <ItemPath>{workcell.path.replace(/^.*\/\.cyntra\/workcells\//, '')}</ItemPath>
              </ItemContent>
              <StatusBadge $status={workcell.status}>{workcell.status}</StatusBadge>
            </DropdownItem>
          ))
        )}

        <NewTerminalItem onClick={() => handleSelect()}>
          <ItemIcon>+</ItemIcon>
          <ItemContent>
            <ItemTitle>New Terminal</ItemTitle>
            <ItemPath>Open in home directory</ItemPath>
          </ItemContent>
        </NewTerminalItem>
      </Dropdown>
    </Container>
  );
}

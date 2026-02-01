'use client';

/**
 * ExportButton - Dropdown button for exporting panel data in various formats
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import styled from 'styled-components';

type ExportFormat = 'csv' | 'json';

interface ExportButtonProps {
  onExport: (format: ExportFormat) => void;
  disabled?: boolean;
  className?: string;
}

const Container = styled.div`
  position: relative;
  display: inline-block;
`;

const Button = styled.button<{ $isOpen: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid var(--border-color, #333);
  border-radius: 4px;
  color: var(--text-secondary, #a0a0a0);
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  cursor: pointer;
  transition: all 0.15s;

  &:hover:not(:disabled) {
    background: rgba(212, 168, 75, 0.1);
    border-color: var(--gold, #d4a84b);
    color: var(--gold, #d4a84b);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  ${({ $isOpen }) => $isOpen && `
    background: rgba(212, 168, 75, 0.1);
    border-color: var(--gold, #d4a84b);
    color: var(--gold, #d4a84b);
  `}
`;

const Arrow = styled.span<{ $isOpen: boolean }>`
  display: inline-block;
  transition: transform 0.15s;
  ${({ $isOpen }) => $isOpen && `transform: rotate(180deg);`}
`;

const Dropdown = styled.div<{ $isOpen: boolean }>`
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 4px;
  background: var(--panel-bg, #1a1a1a);
  border: 1px solid var(--border-color, #333);
  border-radius: 4px;
  overflow: hidden;
  z-index: 50;
  opacity: ${({ $isOpen }) => ($isOpen ? 1 : 0)};
  visibility: ${({ $isOpen }) => ($isOpen ? 'visible' : 'hidden')};
  transform: ${({ $isOpen }) => ($isOpen ? 'translateY(0)' : 'translateY(-4px)')};
  transition: all 0.15s;
`;

const MenuItem = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  background: transparent;
  border: none;
  color: var(--text-secondary, #a0a0a0);
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  cursor: pointer;
  text-align: left;

  &:hover {
    background: rgba(212, 168, 75, 0.1);
    color: var(--gold, #d4a84b);
  }

  &:not(:last-child) {
    border-bottom: 1px solid var(--border-color, #333);
  }
`;

const FormatIcon = styled.span`
  font-size: 10px;
  opacity: 0.7;
`;

export function ExportButton({ onExport, disabled = false, className }: ExportButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleToggle = useCallback(() => {
    if (!disabled) {
      setIsOpen(prev => !prev);
    }
  }, [disabled]);

  const handleExport = useCallback((format: ExportFormat) => {
    onExport(format);
    setIsOpen(false);
  }, [onExport]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  // Close dropdown on escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <Container ref={containerRef} className={className}>
      <Button
        onClick={handleToggle}
        disabled={disabled}
        $isOpen={isOpen}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        Export
        <Arrow $isOpen={isOpen}>▼</Arrow>
      </Button>
      <Dropdown $isOpen={isOpen} role="menu">
        <MenuItem
          role="menuitem"
          onClick={() => handleExport('csv')}
        >
          <FormatIcon>📊</FormatIcon>
          Export as CSV
        </MenuItem>
        <MenuItem
          role="menuitem"
          onClick={() => handleExport('json')}
        >
          <FormatIcon>{ }</FormatIcon>
          Export as JSON
        </MenuItem>
      </Dropdown>
    </Container>
  );
}

export default ExportButton;

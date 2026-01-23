'use client';

import { useState, useCallback } from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
`;

const WorkspaceLabel = styled.span`
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-right: 2px;
`;

const WorkspaceDot = styled(motion.button)<{ $isActive: boolean; $hasContent: boolean }>`
  width: 7px;
  height: 7px;
  border-radius: 50%;
  border: 1px solid ${({ $isActive }) =>
    $isActive ? 'var(--accent)' : 'var(--border-mid)'};
  background: ${({ $isActive, $hasContent }) =>
    $isActive
      ? 'var(--accent)'
      : $hasContent
        ? 'var(--text-muted)'
        : 'transparent'};
  cursor: pointer;
  transition: all 0.12s ease;
  padding: 0;
  opacity: ${({ $isActive }) => ($isActive ? 1 : 0.6)};

  &:hover {
    border-color: var(--accent);
    background: ${({ $isActive }) =>
      $isActive ? 'var(--accent)' : 'rgba(91, 164, 212, 0.4)'};
    opacity: 1;
    transform: scale(1.3);
  }
`;

// ============================================================================
// Types
// ============================================================================

interface Workspace {
  id: string;
  name: string;
  index: number;
}

// ============================================================================
// Component
// ============================================================================

const DEFAULT_WORKSPACES: Workspace[] = [
  { id: 'ws-1', name: 'Workspace 1', index: 0 },
  { id: 'ws-2', name: 'Workspace 2', index: 1 },
  { id: 'ws-3', name: 'Workspace 3', index: 2 },
];

export function WorkspaceIndicator() {
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('ws-1');
  const [workspaces] = useState(DEFAULT_WORKSPACES);

  // For now, workspaces don't track actual content - this is a visual placeholder
  // In a full implementation, this would integrate with the window store
  const getHasContent = useCallback((workspaceId: string) => {
    // First workspace always has content in this demo
    return workspaceId === 'ws-1';
  }, []);

  const handleClick = useCallback((id: string) => {
    setActiveWorkspaceId(id);
  }, []);

  return (
    <Container>
      <WorkspaceLabel>WS</WorkspaceLabel>
      {workspaces.map((ws) => {
        const isActive = ws.id === activeWorkspaceId;
        const hasContent = getHasContent(ws.id);

        return (
          <WorkspaceDot
            key={ws.id}
            $isActive={isActive}
            $hasContent={hasContent}
            onClick={() => handleClick(ws.id)}
            title={`${ws.name} (Ctrl+${ws.index + 1})`}
            whileHover={{ scale: 1.3 }}
            whileTap={{ scale: 0.9 }}
          />
        );
      })}
    </Container>
  );
}

'use client';

import styled from 'styled-components';
import { useTerminalStore, useSessionIds, useSession } from '@/state/terminalStore';

const TabsContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  max-width: 50%;

  &::-webkit-scrollbar {
    height: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 2px;
  }
`;

const Tab = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.borderMid : 'transparent'};
  border-radius: 4px;
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const TabLabel = styled.span`
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const TabClose = styled.span`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border-radius: 2px;
  font-size: 10px;
  line-height: 1;
  opacity: 0.6;

  &:hover {
    opacity: 1;
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const StatusDot = styled.span<{ $status: 'active' | 'closed' }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme, $status }) =>
    $status === 'active' ? theme.colors.gold : theme.colors.textMuted};
`;

const AddButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 14px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

interface SessionTabProps {
  sessionId: string;
}

function SessionTab({ sessionId }: SessionTabProps) {
  const sessionState = useSession(sessionId);
  const { activeSessionId, setActiveSession, killSession } = useTerminalStore();

  if (!sessionState) return null;

  const { session } = sessionState;
  const isActive = activeSessionId === sessionId;
  const label = session.workcellId
    ? session.workcellId.slice(0, 12)
    : sessionId.slice(4, 12);

  const handleClick = () => {
    setActiveSession(sessionId);
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    killSession(sessionId);
  };

  return (
    <Tab $active={isActive} onClick={handleClick}>
      <StatusDot $status={session.status} />
      <TabLabel title={session.workcellPath || sessionId}>{label}</TabLabel>
      <TabClose onClick={handleClose}>&times;</TabClose>
    </Tab>
  );
}

export function SessionTabs() {
  const sessionIds = useSessionIds();
  const { createSession } = useTerminalStore();

  const handleAddSession = () => {
    createSession();
  };

  return (
    <TabsContainer>
      {sessionIds.map((id) => (
        <SessionTab key={id} sessionId={id} />
      ))}
      <AddButton onClick={handleAddSession} title="New session">
        +
      </AddButton>
    </TabsContainer>
  );
}

'use client';

import styled from 'styled-components';
import { useWindowStore, type WindowId } from '@/state/windowStore';

const TitlebarContainer = styled.div<{ $focused: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  padding: 0 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  user-select: none;
`;

const TitleText = styled.span<{ $focused: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme, $focused }) =>
    $focused ? theme.colors.textBright : theme.colors.textDim};
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: 12px;
`;

const ControlButton = styled.button<{ $variant?: 'close' | 'default' }>`
  width: 12px;
  height: 12px;
  border-radius: 2px;
  background: ${({ theme }) => theme.colors.borderMid};
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  padding: 0;

  &:hover {
    background: ${({ theme, $variant }) =>
      $variant === 'close' ? '#c44' : theme.colors.textMuted};
  }

  svg {
    width: 8px;
    height: 8px;
    opacity: 0;
    color: ${({ theme }) => theme.colors.textBright};
  }

  &:hover svg {
    opacity: 1;
  }
`;

interface WindowTitlebarProps {
  id: WindowId;
  title: string;
  isMaximized: boolean;
  isFocused: boolean;
}

export function WindowTitlebar({
  id,
  title,
  isMaximized,
  isFocused,
}: WindowTitlebarProps) {
  const closeWindow = useWindowStore((state) => state.closeWindow);
  const minimizeWindow = useWindowStore((state) => state.minimizeWindow);
  const maximizeWindow = useWindowStore((state) => state.maximizeWindow);
  const restoreWindow = useWindowStore((state) => state.restoreWindow);

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    closeWindow(id);
  };

  const handleMinimize = (e: React.MouseEvent) => {
    e.stopPropagation();
    minimizeWindow(id);
  };

  const handleMaximize = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isMaximized) {
      restoreWindow(id);
    } else {
      maximizeWindow(id);
    }
  };

  return (
    <TitlebarContainer $focused={isFocused} className="window-drag-handle">
      <TitleText $focused={isFocused}>{title}</TitleText>
      <Controls>
        <ControlButton onClick={handleMinimize} title="Minimize">
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
            <line x1="2" y1="5" x2="8" y2="5" strokeWidth="1.5" />
          </svg>
        </ControlButton>
        <ControlButton onClick={handleMaximize} title={isMaximized ? 'Restore' : 'Maximize'}>
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
            {isMaximized ? (
              <>
                <rect x="1" y="3" width="5" height="5" strokeWidth="1" />
                <path d="M3 3V1h6v6h-2" strokeWidth="1" />
              </>
            ) : (
              <rect x="2" y="2" width="6" height="6" strokeWidth="1.5" />
            )}
          </svg>
        </ControlButton>
        <ControlButton $variant="close" onClick={handleClose} title="Close">
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor">
            <line x1="2" y1="2" x2="8" y2="8" strokeWidth="1.5" />
            <line x1="8" y1="2" x2="2" y2="8" strokeWidth="1.5" />
          </svg>
        </ControlButton>
      </Controls>
    </TitlebarContainer>
  );
}

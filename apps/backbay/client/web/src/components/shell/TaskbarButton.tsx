'use client';

import styled from 'styled-components';
import { useWindowStore, type WindowId } from '@/state/windowStore';

const Button = styled.button<{ $active: boolean; $focused: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  height: 36px;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $focused, theme }) =>
    $focused ? theme.colors.gold : theme.colors.textDim};
  transition: all 0.15s ease;
  position: relative;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    color: ${({ theme }) => theme.colors.textBase};
  }

  &::after {
    content: '';
    position: absolute;
    bottom: 2px;
    left: 50%;
    transform: translateX(-50%);
    width: ${({ $focused }) => ($focused ? '60%' : '0')};
    height: 2px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 1px;
    transition: width 0.15s ease;
  }
`;

const Icon = styled.span`
  font-size: 14px;
`;

interface TaskbarButtonProps {
  windowId: WindowId;
  icon?: string;
  title: string;
}

export function TaskbarButton({ windowId, icon, title }: TaskbarButtonProps) {
  const window = useWindowStore((state) => state.windows.get(windowId));
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);
  const focusWindow = useWindowStore((state) => state.focusWindow);
  const minimizeWindow = useWindowStore((state) => state.minimizeWindow);

  if (!window) return null;

  const isFocused = focusedWindowId === windowId;
  const isActive = !window.isMinimized;

  const handleClick = () => {
    if (isFocused && isActive) {
      minimizeWindow(windowId);
    } else {
      focusWindow(windowId);
    }
  };

  return (
    <Button $active={isActive} $focused={isFocused} onClick={handleClick}>
      {icon && <Icon>{icon}</Icon>}
      {title}
    </Button>
  );
}

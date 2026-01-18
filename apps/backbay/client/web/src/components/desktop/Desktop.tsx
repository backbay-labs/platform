'use client';

import styled from 'styled-components';
import { Wallpaper } from './Wallpaper';
import { OverviewMode } from './OverviewMode';
import { useGestures } from '@/hooks/useGestures';

const DesktopContainer = styled.div`
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
`;

const DesktopArea = styled.div`
  flex: 1;
  position: relative;
  padding: 16px;
  padding-bottom: calc(16px + ${({ theme }) => theme.spacing.taskbarHeight});
`;

interface DesktopProps {
  children?: React.ReactNode;
}

export function Desktop({ children }: DesktopProps) {
  // Initialize gesture detection for trackpad interactions
  useGestures();

  return (
    <DesktopContainer>
      <Wallpaper />
      <DesktopArea>{children}</DesktopArea>
      <OverviewMode />
    </DesktopContainer>
  );
}

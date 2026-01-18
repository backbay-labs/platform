'use client';

import styled from 'styled-components';
import { Wallpaper } from './Wallpaper';
import { OverviewMode } from './OverviewMode';
import { useGestures } from '@/hooks/useGestures';
import { LedgerRelic } from '@/components/LedgerRelic';
import { AngelSentinel } from '@/components/shell/AngelSentinel';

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

// Top-right corner widget area for LedgerRelic
const TopRightWidget = styled.div`
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 100;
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

      {/* Seller metrics widget - top right corner of desktop */}
      <TopRightWidget>
        <LedgerRelic />
      </TopRightWidget>

      <AngelSentinel />

      <OverviewMode />
    </DesktopContainer>
  );
}

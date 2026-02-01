'use client';

import { useEffect, type ComponentType } from 'react';
import styled from 'styled-components';
import { Wallpaper } from './Wallpaper';
import { OverviewMode } from './OverviewMode';
import { useGestures } from '@/hooks/useGestures';
import { LedgerRelic } from '@/components/LedgerRelic';
import {
  SentinelProvider,
  DockedMiniOrb,
  type AvatarRendererProps,
} from '@backbay/bb-ui';
import { SentinelOverlay } from '@/components/sentinel';
import { AppGlyph } from '@/components/icons/AppGlyph';
import { GlyphObject } from '@/components/three/glyph/GlyphObject';
import { RealtimeAvatarRenderer } from '@/components/three/avatar/RealtimeAvatarRenderer';
import { NeuralAvatarRenderer } from '@/components/three/avatar/NeuralAvatarRenderer';
import { TronAvatarRenderer } from '@/components/three/avatar/TronAvatarRenderer';
import { useProcessStore } from '@/state/processStore';
import { useIsFullscreenActive, useWindowIds } from '@/state/windowStore';
import { useAvatarSession } from '@/hooks/useAvatarSession';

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
  user-select: none;
`;

const TopRightWidget = styled.div`
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 100;
`;

interface DesktopProps {
  children?: React.ReactNode;
}

// Icon renderer for Sentinel menu items
const SentinelIconRenderer: React.FC<{ name: string; size: number; color: string }> = ({
  name,
  size,
  color,
}) => <AppGlyph name={name as any} size={size} color={color} />;

// 3D glyph renderer for Sentinel orb
const SentinelGlyphRenderer: React.FC<{
  variant?: string;
  scale?: number;
  position?: [number, number, number];
  state?: 'idle' | 'listening';
}> = ({ variant = 'sentinel', scale = 1, position, state = 'idle' }) => (
  <GlyphObject variant={variant as any} scale={scale} position={position} state={state} />
);

export function Desktop({ children }: DesktopProps) {
  // Initialize gesture detection for trackpad interactions
  useGestures();
  const openProcess = useProcessStore((state) => state.open);
  const isFullscreenActive = useIsFullscreenActive();
  const windowIds = useWindowIds();
  const hasNoWindows = windowIds.length === 0;
  const avatarRendererMode = process.env.NEXT_PUBLIC_AVATAR_RENDERER ?? 'mesh';
  const AvatarRendererComponent: ComponentType<AvatarRendererProps> =
    avatarRendererMode === 'tron'
      ? TronAvatarRenderer
      : avatarRendererMode === 'neural'
      ? NeuralAvatarRenderer
      : RealtimeAvatarRenderer;

  useEffect(() => {
    const globalWindow = window as typeof window & {
      __bbAvatarRenderer?: ComponentType<AvatarRendererProps>;
    };
    globalWindow.__bbAvatarRenderer = AvatarRendererComponent;
    return () => {
      if (globalWindow.__bbAvatarRenderer === AvatarRendererComponent) {
        delete globalWindow.__bbAvatarRenderer;
      }
    };
  }, [AvatarRendererComponent]);

  return (
    <SentinelProvider
      dependencies={{
        IconRenderer: SentinelIconRenderer,
        GlyphRenderer: SentinelGlyphRenderer,
        AvatarRenderer: AvatarRendererComponent,
        onOpenProcess: openProcess,
        processMap: {
          console: 'cathedral',
          lens: 'graphlens',
          vault: 'vault',
        },
        useAvatarSession,
      }}
    >
      <DesktopContainer>
        <Wallpaper />
        <DesktopArea>{children}</DesktopArea>

        {/* Ledger widget - only shown when no windows are open */}
        {hasNoWindows && !isFullscreenActive && (
          <TopRightWidget>
            <LedgerRelic />
          </TopRightWidget>
        )}

        {/* Overview mode (hidden in fullscreen) */}
        {!isFullscreenActive && <OverviewMode />}

        {/* Sentinel orb overlay - summons from taskbar (hidden in fullscreen) */}
        {!isFullscreenActive && <SentinelOverlay />}

        {/* Mini orb when docked at screen edge (hidden in fullscreen) */}
        {!isFullscreenActive && <DockedMiniOrb />}
      </DesktopContainer>
    </SentinelProvider>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import styled, { keyframes } from 'styled-components';
import { useWindowStore, type WindowState } from '@/state/windowStore';
import { useTaskbarStore } from '@/state/taskbarStore';
import type { AppIconName } from '@/types/iconography';
import { AppGlyph } from '@/components/icons/AppGlyph';

// =============================================================================
// Animations
// =============================================================================

const fadeIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
`;

// =============================================================================
// Styled Components
// =============================================================================

const PreviewContainer = styled.div<{ $x: number; $y: number }>`
  position: fixed;
  left: ${({ $x }) => $x}px;
  top: ${({ $y }) => $y}px;
  transform: translateX(-50%);
  z-index: 9500;
  animation: ${fadeIn} 150ms ease-out forwards;
`;

const PreviewCard = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  padding: 8px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(212, 168, 75, 0.1);
  position: relative;

  /* Subtle gold accent line at top */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 12px;
    right: 12px;
    height: 1px;
    background: linear-gradient(90deg,
      transparent 0%,
      ${({ theme }) => theme.colors.gold}44 50%,
      transparent 100%
    );
  }
`;

const ThumbnailContainer = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 2px;
  overflow: hidden;
  position: relative;

  /* Inner border for depth */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 2px;
    pointer-events: none;
  }
`;

const ThumbnailPlaceholder = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const PlaceholderIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.6;
`;

const PlaceholderText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  opacity: 0.5;
`;

const PreviewTitle = styled.div`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
  text-align: center;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PreviewDimensions = styled.div`
  margin-top: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
`;

const WindowStatusBadge = styled.span<{ $status: 'active' | 'minimized' | 'focused' }>`
  display: inline-block;
  padding: 2px 6px;
  margin-top: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 7px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  border-radius: 2px;
  background: ${({ $status, theme }) =>
    $status === 'focused'
      ? theme.colors.goldGlow
      : $status === 'minimized'
      ? theme.colors.bgRaised
      : 'transparent'};
  color: ${({ $status, theme }) =>
    $status === 'focused'
      ? theme.colors.gold
      : $status === 'minimized'
      ? theme.colors.textMuted
      : theme.colors.textDim};
  border: 1px solid ${({ $status, theme }) =>
    $status === 'focused'
      ? theme.colors.gold
      : theme.colors.borderSubtle};
`;

// =============================================================================
// Preview Content Component
// =============================================================================

interface PreviewContentProps {
  window: WindowState;
  icon?: AppIconName;
  isFocused: boolean;
}

function PreviewContent({ window, icon, isFocused }: PreviewContentProps) {
  const PREVIEW_MAX_WIDTH = 200;
  const PREVIEW_MAX_HEIGHT = 140;

  // Calculate scaled dimensions maintaining aspect ratio
  const aspectRatio = window.width / window.height;
  let previewWidth: number;
  let previewHeight: number;

  if (aspectRatio > PREVIEW_MAX_WIDTH / PREVIEW_MAX_HEIGHT) {
    // Window is wider - constrain by width
    previewWidth = PREVIEW_MAX_WIDTH;
    previewHeight = PREVIEW_MAX_WIDTH / aspectRatio;
  } else {
    // Window is taller - constrain by height
    previewHeight = PREVIEW_MAX_HEIGHT;
    previewWidth = PREVIEW_MAX_HEIGHT * aspectRatio;
  }

  // Determine status
  const status: 'active' | 'minimized' | 'focused' = window.isMinimized
    ? 'minimized'
    : isFocused
    ? 'focused'
    : 'active';

  return (
    <PreviewCard>
      <ThumbnailContainer $width={previewWidth} $height={previewHeight}>
        <ThumbnailPlaceholder>
          <PlaceholderIcon>
            <AppGlyph name={icon ?? 'vault'} size={22} />
          </PlaceholderIcon>
          <PlaceholderText>
            {window.isMinimized ? 'Minimized' : window.windowType === 'cluster' ? 'Cluster' : 'Window'}
          </PlaceholderText>
        </ThumbnailPlaceholder>
      </ThumbnailContainer>
      <PreviewTitle>{window.title}</PreviewTitle>
      <PreviewDimensions>
        {window.width} x {window.height}
      </PreviewDimensions>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <WindowStatusBadge $status={status}>
          {status}
        </WindowStatusBadge>
      </div>
    </PreviewCard>
  );
}

// =============================================================================
// Main WindowPreview Component (renders via portal)
// =============================================================================

export function WindowPreview() {
  const [mounted, setMounted] = useState(false);
  const previewState = useTaskbarStore((state) => state.previewState);
  const endPreviewHover = useTaskbarStore((state) => state.endPreviewHover);
  const cancelHidePreview = useTaskbarStore((state) => state.cancelHidePreview);
  const windowsMap = useWindowStore((state) => state.windows);
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);

  // Mount portal after first render (SSR safety)
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !previewState) return null;

  const window = windowsMap.get(previewState.windowId);
  if (!window) return null;

  // Calculate position - centered above the anchor
  const x = previewState.anchorRect.x + previewState.anchorRect.width / 2;
  const y = previewState.anchorRect.y - 12; // 12px gap above taskbar button

  const isFocused = focusedWindowId === previewState.windowId;

  const content = (
    <PreviewContainer
      $x={x}
      $y={y}
      onMouseEnter={() => {
        // Keep preview visible when hovering over it
        cancelHidePreview();
      }}
      onMouseLeave={() => {
        endPreviewHover();
      }}
    >
      <PreviewContent
        window={window}
        icon={previewState.icon}
        isFocused={isFocused}
      />
    </PreviewContainer>
  );

  return createPortal(content, document.body);
}

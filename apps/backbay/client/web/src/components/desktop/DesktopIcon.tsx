'use client';

import React from 'react';
import styled, { keyframes, css } from 'styled-components';
import { motion } from 'motion/react';
import type { AppIconName } from '@/types/iconography';
import { AppGlyph } from '@/components/icons/AppGlyph';

const fadeInOut = keyframes`
  0% { opacity: 0; transform: translateY(4px); }
  15% { opacity: 1; transform: translateY(0); }
  85% { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-2px); }
`;

const IconWrapper = styled(motion.button)<{ $selected: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  min-width: 88px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: ${({ $selected }) =>
    $selected ? 'rgba(212, 168, 75, 0.08)' : 'transparent'};
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 350ms ease-out;
  position: relative;

  /* Soft gold halo bloom when selected - ritualistic, not UI-ish */
  ${({ $selected }) =>
    $selected &&
    `
    box-shadow:
      0 0 24px 8px rgba(212, 168, 75, 0.12),
      0 0 48px 16px rgba(212, 168, 75, 0.06);
  `}

  &:hover {
    background: rgba(212, 168, 75, 0.06);
    box-shadow: 0 0 20px 4px rgba(212, 168, 75, 0.08);
  }

  &:focus-visible {
    outline: none;
    box-shadow:
      0 0 24px 8px rgba(212, 168, 75, 0.12),
      0 0 48px 16px rgba(212, 168, 75, 0.06);
  }
`;

const IconSymbol = styled.div<{ $selected: boolean }>`
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : theme.colors.textBase};
  transition: all 350ms ease-out;

  /* Micro-imperfection: subtle inner glow on hover - forged artifact feel */
  ${IconWrapper}:hover & {
    text-shadow:
      0 0 12px rgba(212, 168, 75, 0.25),
      0 0 24px rgba(212, 168, 75, 0.15);
    color: ${({ theme }) => theme.colors.textBright};
  }

  /* Selected state: sanctified glow */
  ${({ $selected }) =>
    $selected &&
    `
    text-shadow:
      0 0 16px rgba(212, 168, 75, 0.35),
      0 0 32px rgba(212, 168, 75, 0.2);
  `}
`;

const SvgIconWrapper = styled.div<{ $selected: boolean }>`
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 350ms ease-out;

  /* SVG filter for glow effect */
  ${IconWrapper}:hover & {
    filter: drop-shadow(0 0 8px rgba(212, 168, 75, 0.35));
  }

  ${({ $selected }) =>
    $selected &&
    `
    filter: drop-shadow(0 0 12px rgba(212, 168, 75, 0.4));
  `}

  object {
    width: 42px;
    height: 42px;
    pointer-events: none;
  }
`;

const IconLabel = styled.span<{ $selected: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : theme.colors.textBase};
  text-align: center;
  white-space: nowrap;
  line-height: 1.2;
  transition: color 350ms ease-out;

  ${IconWrapper}:hover & {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

/* Secondary meaning layer - classification tag */
const ClassificationTag = styled.div<{ $status: string }>`
  position: absolute;
  bottom: -18px;
  left: 50%;
  transform: translateX(-50%);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;

  /* Status-based coloring */
  color: ${({ $status, theme }) => {
    switch ($status) {
      case 'ACTIVE':
        return theme.colors.gold;
      case 'STANDBY':
        return theme.colors.steel;
      case 'PENDING':
        return theme.colors.textDim;
      case 'LOCKED':
        return theme.colors.textMuted;
      default:
        return theme.colors.textDim;
    }
  }};

  /* Animate on hover - fades in, holds, then fades out */
  ${IconWrapper}:hover & {
    animation: ${fadeInOut} 2s ease-out forwards;
  }
`;

const Dot = styled.span<{ $status: string }>`
  display: inline-block;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  margin: 0 4px;
  vertical-align: middle;
  background: ${({ $status, theme }) => {
    switch ($status) {
      case 'ACTIVE':
        return theme.colors.gold;
      case 'STANDBY':
        return theme.colors.steel;
      case 'PENDING':
        return '#a67c35';
      case 'LOCKED':
        return theme.colors.textMuted;
      default:
        return theme.colors.textDim;
    }
  }};

  /* Pulse animation for ACTIVE status */
  ${({ $status }) =>
    $status === 'ACTIVE' &&
    css`
      box-shadow: 0 0 4px rgba(212, 168, 75, 0.6);
    `}
`;

/* Economy metrics tag for clusters */
const EconomyTag = styled.div<{ $trend: string }>`
  position: absolute;
  bottom: -18px;
  left: 50%;
  transform: translateX(-50%);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.05em;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 4px;

  color: ${({ $trend, theme }) => {
    switch ($trend) {
      case 'up':
        return '#4ade80'; // green
      case 'down':
        return '#f87171'; // red
      default:
        return theme.colors.textDim;
    }
  }};

  ${IconWrapper}:hover & {
    animation: ${fadeInOut} 2s ease-out forwards;
  }
`;

const TrendArrow = styled.span<{ $trend: string }>`
  font-size: 10px;
  color: ${({ $trend }) => {
    switch ($trend) {
      case 'up':
        return '#4ade80';
      case 'down':
        return '#f87171';
      default:
        return 'inherit';
    }
  }};
`;

interface EconomyData {
  volume24h?: string;
  listings?: number;
  trend?: 'up' | 'down' | 'stable';
}

interface DesktopIconProps {
  id: string;
  icon: AppIconName;
  label: string;
  selected?: boolean;
  classification?: 'CORE' | 'CIV' | 'NET' | 'SYS' | 'CLUSTER';
  status?: 'ACTIVE' | 'STANDBY' | 'PENDING' | 'LOCKED';
  svgIcon?: string;
  economy?: EconomyData;
  onClick?: (e: React.MouseEvent) => void;
  onDoubleClick?: () => void;
}

export function DesktopIcon({
  id,
  icon,
  label,
  selected = false,
  classification,
  status = 'ACTIVE',
  svgIcon,
  economy,
  onClick,
  onDoubleClick,
}: DesktopIconProps) {
  const isCluster = classification === 'CLUSTER';
  const trend = economy?.trend || 'stable';
  const trendArrow = trend === 'up' ? '↑' : trend === 'down' ? '↓' : '−';

  return (
    <IconWrapper
      $selected={selected}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      whileTap={{ scale: 0.97 }}
      data-shell-target="icon"
      data-id={id}
    >
      {svgIcon ? (
        <SvgIconWrapper $selected={selected}>
          <object
            type="image/svg+xml"
            data={svgIcon}
            aria-label={label}
          />
        </SvgIconWrapper>
      ) : (
        <IconSymbol $selected={selected}>
          <AppGlyph name={icon} size={26} />
        </IconSymbol>
      )}
      <IconLabel $selected={selected}>{label}</IconLabel>

      {/* Show economy metrics for clusters, classification tag for nodes */}
      {isCluster && economy ? (
        <EconomyTag $trend={trend}>
          <TrendArrow $trend={trend}>{trendArrow}</TrendArrow>
          {economy.volume24h}
          <span style={{ opacity: 0.5 }}>•</span>
          {economy.listings} listings
        </EconomyTag>
      ) : (
        classification && (
          <ClassificationTag $status={status}>
            {classification}
            <Dot $status={status} />
            {status}
          </ClassificationTag>
        )
      )}
    </IconWrapper>
  );
}

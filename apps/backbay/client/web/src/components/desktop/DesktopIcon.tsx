'use client';

import styled, { keyframes, css } from 'styled-components';
import { motion } from 'motion/react';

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
  padding: 8px;
  width: 80px;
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
    background: rgba(74, 111, 165, 0.08);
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
  font-size: 28px;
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

const IconLabel = styled.span<{ $selected: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : theme.colors.textBase};
  text-align: center;
  word-break: break-word;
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

interface DesktopIconProps {
  id: string;
  icon: string;
  label: string;
  selected?: boolean;
  classification?: 'CORE' | 'CIV' | 'NET' | 'SYS';
  status?: 'ACTIVE' | 'STANDBY' | 'PENDING' | 'LOCKED';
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
  onClick,
  onDoubleClick,
}: DesktopIconProps) {
  return (
    <IconWrapper
      $selected={selected}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      whileTap={{ scale: 0.97 }}
      data-shell-target="icon"
      data-id={id}
    >
      <IconSymbol $selected={selected}>{icon}</IconSymbol>
      <IconLabel $selected={selected}>{label}</IconLabel>

      {classification && (
        <ClassificationTag $status={status}>
          {classification}
          <Dot $status={status} />
          {status}
        </ClassificationTag>
      )}
    </IconWrapper>
  );
}

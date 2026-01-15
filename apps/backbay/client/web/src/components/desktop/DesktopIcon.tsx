'use client';

import styled from 'styled-components';
import { motion } from 'framer-motion';

const IconWrapper = styled(motion.button)<{ $selected: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px;
  width: 80px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.goldGlow : 'transparent'};
  border: 1px solid
    ${({ $selected, theme }) =>
      $selected ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.steelGlow};
    border-color: ${({ theme }) => theme.colors.steel};
  }

  &:focus-visible {
    background: ${({ theme }) => theme.colors.goldGlow};
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const IconSymbol = styled.div`
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const IconLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
  text-align: center;
  word-break: break-word;
  line-height: 1.2;
`;

interface DesktopIconProps {
  icon: string;
  label: string;
  selected?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}

export function DesktopIcon({
  icon,
  label,
  selected = false,
  onClick,
  onDoubleClick,
}: DesktopIconProps) {
  return (
    <IconWrapper
      $selected={selected}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      whileTap={{ scale: 0.95 }}
    >
      <IconSymbol>{icon}</IconSymbol>
      <IconLabel>{label}</IconLabel>
    </IconWrapper>
  );
}

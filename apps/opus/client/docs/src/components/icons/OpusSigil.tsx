'use client';

import styled from 'styled-components';
import { OpusAppGlyph, type OpusIconName, OPUS_ICON_COLORS } from './OpusAppGlyph';

const SigilFrame = styled.div<{ $color: string; $size: number; $radius: number }>`
  width: ${({ $size }) => `${$size}px`};
  height: ${({ $size }) => `${$size}px`};
  border-radius: ${({ $radius }) => `${$radius}px`};
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  color: ${({ $color }) => $color};
  border: 1px solid color-mix(in srgb, ${({ $color }) => $color} 42%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, ${({ $color }) => $color} 16%, transparent);

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: color-mix(in srgb, ${({ $color }) => $color} 16%, transparent);
  }

  @supports not (background: color-mix(in srgb, white 50%, black)) {
    border: 1px solid ${({ $color }) => $color};
    box-shadow: none;

    &::before {
      background: ${({ $color }) => $color};
      opacity: 0.16;
    }
  }

  & > svg {
    position: relative;
    z-index: 1;
  }
`;

interface OpusSigilProps {
  name: OpusIconName;
  size?: number;
  glyphSize?: number;
}

export function OpusSigil({ name, size = 44, glyphSize = 24 }: OpusSigilProps) {
  const color = OPUS_ICON_COLORS[name] ?? 'var(--accent)';
  const radius = Math.max(6, Math.round(size * 0.18));

  return (
    <SigilFrame $color={color} $size={size} $radius={radius}>
      <OpusAppGlyph name={name} size={glyphSize} color={color} />
    </SigilFrame>
  );
}

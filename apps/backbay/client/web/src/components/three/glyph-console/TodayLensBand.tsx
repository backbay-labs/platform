'use client';

import { Html } from '@react-three/drei';
import React from 'react';
import styled from 'styled-components';
import type { GlyphConsole3DProps } from './types';

interface TodayLensBandProps {
  todaySummary: GlyphConsole3DProps['todaySummary'];
  onClick?: () => void;
  htmlPortal?: React.RefObject<HTMLDivElement | null>;
}

const BandButton = styled.button`
  display: flex;
  align-items: center;
  gap: 12px;
  border-radius: 999px;
  border: 1px solid rgba(212, 168, 75, 0.3);
  background: rgba(0, 0, 0, 0.7);
  padding: 6px 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  color: rgba(226, 232, 240, 0.9);
  transition: all 0.2s ease;
  backdrop-filter: blur(10px);

  &:hover {
    border-color: rgba(212, 168, 75, 0.6);
    background: rgba(0, 0, 0, 0.82);
  }
`;

const Dot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(212, 168, 75, 0.95);
  box-shadow: 0 0 10px rgba(212, 168, 75, 0.8);
`;

const Divider = styled.span`
  width: 1px;
  height: 12px;
  background: rgba(255, 255, 255, 0.12);
`;

const Label = styled.span`
  max-width: 180px;
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(248, 250, 252, 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const MutedLabel = styled(Label)`
  max-width: 150px;
  color: rgba(148, 163, 184, 0.8);
`;

export const TodayLensBand: React.FC<TodayLensBandProps> = ({
  todaySummary,
  onClick,
  htmlPortal,
}) => (
  <Html
    portal={htmlPortal as React.RefObject<HTMLElement> | undefined}
    position={[0, 1.1, 0]}
    center
    zIndexRange={[100, 0]}
    style={{ pointerEvents: 'auto' }}
  >
    <BandButton type="button" onClick={onClick}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Dot />
        ACT 0{todaySummary.actIndex + 1} / 0{todaySummary.actCount}
      </span>
      <Divider />
      <Label>{todaySummary.nowLabel}</Label>
      {todaySummary.nextLabel && (
        <>
          <Divider />
          <MutedLabel>Next: {todaySummary.nextLabel}</MutedLabel>
        </>
      )}
    </BandButton>
  </Html>
);

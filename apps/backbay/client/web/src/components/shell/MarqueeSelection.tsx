'use client';

import styled from 'styled-components';
import { useUiStore } from '@/state/uiStore';

const SelectionRect = styled.div`
  position: fixed;
  pointer-events: none;
  z-index: 9999;

  /* Translucent gold fill */
  background: rgba(212, 168, 75, 0.08);

  /* Gold border with dashed style for OS feel */
  border: 1px dashed rgba(212, 168, 75, 0.45);

  /* Subtle inner glow */
  box-shadow:
    inset 0 0 12px rgba(212, 168, 75, 0.06),
    0 0 8px rgba(212, 168, 75, 0.08);
`;

export function MarqueeSelection() {
  const selectionRect = useUiStore((s) => s.selectionRect);

  if (!selectionRect) return null;

  const { startX, startY, endX, endY } = selectionRect;

  // Compute actual bounds (handle any drag direction)
  const left = Math.min(startX, endX);
  const top = Math.min(startY, endY);
  const width = Math.abs(endX - startX);
  const height = Math.abs(endY - startY);

  // Don't render tiny selections (likely just clicks)
  if (width < 5 && height < 5) return null;

  return (
    <SelectionRect
      style={{
        left,
        top,
        width,
        height,
      }}
    />
  );
}

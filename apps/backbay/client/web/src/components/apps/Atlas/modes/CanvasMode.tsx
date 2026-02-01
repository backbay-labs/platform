'use client';

import { memo } from 'react';
import styled from 'styled-components';

const WorkArea = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 50%, rgba(212, 168, 75, 0.03) 0%, transparent 50%),
    linear-gradient(90deg, rgba(60, 60, 60, 0.4) 1px, transparent 1px),
    linear-gradient(rgba(60, 60, 60, 0.4) 1px, transparent 1px);
  background-size: 100% 100%, 40px 40px, 40px 40px;
  background-position: center, -1px -1px, -1px -1px;
`;

interface CanvasModeProps {
  children: React.ReactNode;
}

export const CanvasMode = memo(function CanvasMode({ children }: CanvasModeProps) {
  return <WorkArea>{children}</WorkArea>;
});

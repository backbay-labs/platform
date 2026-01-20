'use client';

import { memo } from 'react';
import styled from 'styled-components';

const Container = styled.div\`
  flex: 1;
  display: grid;
  grid-template-columns: 400px 1fr;
  gap: 1px;
  background: \${({ theme }) => theme.colors.borderSubtle};
\`;

const Pane = styled.div\`
  background: \${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
\`;

const Placeholder = styled.div\`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: \${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: \${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
\`;

export const WatchlistMode = memo(function WatchlistMode() {
  return (
    <Container>
      <Pane>
        <Placeholder>Symbol Table</Placeholder>
      </Pane>
      <Pane>
        <Placeholder>Analysis Pane</Placeholder>
      </Pane>
    </Container>
  );
});

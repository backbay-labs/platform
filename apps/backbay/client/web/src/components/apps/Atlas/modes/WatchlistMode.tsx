'use client';

import { memo } from 'react';
import styled from 'styled-components';
import { SymbolTable } from './watchlist/SymbolTable';
import { AnalysisPane } from './watchlist/AnalysisPane';

const Container = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 400px 1fr;
  gap: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const Pane = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

export const WatchlistMode = memo(function WatchlistMode() {
  return (
    <Container>
      <Pane>
        <SymbolTable />
      </Pane>
      <Pane>
        <AnalysisPane />
      </Pane>
    </Container>
  );
});

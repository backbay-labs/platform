'use client';

import { memo } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  flex: 1;
  display: grid;
  grid-template-columns: 300px 1fr 350px;
  gap: 1px;
  background: ${({ theme }) => theme.colors.borderSubtle};
`;

const Column = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  padding: 12px;
`;

const Placeholder = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

export const ExecuteMode = memo(function ExecuteMode() {
  return (
    <Container>
      <Column>
        <Placeholder>Order Book</Placeholder>
      </Column>
      <Column>
        <Placeholder>Order Entry</Placeholder>
      </Column>
      <Column>
        <Placeholder>Positions & P/L</Placeholder>
      </Column>
    </Container>
  );
});

'use client';

import styled from 'styled-components';

const Container = styled.span<{ $width?: string }>`
  display: inline-flex;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  letter-spacing: 1px;
  width: ${({ $width }) => $width ?? 'auto'};
`;

const FilledBlock = styled.span`
  color: ${({ theme }) => theme.colors.gold};
`;

const EmptyBlock = styled.span`
  color: ${({ theme }) => theme.colors.borderMid};
`;

interface ProgressBlocksProps {
  value: number; // 0-100
  segments?: number;
  width?: string;
  className?: string;
}

export function ProgressBlocks({
  value,
  segments = 10,
  width,
  className,
}: ProgressBlocksProps) {
  const filledCount = Math.round((value / 100) * segments);
  const emptyCount = segments - filledCount;

  return (
    <Container $width={width} className={className}>
      <FilledBlock>{'▓'.repeat(filledCount)}</FilledBlock>
      <EmptyBlock>{'░'.repeat(emptyCount)}</EmptyBlock>
    </Container>
  );
}

// Variant with percentage label
const LabeledContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Percent = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  min-width: 32px;
`;

interface LabeledProgressBlocksProps extends ProgressBlocksProps {
  showPercent?: boolean;
}

export function LabeledProgressBlocks({
  value,
  segments = 10,
  showPercent = true,
  width,
  className,
}: LabeledProgressBlocksProps) {
  return (
    <LabeledContainer className={className}>
      <ProgressBlocks value={value} segments={segments} width={width} />
      {showPercent && <Percent>{Math.round(value)}%</Percent>}
    </LabeledContainer>
  );
}

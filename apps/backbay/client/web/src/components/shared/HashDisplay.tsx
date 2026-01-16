'use client';

import { useState, useCallback } from 'react';
import styled from 'styled-components';

const Container = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const Hash = styled.code`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  background: ${({ theme }) => theme.colors.bgRaised};
  padding: 2px 6px;
  border-radius: 2px;
`;

const CopyButton = styled.button<{ $copied: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  background: transparent;
  border: 1px solid ${({ theme, $copied }) =>
    $copied ? theme.colors.gold : theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme, $copied }) =>
    $copied ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;
  text-transform: uppercase;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

interface HashDisplayProps {
  hash: string;
  truncate?: number;
  copyable?: boolean;
  prefix?: string;
  className?: string;
}

export function HashDisplay({
  hash,
  truncate = 12,
  copyable = true,
  prefix,
  className,
}: HashDisplayProps) {
  const [copied, setCopied] = useState(false);

  const displayHash = truncate && hash.length > truncate
    ? `${hash.slice(0, truncate)}...`
    : hash;

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy hash:', err);
    }
  }, [hash]);

  return (
    <Container className={className}>
      <Hash>
        {prefix && <span>{prefix}</span>}
        {displayHash}
      </Hash>
      {copyable && (
        <CopyButton onClick={handleCopy} $copied={copied}>
          {copied ? 'COPIED' : 'COPY'}
        </CopyButton>
      )}
    </Container>
  );
}

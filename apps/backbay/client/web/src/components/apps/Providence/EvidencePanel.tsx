'use client';

import { useState, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';

// Providence color palette
const PROVIDENCE = {
  navy: '#0A1628',
  navyLight: '#142440',
  navyMid: '#1A2D4A',
  gold: '#C9A227',
  goldDim: '#9E7D1E',
  goldGlow: '#C9A22733',
  parchment: '#F5F0E6',
  parchmentDim: '#E8E0D0',
  parchmentMuted: '#C5BBA8',
  success: '#2ecc71',
  successGlow: '#2ecc7133',
  warning: '#f39c12',
} as const;

// Animations
const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const copyFlash = keyframes`
  0% { background: ${PROVIDENCE.gold}33; }
  100% { background: transparent; }
`;

// Container
const Panel = styled.div`
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 4px;
  overflow: hidden;
`;

const PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background: linear-gradient(135deg, ${PROVIDENCE.navyMid} 0%, ${PROVIDENCE.navyLight} 100%);
  border-bottom: 1px solid ${PROVIDENCE.gold}22;
`;

const PanelTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${PROVIDENCE.gold};
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const TitleIcon = styled.span`
  font-size: 14px;
`;

const VerifiedStatus = styled.span<{ $verified: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${({ $verified }) => ($verified ? PROVIDENCE.success : PROVIDENCE.parchmentMuted)};
  background: ${({ $verified }) => ($verified ? PROVIDENCE.successGlow : `${PROVIDENCE.navy}88`)};
  border: 1px solid ${({ $verified }) => ($verified ? `${PROVIDENCE.success}44` : `${PROVIDENCE.parchmentMuted}33`)};
  border-radius: 2px;
`;

const StatusDot = styled.span<{ $verified: boolean }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $verified }) => ($verified ? PROVIDENCE.success : PROVIDENCE.parchmentMuted)};
`;

const PanelContent = styled.div`
  padding: 16px;
`;

const EvidenceRow = styled.div<{ $copied?: boolean }>`
  margin-bottom: 16px;
  padding: 12px;
  background: ${PROVIDENCE.navy}66;
  border: 1px solid ${PROVIDENCE.gold}11;
  border-radius: 3px;
  animation: ${({ $copied }) => ($copied ? copyFlash : 'none')} 0.5s ease-out;

  &:last-child {
    margin-bottom: 0;
  }
`;

const EvidenceLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${PROVIDENCE.parchmentMuted};
  margin-bottom: 8px;
`;

const EvidenceValueRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const EvidenceValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${PROVIDENCE.parchment};
  word-break: break-all;
  flex: 1;
`;

const HashValue = styled.span`
  color: ${PROVIDENCE.parchmentDim};
`;

const CopyButton = styled.button`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  font-size: 12px;
  color: ${PROVIDENCE.parchmentMuted};
  background: ${PROVIDENCE.navyMid};
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${PROVIDENCE.gold};
    border-color: ${PROVIDENCE.gold}44;
    background: ${PROVIDENCE.gold}11;
  }
`;

const NodeLink = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${PROVIDENCE.gold};
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  transition: color 0.15s ease;
  text-align: left;

  &:hover {
    color: ${PROVIDENCE.parchment};
    text-decoration: underline;
  }
`;

const TimestampValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${PROVIDENCE.parchmentDim};
`;

const LedgerLink = styled.a`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 16px;
  margin-top: 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.gold};
  background: transparent;
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 3px;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${PROVIDENCE.gold}11;
    border-color: ${PROVIDENCE.gold}66;
  }
`;

const LedgerIcon = styled.span`
  font-size: 14px;
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 24px 16px;
`;

const EmptyIcon = styled.div`
  font-size: 28px;
  margin-bottom: 12px;
  opacity: 0.5;
`;

const EmptyText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${PROVIDENCE.parchmentMuted};
  margin: 0;
  line-height: 1.5;
`;

// Helper functions
function truncateHash(hash: string | null): string {
  if (!hash) return '-';
  if (hash.length <= 19) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-8)}`;
}

function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return '-';

  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  if (diffDays < 30) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface EvidencePanelProps {
  isVerified: boolean;
  receiptHash: string | null;
  artifactHash: string | null;
  signerNodeId: string | null;
  signedAt: string | null;
  onViewNode?: (nodeId: string) => void;
}

export function EvidencePanel({
  isVerified,
  receiptHash,
  artifactHash,
  signerNodeId,
  signedAt,
  onViewNode,
}: EvidencePanelProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = useCallback(async (value: string | null, field: string) => {
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1500);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  }, []);

  const hasEvidence = receiptHash || artifactHash || signerNodeId;

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>
          <TitleIcon>{'>'}</TitleIcon>
          Verification Evidence
        </PanelTitle>
        <VerifiedStatus $verified={isVerified}>
          <StatusDot $verified={isVerified} />
          {isVerified ? 'Verified' : 'Unverified'}
        </VerifiedStatus>
      </PanelHeader>

      <PanelContent>
        {hasEvidence ? (
          <>
            {receiptHash && (
              <EvidenceRow $copied={copiedField === 'receipt'}>
                <EvidenceLabel>Receipt Hash</EvidenceLabel>
                <EvidenceValueRow>
                  <EvidenceValue>
                    <HashValue>{truncateHash(receiptHash)}</HashValue>
                  </EvidenceValue>
                  <CopyButton
                    onClick={() => handleCopy(receiptHash, 'receipt')}
                    title="Copy full hash"
                  >
                    {copiedField === 'receipt' ? '>' : '[]'}
                  </CopyButton>
                </EvidenceValueRow>
              </EvidenceRow>
            )}

            {artifactHash && (
              <EvidenceRow $copied={copiedField === 'artifact'}>
                <EvidenceLabel>Artifact Hash</EvidenceLabel>
                <EvidenceValueRow>
                  <EvidenceValue>
                    <HashValue>{truncateHash(artifactHash)}</HashValue>
                  </EvidenceValue>
                  <CopyButton
                    onClick={() => handleCopy(artifactHash, 'artifact')}
                    title="Copy full hash"
                  >
                    {copiedField === 'artifact' ? '>' : '[]'}
                  </CopyButton>
                </EvidenceValueRow>
              </EvidenceRow>
            )}

            {signerNodeId && (
              <EvidenceRow>
                <EvidenceLabel>Signer Node</EvidenceLabel>
                <EvidenceValueRow>
                  {onViewNode ? (
                    <NodeLink onClick={() => onViewNode(signerNodeId)}>
                      {truncateHash(signerNodeId)}
                    </NodeLink>
                  ) : (
                    <EvidenceValue>
                      <HashValue>{truncateHash(signerNodeId)}</HashValue>
                    </EvidenceValue>
                  )}
                  <CopyButton
                    onClick={() => handleCopy(signerNodeId, 'signer')}
                    title="Copy node ID"
                  >
                    {copiedField === 'signer' ? '>' : '[]'}
                  </CopyButton>
                </EvidenceValueRow>
              </EvidenceRow>
            )}

            {signedAt && (
              <EvidenceRow>
                <EvidenceLabel>Signed At</EvidenceLabel>
                <TimestampValue>{formatRelativeTime(signedAt)}</TimestampValue>
              </EvidenceRow>
            )}

            <LedgerLink href="#" onClick={(e) => e.preventDefault()}>
              <LedgerIcon>{'>'}</LedgerIcon>
              View on Ledger
            </LedgerLink>
          </>
        ) : (
          <EmptyState>
            <EmptyIcon>?</EmptyIcon>
            <EmptyText>
              No verification evidence available.
              This listing has not been signed by an Aegis node.
            </EmptyText>
          </EmptyState>
        )}
      </PanelContent>
    </Panel>
  );
}

'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { HashDisplay } from '@/components/shared/HashDisplay';
import { stubReceipts, stubDisputes } from './stubData';
import type { Receipt, ReceiptStatus } from '@/types/entities';

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const Header = styled.header`
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Icon = styled.span`
  font-size: 24px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

// Tab Navigation
const TabBar = styled.div`
  display: flex;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 0 16px;
`;

const Tab = styled.button<{ $active: boolean }>`
  padding: 12px 20px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  background: transparent;
  border: none;
  border-bottom: 2px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

// Content Area
const ContentArea = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const ListPane = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const FilterRow = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
`;

const FilterButton = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  padding: 6px 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $active, theme }) =>
    $active
      ? `
        background: ${theme.colors.goldGlow};
        border: 1px solid ${theme.colors.gold};
        color: ${theme.colors.gold};
      `
      : `
        background: transparent;
        border: 1px solid ${theme.colors.borderMid};
        color: ${theme.colors.textDim};
        &:hover { border-color: ${theme.colors.textMuted}; color: ${theme.colors.textBase}; }
      `}
`;

// Table
const Table = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  overflow: hidden;
`;

const TableHeader = styled.div`
  display: grid;
  grid-template-columns: 100px 100px 80px 100px 100px;
  gap: 12px;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const TableHeaderCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TableRow = styled.div<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: 100px 100px 80px 100px 100px;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  transition: background 0.15s ease;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.bgRaised : 'transparent'};
  border-left: ${({ $selected, theme }) =>
    $selected ? `3px solid ${theme.colors.gold}` : '3px solid transparent'};

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const TableCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  display: flex;
  align-items: center;
`;

const ReceiptId = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.gold};
`;

const StatusBadge = styled.span<{ $status: ReceiptStatus }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;

  ${({ $status }) => {
    switch ($status) {
      case 'passed':
        return `background: rgba(46, 204, 113, 0.15); color: #2ecc71;`;
      case 'failed':
        return `background: rgba(255, 107, 107, 0.15); color: #ff6b6b;`;
      case 'pending':
        return `background: rgba(136, 136, 136, 0.15); color: #888;`;
      default:
        return `background: rgba(136, 136, 136, 0.15); color: #888;`;
    }
  }}
`;

const AnchorBadge = styled.span<{ $anchored: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ $anchored, theme }) =>
    $anchored ? '#2ecc71' : theme.colors.textMuted};
`;

// Disputes Section
const DisputeCard = styled.div`
  margin-top: 16px;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid #c9a227;
  border-radius: 2px;
`;

const DisputeHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const DisputeTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: #c9a227;
`;

const DisputeStatus = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  background: rgba(201, 162, 39, 0.15);
  color: #c9a227;
  border-radius: 2px;
  text-transform: uppercase;
`;

const DisputeReason = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
`;

const DisputeButton = styled.button`
  margin-top: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid #c9a227;
  border-radius: 2px;
  color: #c9a227;
  cursor: pointer;
  text-transform: uppercase;

  &:hover {
    background: rgba(201, 162, 39, 0.1);
  }
`;

// Detail Panel
const DetailPanel = styled.div`
  width: 340px;
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow-y: auto;
  padding: 16px;
`;

const DetailHeader = styled.div`
  margin-bottom: 16px;
`;

const DetailTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0 0 8px 0;
`;

const DetailMeta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const MetaRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const MetaLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const MetaValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const SectionTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 16px 0 8px 0;
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const HashSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const HashRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const HashLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const PolicyList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const PolicyItem = styled.div<{ $verified: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ $verified }) => ($verified ? '#2ecc71' : '#ff6b6b')};
`;

const PolicyCheck = styled.span`
  font-size: 12px;
`;

const GatesTable = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  overflow: hidden;
`;

const GateRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 60px 80px 80px;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const GateCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
`;

const GateResult = styled.span<{ $result: 'pass' | 'fail' }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 4px;
  border-radius: 2px;
  text-transform: uppercase;

  ${({ $result }) =>
    $result === 'pass'
      ? `background: rgba(46, 204, 113, 0.15); color: #2ecc71;`
      : `background: rgba(255, 107, 107, 0.15); color: #ff6b6b;`}
`;

const AnchorSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const AnchorItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const AnchorProvider = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const ActionButtons = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 16px;
`;

const ActionButton = styled.button<{ $variant?: 'primary' | 'secondary' }>`
  flex: 1;
  padding: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $variant, theme }) =>
    $variant === 'primary'
      ? `
        background: ${theme.colors.gold};
        border: none;
        color: ${theme.colors.bgVoid};
        &:hover { filter: brightness(1.15); }
      `
      : `
        background: transparent;
        border: 1px solid ${theme.colors.borderMid};
        color: ${theme.colors.textDim};
        &:hover { border-color: ${theme.colors.gold}; color: ${theme.colors.gold}; }
      `}
`;

// Footer
const Footer = styled.footer`
  padding: 10px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const FooterItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

// ============================================================================
// Component
// ============================================================================

type TabId = 'receipts' | 'disputes' | 'anchored';
type FilterId = 'all' | 'passed' | 'failed' | 'pending';

interface VerifyProps {
  id: string;
}

export function Verify({ id }: VerifyProps) {
  const [activeTab, setActiveTab] = useState<TabId>('receipts');
  const [filter, setFilter] = useState<FilterId>('all');
  const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(stubReceipts[0]);

  const filteredReceipts = stubReceipts.filter((r) => {
    if (filter === 'all') return true;
    return r.status === filter;
  });

  return (
    <Container>
      <Header>
        <TitleRow>
          <Icon>✓</Icon>
          <Title>Verify</Title>
        </TitleRow>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'receipts'} onClick={() => setActiveTab('receipts')}>
          ✓ Receipts
        </Tab>
        <Tab $active={activeTab === 'disputes'} onClick={() => setActiveTab('disputes')}>
          Disputes
        </Tab>
        <Tab $active={activeTab === 'anchored'} onClick={() => setActiveTab('anchored')}>
          Anchored
        </Tab>
      </TabBar>

      <ContentArea>
        <ListPane>
          <FilterRow>
            {(['all', 'passed', 'failed', 'pending'] as FilterId[]).map((f) => (
              <FilterButton
                key={f}
                $active={filter === f}
                onClick={() => setFilter(f)}
              >
                {f}
              </FilterButton>
            ))}
          </FilterRow>

          <Table>
            <TableHeader>
              <TableHeaderCell>Receipt ID</TableHeaderCell>
              <TableHeaderCell>Job</TableHeaderCell>
              <TableHeaderCell>Gates</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Anchored</TableHeaderCell>
            </TableHeader>
            {filteredReceipts.map((receipt) => (
              <TableRow
                key={receipt.id}
                $selected={selectedReceipt?.id === receipt.id}
                onClick={() => setSelectedReceipt(receipt)}
              >
                <TableCell><ReceiptId>{receipt.id}</ReceiptId></TableCell>
                <TableCell>{receipt.job_id}</TableCell>
                <TableCell>
                  {receipt.gates.length > 0
                    ? `${receipt.gates.filter((g) => g.result === 'pass').length}/${receipt.gates.length}`
                    : '—'}
                </TableCell>
                <TableCell>
                  <StatusBadge $status={receipt.status}>{receipt.status}</StatusBadge>
                </TableCell>
                <TableCell>
                  <AnchorBadge $anchored={receipt.anchors.length > 0}>
                    {receipt.anchors.length > 0
                      ? `✓ ${receipt.anchors[0].provider.toUpperCase()}`
                      : '—'}
                  </AnchorBadge>
                </TableCell>
              </TableRow>
            ))}
          </Table>

          {stubDisputes.length > 0 && (
            <>
              {stubDisputes.map((dispute) => (
                <DisputeCard key={dispute.id}>
                  <DisputeHeader>
                    <DisputeTitle>{dispute.id}: {dispute.receipt_id} gate failure contested</DisputeTitle>
                    <DisputeStatus>{dispute.status}</DisputeStatus>
                  </DisputeHeader>
                  <DisputeReason>{dispute.reason}</DisputeReason>
                  <DisputeButton>VIEW DISPUTE</DisputeButton>
                </DisputeCard>
              ))}
            </>
          )}
        </ListPane>

        {selectedReceipt && (
          <DetailPanel>
            <DetailHeader>
              <DetailTitle>RECEIPT: {selectedReceipt.id}</DetailTitle>
              <DetailMeta>
                <MetaRow>
                  <MetaLabel>Job</MetaLabel>
                  <MetaValue>{selectedReceipt.job_id}</MetaValue>
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Node</MetaLabel>
                  <MetaValue>{selectedReceipt.node_id}</MetaValue>
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Status</MetaLabel>
                  <StatusBadge $status={selectedReceipt.status}>
                    {selectedReceipt.status}
                  </StatusBadge>
                </MetaRow>
              </DetailMeta>
            </DetailHeader>

            <SectionTitle>Hashes</SectionTitle>
            <HashSection>
              <HashRow>
                <HashLabel>Input</HashLabel>
                <HashDisplay hash={selectedReceipt.hashes.input} truncate={20} />
              </HashRow>
              <HashRow>
                <HashLabel>Output</HashLabel>
                <HashDisplay
                  hash={selectedReceipt.hashes.output || '(pending)'}
                  truncate={20}
                  copyable={!!selectedReceipt.hashes.output}
                />
              </HashRow>
              <HashRow>
                <HashLabel>Proof</HashLabel>
                <HashDisplay
                  hash={selectedReceipt.hashes.proof || '(pending)'}
                  truncate={20}
                  copyable={!!selectedReceipt.hashes.proof}
                />
              </HashRow>
            </HashSection>

            {selectedReceipt.policies.length > 0 && (
              <>
                <SectionTitle>Policy Envelope</SectionTitle>
                <PolicyList>
                  {selectedReceipt.policies.map((policy) => (
                    <PolicyItem key={policy.policy_id} $verified={policy.verified}>
                      <PolicyCheck>{policy.verified ? '✓' : '✗'}</PolicyCheck>
                      {policy.policy_id}
                    </PolicyItem>
                  ))}
                </PolicyList>
              </>
            )}

            {selectedReceipt.gates.length > 0 && (
              <>
                <SectionTitle>Gate Outcomes</SectionTitle>
                <GatesTable>
                  <GateRow>
                    <GateCell style={{ fontWeight: 600 }}>Gate</GateCell>
                    <GateCell style={{ fontWeight: 600 }}>Result</GateCell>
                    <GateCell style={{ fontWeight: 600 }}>Score</GateCell>
                    <GateCell style={{ fontWeight: 600 }}>Threshold</GateCell>
                  </GateRow>
                  {selectedReceipt.gates.map((gate) => (
                    <GateRow key={gate.gate_name}>
                      <GateCell>{gate.gate_name}</GateCell>
                      <GateCell>
                        <GateResult $result={gate.result}>{gate.result}</GateResult>
                      </GateCell>
                      <GateCell>{String(gate.score)}</GateCell>
                      <GateCell>{gate.threshold != null ? `> ${gate.threshold}` : '—'}</GateCell>
                    </GateRow>
                  ))}
                </GatesTable>
              </>
            )}

            <SectionTitle>Anchor Status</SectionTitle>
            <AnchorSection>
              {selectedReceipt.anchors.length > 0 ? (
                selectedReceipt.anchors.map((anchor) => (
                  <AnchorItem key={anchor.uri}>
                    <AnchorProvider>{anchor.provider}</AnchorProvider>
                    <HashDisplay hash={anchor.uri} truncate={24} />
                  </AnchorItem>
                ))
              ) : (
                <MetaValue style={{ color: '#888' }}>(not anchored)</MetaValue>
              )}
              {selectedReceipt.anchors.length === 0 && (
                <ActionButton>ANCHOR (stub)</ActionButton>
              )}
            </AnchorSection>

            <ActionButtons>
              <ActionButton>OPEN DISPUTE (stub)</ActionButton>
            </ActionButtons>
          </DetailPanel>
        )}
      </ContentArea>

      <Footer>
        <FooterItem>✓ VERIFY v0.1.0</FooterItem>
        <FooterItem>RECEIPTS: {stubReceipts.length}</FooterItem>
        <FooterItem>INSTANCE: VER-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}

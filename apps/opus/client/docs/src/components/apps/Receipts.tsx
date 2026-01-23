'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
  display: flex;
  flex-direction: column;
`;

const Header = styled.div`
  padding: 20px 24px;
  border-bottom: 1px solid var(--border-subtle);
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 24px;
  color: var(--text-bright);
  margin-bottom: 4px;
`;

const Subtitle = styled.p`
  font-size: 14px;
  color: var(--text-dim);
`;

const FilterBar = styled.div`
  padding: 12px 24px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  gap: 8px;
`;

const FilterButton = styled.button<{ $active?: boolean }>`
  padding: 6px 12px;
  background: ${({ $active }) => $active ? 'var(--accent-glow)' : 'transparent'};
  border: 1px solid ${({ $active }) => $active ? 'var(--accent)' : 'var(--border-mid)'};
  border-radius: 4px;
  color: ${({ $active }) => $active ? 'var(--accent)' : 'var(--text-dim)'};
  font-size: 12px;
  font-family: var(--font-mono);
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: var(--bg-raised);
  }
`;

const Content = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const TableContainer = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px 24px;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
`;

const Th = styled.th`
  text-align: left;
  padding: 12px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border-subtle);
`;

const Tr = styled(motion.tr)<{ $selected?: boolean }>`
  cursor: pointer;
  background: ${({ $selected }) => $selected ? 'var(--accent-glow)' : 'transparent'};

  &:hover {
    background: var(--bg-surface);
  }
`;

const Td = styled.td`
  padding: 12px 16px;
  font-size: 13px;
  border-bottom: 1px solid var(--border-subtle);
`;

const TypeBadge = styled.span<{ $type: string }>`
  display: inline-block;
  padding: 2px 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  border-radius: 2px;
  background: ${({ $type }) =>
    $type === 'consent' ? 'rgba(74, 222, 128, 0.2)' :
    $type === 'decision' ? 'rgba(91, 164, 212, 0.2)' :
    $type === 'override' ? 'rgba(251, 191, 36, 0.2)' :
    'rgba(168, 184, 204, 0.2)'
  };
  color: ${({ $type }) =>
    $type === 'consent' ? 'var(--status-healthy)' :
    $type === 'decision' ? 'var(--accent)' :
    $type === 'override' ? 'var(--status-warning)' :
    'var(--text-dim)'
  };
`;

const HashText = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
`;

const DetailPanel = styled.aside`
  width: 320px;
  background: var(--bg-surface);
  border-left: 1px solid var(--border-subtle);
  padding: 20px;
  overflow-y: auto;
`;

const DetailSection = styled.div`
  margin-bottom: 20px;
`;

const DetailLabel = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted);
  margin-bottom: 6px;
`;

const DetailValue = styled.div`
  font-size: 14px;
  color: var(--text-bright);
`;

const VerificationBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  background: rgba(74, 222, 128, 0.1);
  border: 1px solid var(--status-healthy);
  border-radius: 4px;
  margin-top: 16px;
`;

const VerificationIcon = styled.span`
  font-size: 18px;
`;

const VerificationText = styled.div`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--status-healthy);
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const RECEIPTS = [
  { id: 1, timestamp: '2024-01-15 14:32:18', type: 'consent', actor: 'Patient P-4821', action: 'Consented to treatment plan', hash: '8f3a2b1c' },
  { id: 2, timestamp: '2024-01-15 14:28:45', type: 'decision', actor: 'Care Plan AI', action: 'Generated medication recommendation', hash: '2d4e6f8a' },
  { id: 3, timestamp: '2024-01-15 14:25:12', type: 'override', actor: 'Dr. Chen', action: 'Modified dosage recommendation', hash: 'b1c3d5e7' },
  { id: 4, timestamp: '2024-01-15 14:20:33', type: 'handoff', actor: 'System', action: 'Transferred to cardiology', hash: 'f9a8b7c6' },
  { id: 5, timestamp: '2024-01-15 14:15:00', type: 'consent', actor: 'Patient P-4820', action: 'Consented to data sharing', hash: '3e5f7a9b' },
  { id: 6, timestamp: '2024-01-15 14:10:22', type: 'decision', actor: 'Triage AI', action: 'Assigned urgency level: HIGH', hash: 'c7d9e1f3' },
  { id: 7, timestamp: '2024-01-15 14:05:41', type: 'handoff', actor: 'Intake', action: 'Completed intake for P-4822', hash: 'a2b4c6d8' },
];

interface ReceiptsProps {
  windowId: string;
  templateId?: string;
}

export function Receipts({ windowId, templateId }: ReceiptsProps) {
  const [filter, setFilter] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState(RECEIPTS[0]);

  const filteredReceipts = filter
    ? RECEIPTS.filter(r => r.type === filter)
    : RECEIPTS;

  return (
    <Container>
      <Header>
        <Title>Receipts</Title>
        <Subtitle>Every action has provenance</Subtitle>
      </Header>

      <FilterBar>
        <FilterButton $active={filter === null} onClick={() => setFilter(null)}>
          All
        </FilterButton>
        <FilterButton $active={filter === 'consent'} onClick={() => setFilter('consent')}>
          Consent
        </FilterButton>
        <FilterButton $active={filter === 'decision'} onClick={() => setFilter('decision')}>
          Decision
        </FilterButton>
        <FilterButton $active={filter === 'override'} onClick={() => setFilter('override')}>
          Override
        </FilterButton>
        <FilterButton $active={filter === 'handoff'} onClick={() => setFilter('handoff')}>
          Handoff
        </FilterButton>
      </FilterBar>

      <Content>
        <TableContainer>
          <Table>
            <thead>
              <tr>
                <Th>Timestamp</Th>
                <Th>Type</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Hash</Th>
              </tr>
            </thead>
            <tbody>
              {filteredReceipts.map((receipt, index) => (
                <Tr
                  key={receipt.id}
                  $selected={selectedReceipt.id === receipt.id}
                  onClick={() => setSelectedReceipt(receipt)}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <Td>
                    <HashText>{receipt.timestamp}</HashText>
                  </Td>
                  <Td>
                    <TypeBadge $type={receipt.type}>{receipt.type}</TypeBadge>
                  </Td>
                  <Td>{receipt.actor}</Td>
                  <Td>{receipt.action}</Td>
                  <Td>
                    <HashText>{receipt.hash}...</HashText>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableContainer>

        <DetailPanel>
          <DetailSection>
            <DetailLabel>Receipt ID</DetailLabel>
            <DetailValue style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
              {selectedReceipt.hash}e4f5a6b7c8d9
            </DetailValue>
          </DetailSection>

          <DetailSection>
            <DetailLabel>Timestamp</DetailLabel>
            <DetailValue>{selectedReceipt.timestamp} UTC</DetailValue>
          </DetailSection>

          <DetailSection>
            <DetailLabel>Type</DetailLabel>
            <TypeBadge $type={selectedReceipt.type}>{selectedReceipt.type}</TypeBadge>
          </DetailSection>

          <DetailSection>
            <DetailLabel>Actor</DetailLabel>
            <DetailValue>{selectedReceipt.actor}</DetailValue>
          </DetailSection>

          <DetailSection>
            <DetailLabel>Action</DetailLabel>
            <DetailValue>{selectedReceipt.action}</DetailValue>
          </DetailSection>

          <DetailSection>
            <DetailLabel>Chain Reference</DetailLabel>
            <DetailValue style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-dim)' }}>
              block: 1847291<br />
              prev: 7c8d9e0f1a2b
            </DetailValue>
          </DetailSection>

          <VerificationBadge>
            <VerificationIcon>✓</VerificationIcon>
            <VerificationText>Cryptographically Verified</VerificationText>
          </VerificationBadge>
        </DetailPanel>
      </Content>
    </Container>
  );
}

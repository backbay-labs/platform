'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { StatusIndicator } from '@/components/shared/StatusIndicator';
import { TrustBadge } from '@/components/shared/TrustBadge';
import { stubNodes, meshHealthPercent } from './stubData';
import type { Node, NodeType, TrustTier, NodeStatus } from '@/types/entities';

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

const FilterSection = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
`;

const FilterRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const FilterLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const FilterButton = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  padding: 4px 10px;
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
  grid-template-columns: 140px 100px 80px 80px 80px 60px;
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
  grid-template-columns: 140px 100px 80px 80px 80px 60px;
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

const NodeId = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.gold};
`;

const TypeBadge = styled.span<{ $type: NodeType }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: capitalize;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'operator':
        return `background: ${theme.colors.goldGlow}; color: ${theme.colors.gold};`;
      case 'fab':
        return `background: ${theme.colors.steelGlow}; color: ${theme.colors.steelBright};`;
      case 'verifier':
        return `background: rgba(46, 204, 113, 0.15); color: #2ecc71;`;
      case 'relay':
        return `background: rgba(136, 136, 136, 0.15); color: #888;`;
      default:
        return `background: rgba(136, 136, 136, 0.15); color: #888;`;
    }
  }}
`;

const UptimeCell = styled(TableCell)<{ $status: NodeStatus }>`
  color: ${({ $status }) => ($status === 'offline' ? '#888' : 'inherit')};
`;

const ActionButton = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const LoadMoreButton = styled.button`
  width: 100%;
  padding: 12px;
  margin-top: 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const NodeCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 8px;
  display: block;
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
  margin: 0 0 12px 0;
`;

const DetailMeta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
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

const CapabilityList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const CapabilityItem = styled.li`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  padding: 4px 0;
  padding-left: 16px;
  position: relative;

  &::before {
    content: '•';
    position: absolute;
    left: 0;
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const PolicyList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const PolicyItem = styled.li`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  padding: 4px 0;
  padding-left: 16px;
  position: relative;

  &::before {
    content: '•';
    position: absolute;
    left: 0;
    color: ${({ theme }) => theme.colors.steelBright};
  }
`;

const OfferCard = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  margin-bottom: 8px;
`;

const OfferTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 8px;
`;

const OfferMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const OfferButton = styled.button`
  width: 100%;
  margin-top: 8px;
  padding: 6px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.goldGlow};
  }
`;

const BackButton = styled.button`
  width: 100%;
  margin-top: 16px;
  padding: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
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

type TabId = 'directory' | 'detail';

interface NodesProps {
  id: string;
}

export function Nodes({ id }: NodesProps) {
  const [activeTab, setActiveTab] = useState<TabId>('directory');
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [typeFilter, setTypeFilter] = useState<NodeType | 'all'>('all');
  const [tierFilter, setTierFilter] = useState<TrustTier | 'all'>('all');

  const filteredNodes = stubNodes.filter((node) => {
    if (typeFilter !== 'all' && node.type !== typeFilter) return false;
    if (tierFilter !== 'all' && node.trust_tier !== tierFilter) return false;
    return true;
  });

  const handleNodeClick = (node: Node) => {
    setSelectedNode(node);
  };

  return (
    <Container>
      <Header>
        <TitleRow>
          <Icon>⬢</Icon>
          <Title>Nodes</Title>
        </TitleRow>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'directory'} onClick={() => setActiveTab('directory')}>
          ⬢ Directory
        </Tab>
        <Tab $active={activeTab === 'detail'} onClick={() => setActiveTab('detail')}>
          Detail
        </Tab>
      </TabBar>

      <ContentArea>
        <ListPane>
          <FilterSection>
            <FilterRow>
              <FilterLabel>Filter:</FilterLabel>
              <FilterButton $active={typeFilter === 'all'} onClick={() => setTypeFilter('all')}>
                All
              </FilterButton>
              <FilterButton $active={typeFilter === 'operator'} onClick={() => setTypeFilter('operator')}>
                Operators
              </FilterButton>
              <FilterButton $active={typeFilter === 'fab'} onClick={() => setTypeFilter('fab')}>
                Fabs
              </FilterButton>
              <FilterButton $active={typeFilter === 'verifier'} onClick={() => setTypeFilter('verifier')}>
                Verifiers
              </FilterButton>
              <FilterButton $active={typeFilter === 'relay'} onClick={() => setTypeFilter('relay')}>
                Relays
              </FilterButton>
            </FilterRow>
            <FilterRow>
              <FilterLabel>Tier:</FilterLabel>
              <FilterButton $active={tierFilter === 'all'} onClick={() => setTierFilter('all')}>
                All
              </FilterButton>
              <FilterButton $active={tierFilter === 'gold'} onClick={() => setTierFilter('gold')}>
                Gold
              </FilterButton>
              <FilterButton $active={tierFilter === 'silver'} onClick={() => setTierFilter('silver')}>
                Silver
              </FilterButton>
              <FilterButton $active={tierFilter === 'bronze'} onClick={() => setTierFilter('bronze')}>
                Bronze
              </FilterButton>
            </FilterRow>
          </FilterSection>

          <Table>
            <TableHeader>
              <TableHeaderCell>Node ID</TableHeaderCell>
              <TableHeaderCell>Type</TableHeaderCell>
              <TableHeaderCell>Tier</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Uptime</TableHeaderCell>
              <TableHeaderCell>Act</TableHeaderCell>
            </TableHeader>
            {filteredNodes.map((node) => (
              <TableRow
                key={node.id}
                $selected={selectedNode?.id === node.id}
                onClick={() => handleNodeClick(node)}
              >
                <TableCell><NodeId>{node.id}</NodeId></TableCell>
                <TableCell><TypeBadge $type={node.type}>{node.type}</TypeBadge></TableCell>
                <TableCell><TrustBadge tier={node.trust_tier} size="sm" /></TableCell>
                <TableCell><StatusIndicator status={node.status} showLabel /></TableCell>
                <UptimeCell $status={node.status}>
                  {node.status !== 'offline' ? `${node.uptime_percent}%` : '—'}
                </UptimeCell>
                <TableCell><ActionButton>→</ActionButton></TableCell>
              </TableRow>
            ))}
          </Table>

          <NodeCount>SHOWING {filteredNodes.length} of 142 NODES</NodeCount>
          <LoadMoreButton>LOAD MORE</LoadMoreButton>
        </ListPane>

        {selectedNode && (
          <DetailPanel>
            <DetailHeader>
              <DetailTitle>NODE: {selectedNode.id}</DetailTitle>
              <DetailMeta>
                <MetaRow>
                  <MetaLabel>Type</MetaLabel>
                  <TypeBadge $type={selectedNode.type}>{selectedNode.type}</TypeBadge>
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Trust Tier</MetaLabel>
                  <TrustBadge tier={selectedNode.trust_tier} size="sm" />
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Status</MetaLabel>
                  <StatusIndicator status={selectedNode.status} showLabel />
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Uptime (30d)</MetaLabel>
                  <MetaValue>{selectedNode.uptime_percent}%</MetaValue>
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Joined</MetaLabel>
                  <MetaValue>{selectedNode.joined_at}</MetaValue>
                </MetaRow>
                <MetaRow>
                  <MetaLabel>Runs Completed</MetaLabel>
                  <MetaValue>{selectedNode.runs_completed.toLocaleString()}</MetaValue>
                </MetaRow>
              </DetailMeta>
            </DetailHeader>

            <SectionTitle>Capabilities</SectionTitle>
            <CapabilityList>
              {selectedNode.capabilities.map((cap, i) => (
                <CapabilityItem key={i}>{cap}</CapabilityItem>
              ))}
            </CapabilityList>

            <SectionTitle>Accepted Policies (stub)</SectionTitle>
            <PolicyList>
              {selectedNode.policies.map((policy, i) => (
                <PolicyItem key={i}>{policy}</PolicyItem>
              ))}
            </PolicyList>

            {selectedNode.offers.length > 0 && (
              <>
                <SectionTitle>Offers</SectionTitle>
                {selectedNode.offers.map((offer) => (
                  <OfferCard key={offer.id}>
                    <OfferTitle>{offer.resource_type}</OfferTitle>
                    <OfferMeta>
                      RATE: {offer.rate} {offer.rate_unit} · MIN: {offer.min_term} · MAX: {offer.max_term}
                    </OfferMeta>
                    <OfferButton>VIEW IN EXCHANGE</OfferButton>
                  </OfferCard>
                ))}
              </>
            )}

            <BackButton onClick={() => setSelectedNode(null)}>BACK TO LIST</BackButton>
          </DetailPanel>
        )}
      </ContentArea>

      <Footer>
        <FooterItem>⬢ NODES v0.1.0</FooterItem>
        <FooterItem>MESH HEALTH: {meshHealthPercent}%</FooterItem>
        <FooterItem>INSTANCE: NOD-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}

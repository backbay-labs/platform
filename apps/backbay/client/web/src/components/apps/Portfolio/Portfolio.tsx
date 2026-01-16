'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { TrustBadge } from '@/components/shared/TrustBadge';
import { ProgressBlocks } from '@/components/shared/ProgressBlocks';
import {
  stubPositions,
  stubExposureByTheme,
  stubExposureByTier,
  stubExposureByBadge,
  stubPortfolioSummary,
  stubPnLHistory,
} from './stubData';
import type { Position, PositionAssetType } from '@/types/entities';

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

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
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

const SummaryRow = styled.div`
  display: flex;
  align-items: center;
  gap: 24px;
`;

const SummaryItem = styled.div`
  display: flex;
  flex-direction: column;
`;

const SummaryLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const SummaryValue = styled.span<{ $positive?: boolean; $negative?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme, $positive, $negative }) =>
    $positive ? '#2ecc71' : $negative ? '#e74c3c' : theme.colors.gold};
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
  overflow-y: auto;
  padding: 20px;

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

// Table
const Table = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  overflow: hidden;
`;

const TableHeader = styled.div`
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr 1fr 80px;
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

const TableRow = styled.div`
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr 1fr 80px;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  transition: background 0.15s ease;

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

const PnLCell = styled(TableCell)<{ $positive?: boolean }>`
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#e74c3c')};
`;

const TypeBadge = styled.span<{ $type: PositionAssetType }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.05em;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'asset':
        return `background: ${theme.colors.goldGlow}; color: ${theme.colors.gold};`;
      case 'lease':
        return `background: ${theme.colors.steelGlow}; color: ${theme.colors.steelBright};`;
      case 'index':
        return `background: rgba(139, 105, 20, 0.2); color: #b8860b;`;
      case 'node':
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
      default:
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
    }
  }}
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
  text-transform: uppercase;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Exposure Section
const ExposureGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 20px;
  margin-top: 24px;
`;

const ExposureCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const ExposureTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
`;

const ExposureRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const ExposureLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  min-width: 100px;
`;

const ExposurePercent = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  min-width: 36px;
  text-align: right;
`;

// Performance Section
const PerformanceCard = styled.div`
  margin-top: 24px;
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const ChartArea = styled.div`
  height: 120px;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 16px 0;
`;

const ChartBar = styled.div<{ $height: number }>`
  flex: 1;
  height: ${({ $height }) => $height}%;
  background: ${({ theme }) => theme.colors.gold};
  border-radius: 2px 2px 0 0;
  transition: height 0.3s ease;
`;

const ChartLabels = styled.div`
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ChartLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const StatsRow = styled.div`
  display: flex;
  gap: 24px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const StatItem = styled.div`
  display: flex;
  flex-direction: column;
`;

const StatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const StatValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.steelBright};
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

type TabId = 'positions' | 'exposure' | 'performance';

interface PortfolioProps {
  id: string;
}

export function Portfolio({ id }: PortfolioProps) {
  const [activeTab, setActiveTab] = useState<TabId>('positions');

  const summary = stubPortfolioSummary;
  const maxPnL = Math.max(...stubPnLHistory.map((d) => d.value));

  const renderContent = () => {
    switch (activeTab) {
      case 'positions':
        return (
          <>
            <Table>
              <TableHeader>
                <TableHeaderCell>Asset</TableHeaderCell>
                <TableHeaderCell>Type</TableHeaderCell>
                <TableHeaderCell>Qty</TableHeaderCell>
                <TableHeaderCell>Value</TableHeaderCell>
                <TableHeaderCell>PnL</TableHeaderCell>
                <TableHeaderCell>Action</TableHeaderCell>
              </TableHeader>
              {stubPositions.map((pos: Position) => (
                <TableRow key={pos.id}>
                  <TableCell>{pos.asset_name}</TableCell>
                  <TableCell>
                    <TypeBadge $type={pos.asset_type}>
                      {pos.asset_type}
                    </TypeBadge>
                  </TableCell>
                  <TableCell>{pos.quantity}</TableCell>
                  <TableCell>
                    {pos.value > 0 ? `${pos.value.toLocaleString()} ◈` : '—'}
                  </TableCell>
                  <PnLCell $positive={pos.pnl_percent >= 0}>
                    {pos.pnl_percent >= 0 ? '+' : ''}{pos.pnl_percent}%
                  </PnLCell>
                  <TableCell>
                    <ActionButton>OPEN</ActionButton>
                  </TableCell>
                </TableRow>
              ))}
            </Table>
          </>
        );

      case 'exposure':
        return (
          <ExposureGrid>
            <ExposureCard>
              <ExposureTitle>Exposure by Theme</ExposureTitle>
              {stubExposureByTheme.map((item) => (
                <ExposureRow key={item.label}>
                  <ProgressBlocks value={item.percent} segments={10} />
                  <ExposureLabel>{item.label}</ExposureLabel>
                  <ExposurePercent>{item.percent}%</ExposurePercent>
                </ExposureRow>
              ))}
            </ExposureCard>

            <ExposureCard>
              <ExposureTitle>Exposure by Trust Tier</ExposureTitle>
              {stubExposureByTier.map((item) => (
                <ExposureRow key={item.label}>
                  <ProgressBlocks value={item.percent} segments={10} />
                  <ExposureLabel>
                    <TrustBadge tier={item.label.toLowerCase() as 'gold' | 'silver' | 'bronze'} size="sm" />
                  </ExposureLabel>
                  <ExposurePercent>{item.percent}%</ExposurePercent>
                </ExposureRow>
              ))}
            </ExposureCard>

            <ExposureCard style={{ gridColumn: 'span 2' }}>
              <ExposureTitle>Exposure by Engine Badge</ExposureTitle>
              {stubExposureByBadge.map((item) => (
                <ExposureRow key={item.label}>
                  <ProgressBlocks value={item.percent} segments={10} />
                  <ExposureLabel>{item.label}</ExposureLabel>
                  <ExposurePercent>{item.percent}%</ExposurePercent>
                </ExposureRow>
              ))}
            </ExposureCard>
          </ExposureGrid>
        );

      case 'performance':
        return (
          <PerformanceCard>
            <ExposureTitle>Portfolio Performance</ExposureTitle>
            <ChartArea>
              {stubPnLHistory.map((point) => (
                <ChartBar
                  key={point.week}
                  $height={maxPnL > 0 ? (point.value / maxPnL) * 100 : 0}
                />
              ))}
            </ChartArea>
            <ChartLabels>
              {stubPnLHistory.map((point) => (
                <ChartLabel key={point.week}>{point.week}</ChartLabel>
              ))}
            </ChartLabels>
            <StatsRow>
              <StatItem>
                <StatLabel>Alpha</StatLabel>
                <StatValue>+{summary.alpha}%</StatValue>
              </StatItem>
              <StatItem>
                <StatLabel>Efficiency</StatLabel>
                <StatValue>{summary.efficiency} ◈/compute</StatValue>
              </StatItem>
            </StatsRow>
          </PerformanceCard>
        );

      default:
        return null;
    }
  };

  return (
    <Container>
      <Header>
        <HeaderTop>
          <TitleRow>
            <Icon>◈</Icon>
            <Title>Portfolio</Title>
          </TitleRow>
        </HeaderTop>
        <SummaryRow>
          <SummaryItem>
            <SummaryLabel>Total Value</SummaryLabel>
            <SummaryValue>{summary.total_value.toLocaleString()} ◈</SummaryValue>
          </SummaryItem>
          <SummaryItem>
            <SummaryLabel>Net PnL</SummaryLabel>
            <SummaryValue $positive={summary.net_pnl_absolute >= 0}>
              {summary.net_pnl_absolute >= 0 ? '+' : ''}
              {summary.net_pnl_absolute.toLocaleString()} ◈ ({summary.net_pnl_percent}%)
            </SummaryValue>
          </SummaryItem>
        </SummaryRow>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'positions'} onClick={() => setActiveTab('positions')}>
          ◈ Positions
        </Tab>
        <Tab $active={activeTab === 'exposure'} onClick={() => setActiveTab('exposure')}>
          Exposure
        </Tab>
        <Tab $active={activeTab === 'performance'} onClick={() => setActiveTab('performance')}>
          Performance
        </Tab>
      </TabBar>

      <ContentArea>{renderContent()}</ContentArea>

      <Footer>
        <FooterItem>◈ PORTFOLIO v0.1.0</FooterItem>
        <FooterItem>LAST SYNC: 00:42:17</FooterItem>
        <FooterItem>INSTANCE: PRT-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}

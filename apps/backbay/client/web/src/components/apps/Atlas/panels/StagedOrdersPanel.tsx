'use client';

/**
 * Staged Orders Panel
 *
 * Composite positions spanning both economies (market positions + compute operations).
 * Supports paper trading and live deployment.
 *
 * Wired to atlasStore for persistence.
 */

import { useCallback, useMemo, useEffect } from 'react';
import styled from 'styled-components';
import { useFieldEmitters } from '@/providers/FieldBusProvider';
import {
  useActiveStrategy,
  useStrategies,
  useAtlasActions,
  useStrategyPnL,
  type StagedStrategy,
} from '@/state/atlasStore';

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex-shrink: 0;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const Controls = styled.div`
  display: flex;
  gap: 6px;
`;

const SmallButton = styled.button<{ $active?: boolean }>`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  background: ${({ $active }) => ($active ? 'rgba(255, 215, 0, 0.1)' : 'transparent')};
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.borderMid};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  border-radius: 3px;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const ScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 8px 12px;
`;

const Section = styled.div`
  margin-bottom: 16px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const SectionTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const SectionSubtotal = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
`;

const PositionRow = styled.div<{ $side?: string }>`
  display: grid;
  grid-template-columns: auto 1fr auto auto auto;
  gap: 8px;
  align-items: center;
  padding: 6px 8px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-left: 3px solid ${({ $side }) =>
    $side === 'long' || $side === 'publish' ? '#2ecc71' : '#ff6b6b'};
  border-radius: 4px;
  margin-bottom: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
`;

const SideIndicator = styled.span<{ $side: string }>`
  font-weight: 700;
  color: ${({ $side }) =>
    $side === 'long' || $side === 'publish' || $side === 'lease'
      ? '#2ecc71'
      : '#ff6b6b'};
  text-transform: uppercase;
  font-size: 9px;
  width: 50px;
`;

const Instrument = styled.span`
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

const Quantity = styled.span`
  color: ${({ theme }) => theme.colors.textBase};
  text-align: right;
`;

const Price = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  font-weight: 600;
  text-align: right;
  min-width: 70px;
`;

const OrderType = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 9px;
  text-align: right;
`;

const RemoveButton = styled.button`
  padding: 2px 6px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;
  cursor: pointer;

  &:hover {
    border-color: #ff6b6b;
    color: #ff6b6b;
  }
`;

const EmptyState = styled.div`
  padding: 16px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-style: italic;
`;

const Footer = styled.div`
  padding: 10px 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex-shrink: 0;
`;

const SummaryRow = styled.div`
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
`;

const SummaryLabel = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
`;

const SummaryValue = styled.span<{ $highlight?: boolean; $pnl?: number }>`
  font-weight: 600;
  color: ${({ $highlight, $pnl, theme }) => {
    if ($pnl !== undefined) {
      return $pnl >= 0 ? '#2ecc71' : '#ff6b6b';
    }
    return $highlight ? theme.colors.gold : theme.colors.textBase;
  }};
`;

const PnLSection = styled.div`
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 4px;
  margin-bottom: 8px;
`;

const PnLHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
`;

const PnLTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PnLValue = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  font-weight: 700;
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
`;

const PnLGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
`;

const PnLItem = styled.div`
  display: flex;
  justify-content: space-between;
`;

const PnLLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PnLItemValue = styled.span<{ $color?: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  color: ${({ $color, theme }) => $color || theme.colors.textBase};
`;

const DrawdownBar = styled.div`
  margin-top: 6px;
  height: 3px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 1.5px;
  overflow: hidden;
`;

const DrawdownFill = styled.div<{ $percent: number }>`
  height: 100%;
  width: ${({ $percent }) => Math.min($percent, 100)}%;
  background: ${({ $percent }) => ($percent > 10 ? '#ff6b6b' : '#f1c40f')};
  transition: width 0.3s ease;
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 12px;
`;

const ActionButton = styled.button<{ $variant: 'primary' | 'secondary' | 'danger' }>`
  flex: 1;
  padding: 8px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.1s ease;

  background: ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return theme.colors.gold;
      case 'danger':
        return '#ff6b6b';
      default:
        return 'transparent';
    }
  }};
  color: ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return '#000';
      case 'danger':
        return '#fff';
      default:
        return theme.colors.textBase;
    }
  }};
  border: 1px solid ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return theme.colors.gold;
      case 'danger':
        return '#ff6b6b';
      default:
        return theme.colors.borderMid;
    }
  }};

  &:hover:not(:disabled) {
    opacity: 0.9;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

// =============================================================================
// Demo Data (used to seed initial state)
// =============================================================================

const DEMO_STRATEGY_SEED: Omit<StagedStrategy, "id" | "createdAt"> = {
  name: 'ETH Sentiment Arb v2',
  marketPositions: [
    {
      id: 'mp-1',
      side: 'long',
      instrument: 'ETHUSDT',
      quantity: 0.5,
      price: 3200,
      orderType: 'market',
      status: 'staged',
    },
    {
      id: 'mp-2',
      side: 'short',
      instrument: 'BTCUSDT',
      quantity: 0.02,
      price: 41800,
      orderType: 'limit',
      status: 'staged',
    },
  ],
  computeOperations: [
    {
      id: 'co-1',
      type: 'lease',
      agent: 'AGT-SENT',
      duration: 4,
      durationUnit: 'hr',
      cost: 48,
      provider: 'FAB-042',
      status: 'staged',
    },
    {
      id: 'co-2',
      type: 'lease',
      agent: 'AGT-VALID',
      duration: 4,
      durationUnit: 'hr',
      cost: 32,
      provider: 'VER-007',
      status: 'staged',
    },
  ],
  signalFlows: [
    {
      id: 'sf-1',
      direction: 'publish',
      signal: 'SIG-ETH-SENT',
      rate: 0.5,
      rateUnit: '/sig',
      status: 'staged',
    },
    {
      id: 'sf-2',
      direction: 'subscribe',
      signal: 'SIG-MACRO-VOL',
      rate: 2,
      rateUnit: '/hr',
      provider: 'NODE-019',
      status: 'staged',
    },
  ],
  mode: 'paper',
  status: 'draft',
};

// =============================================================================
// Component
// =============================================================================

export function StagedOrdersPanel() {
  const strategy = useActiveStrategy();
  const strategies = useStrategies();
  const {
    addStrategy,
    updateStrategy,
    removePositionItem,
    computeStrategyPnL,
  } = useAtlasActions();
  const pnl = useStrategyPnL(strategy?.id || '');

  const { emitBurst } = useFieldEmitters();

  // Compute P&L periodically when strategy is deployed
  useEffect(() => {
    if (!strategy || strategy.status !== 'deployed') return;

    // Initial computation
    computeStrategyPnL(strategy.id);

    // Recompute every 10 seconds
    const interval = setInterval(() => {
      computeStrategyPnL(strategy.id);
    }, 10000);

    return () => clearInterval(interval);
  }, [strategy?.id, strategy?.status, computeStrategyPnL]);

  // Seed demo strategy if no strategies exist
  useEffect(() => {
    if (strategies.length === 0) {
      addStrategy(DEMO_STRATEGY_SEED);
    }
  }, [strategies.length, addStrategy]);

  // Calculate totals (with null safety)
  const marketSubtotal = useMemo(() => {
    if (!strategy) return 0;
    return strategy.marketPositions.reduce((sum, pos) => {
      const value = pos.quantity * (pos.price || 0);
      return sum + value;
    }, 0);
  }, [strategy]);

  const computeSubtotal = useMemo(() => {
    if (!strategy) return 0;
    return strategy.computeOperations.reduce((sum, op) => sum + op.cost, 0);
  }, [strategy]);

  const signalNetFlow = useMemo(() => {
    if (!strategy) return 0;
    return strategy.signalFlows.reduce((sum, flow) => {
      const rate = flow.direction === 'publish' ? flow.rate : -flow.rate;
      return sum + rate;
    }, 0);
  }, [strategy]);

  // Current mode from strategy
  const mode = strategy?.mode || 'paper';

  // Mode toggle
  const handleModeChange = useCallback((newMode: 'paper' | 'live') => {
    if (strategy) {
      updateStrategy(strategy.id, { mode: newMode });
    }
  }, [strategy, updateStrategy]);

  // Remove handlers
  const removeMarketPosition = useCallback((id: string) => {
    if (strategy) {
      removePositionItem(strategy.id, 'market', id);
    }
  }, [strategy, removePositionItem]);

  const removeComputeOperation = useCallback((id: string) => {
    if (strategy) {
      removePositionItem(strategy.id, 'compute', id);
    }
  }, [strategy, removePositionItem]);

  const removeSignalFlow = useCallback((id: string) => {
    if (strategy) {
      removePositionItem(strategy.id, 'signal', id);
    }
  }, [strategy, removePositionItem]);

  // Deploy handlers
  const handleSimulate = useCallback(() => {
    if (strategy) {
      console.log('[StagedOrders] Simulating strategy:', strategy);
      emitBurst(window.innerWidth / 2, window.innerHeight / 2, 0.4);
    }
  }, [strategy, emitBurst]);

  const handleDeploy = useCallback(() => {
    if (strategy) {
      console.log(`[StagedOrders] Deploying ${mode}:`, strategy);
      emitBurst(window.innerWidth / 2, window.innerHeight / 2, 0.8);
      updateStrategy(strategy.id, { status: 'deployed' });
    }
  }, [strategy, mode, emitBurst, updateStrategy]);

  // If no strategy yet, show loading state
  if (!strategy) {
    return (
      <Container>
        <Header>
          <Title>Staged Orders</Title>
        </Header>
        <EmptyState>Loading...</EmptyState>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <Title>Staged Orders</Title>
        <Controls>
          <SmallButton $active={mode === 'paper'} onClick={() => handleModeChange('paper')}>
            Paper
          </SmallButton>
          <SmallButton $active={mode === 'live'} onClick={() => handleModeChange('live')}>
            Live
          </SmallButton>
        </Controls>
      </Header>

      <ScrollArea>
        {/* Market Positions */}
        <Section>
          <SectionHeader>
            <SectionTitle>Market Positions</SectionTitle>
            <SectionSubtotal>◈ {marketSubtotal.toLocaleString()}</SectionSubtotal>
          </SectionHeader>
          {strategy.marketPositions.length > 0 ? (
            strategy.marketPositions.map((pos) => (
              <PositionRow key={pos.id} $side={pos.side}>
                <SideIndicator $side={pos.side}>
                  {pos.side === 'long' ? '+' : '-'} {pos.side}
                </SideIndicator>
                <Instrument>{pos.instrument}</Instrument>
                <Quantity>×{pos.quantity}</Quantity>
                <Price>◈ {((pos.price || 0) * pos.quantity).toLocaleString()}</Price>
                <OrderType>
                  @ {pos.orderType}
                  {pos.orderType === 'limit' && pos.price && ` ${pos.price.toLocaleString()}`}
                </OrderType>
                <RemoveButton onClick={() => removeMarketPosition(pos.id)}>×</RemoveButton>
              </PositionRow>
            ))
          ) : (
            <EmptyState>No market positions staged</EmptyState>
          )}
        </Section>

        {/* Compute Operations */}
        <Section>
          <SectionHeader>
            <SectionTitle>Compute Operations</SectionTitle>
            <SectionSubtotal>◈ {computeSubtotal}/4hr</SectionSubtotal>
          </SectionHeader>
          {strategy.computeOperations.length > 0 ? (
            strategy.computeOperations.map((op) => (
              <PositionRow key={op.id} $side="lease">
                <SideIndicator $side="lease">⚙ {op.type}</SideIndicator>
                <Instrument>{op.agent}</Instrument>
                <Quantity>
                  ×{op.duration}{op.durationUnit}
                </Quantity>
                <Price>◈ {op.cost}</Price>
                <OrderType>{op.provider && `via ${op.provider}`}</OrderType>
                <RemoveButton onClick={() => removeComputeOperation(op.id)}>×</RemoveButton>
              </PositionRow>
            ))
          ) : (
            <EmptyState>No compute operations staged</EmptyState>
          )}
        </Section>

        {/* Signal Flow */}
        <Section>
          <SectionHeader>
            <SectionTitle>Signal Flow</SectionTitle>
            <SectionSubtotal style={{ color: signalNetFlow >= 0 ? '#2ecc71' : '#ff6b6b' }}>
              {signalNetFlow >= 0 ? '+' : ''}◈ {signalNetFlow.toFixed(1)}/hr
            </SectionSubtotal>
          </SectionHeader>
          {strategy.signalFlows.length > 0 ? (
            strategy.signalFlows.map((flow) => (
              <PositionRow key={flow.id} $side={flow.direction}>
                <SideIndicator $side={flow.direction}>
                  {flow.direction === 'publish' ? '→' : '←'} {flow.direction}
                </SideIndicator>
                <Instrument>{flow.signal}</Instrument>
                <Quantity></Quantity>
                <Price>
                  ◈ {flow.direction === 'publish' ? '~' : ''}{flow.rate}{flow.rateUnit}
                </Price>
                <OrderType>{flow.provider && `from ${flow.provider}`}</OrderType>
                <RemoveButton onClick={() => removeSignalFlow(flow.id)}>×</RemoveButton>
              </PositionRow>
            ))
          ) : (
            <EmptyState>No signal flows staged</EmptyState>
          )}
        </Section>
      </ScrollArea>

      <Footer>
        {/* P&L Display (when deployed) */}
        {strategy.status === 'deployed' && pnl && (
          <PnLSection>
            <PnLHeader>
              <PnLTitle>Performance</PnLTitle>
              <PnLValue $positive={pnl.current.totalPnL >= 0}>
                {pnl.current.totalPnL >= 0 ? '+' : ''}◈ {pnl.current.totalPnL.toFixed(2)}
              </PnLValue>
            </PnLHeader>
            <PnLGrid>
              <PnLItem>
                <PnLLabel>Unrealized</PnLLabel>
                <PnLItemValue $color={pnl.current.unrealizedPnL >= 0 ? '#2ecc71' : '#ff6b6b'}>
                  {pnl.current.unrealizedPnL >= 0 ? '+' : ''}◈ {pnl.current.unrealizedPnL.toFixed(2)}
                </PnLItemValue>
              </PnLItem>
              <PnLItem>
                <PnLLabel>Mkt Value</PnLLabel>
                <PnLItemValue>◈ {pnl.current.marketValue.toLocaleString()}</PnLItemValue>
              </PnLItem>
              <PnLItem>
                <PnLLabel>Compute Cost</PnLLabel>
                <PnLItemValue $color="#ff6b6b">-◈ {pnl.current.computeCost.toFixed(2)}</PnLItemValue>
              </PnLItem>
              <PnLItem>
                <PnLLabel>Signal Rev</PnLLabel>
                <PnLItemValue $color={pnl.current.signalRevenue >= 0 ? '#2ecc71' : '#ff6b6b'}>
                  {pnl.current.signalRevenue >= 0 ? '+' : ''}◈ {pnl.current.signalRevenue.toFixed(2)}
                </PnLItemValue>
              </PnLItem>
            </PnLGrid>
            <DrawdownBar>
              <DrawdownFill $percent={pnl.drawdownPercent} />
            </DrawdownBar>
            <PnLItem style={{ marginTop: 4 }}>
              <PnLLabel>Drawdown</PnLLabel>
              <PnLItemValue $color={pnl.drawdownPercent > 10 ? '#ff6b6b' : '#f1c40f'}>
                {pnl.drawdownPercent.toFixed(1)}%
              </PnLItemValue>
            </PnLItem>
          </PnLSection>
        )}

        <SummaryRow>
          <SummaryLabel>Capital:</SummaryLabel>
          <SummaryValue $highlight>◈ {marketSubtotal.toLocaleString()}</SummaryValue>
        </SummaryRow>
        <SummaryRow>
          <SummaryLabel>Compute:</SummaryLabel>
          <SummaryValue>◈ {computeSubtotal}/4hr</SummaryValue>
        </SummaryRow>
        <SummaryRow>
          <SummaryLabel>Net Signal Flow:</SummaryLabel>
          <SummaryValue $pnl={signalNetFlow}>
            {signalNetFlow >= 0 ? '+' : ''}◈ {signalNetFlow.toFixed(1)}/hr
          </SummaryValue>
        </SummaryRow>

        <ButtonRow>
          <ActionButton $variant="secondary" onClick={handleSimulate}>
            Simulate
          </ActionButton>
          <ActionButton
            $variant="primary"
            onClick={handleDeploy}
            disabled={
              strategy.marketPositions.length === 0 &&
              strategy.computeOperations.length === 0
            }
          >
            Deploy {mode === 'paper' ? 'Paper' : 'Live'}
          </ActionButton>
        </ButtonRow>
      </Footer>
    </Container>
  );
}

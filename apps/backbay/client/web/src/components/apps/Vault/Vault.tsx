'use client';

import { useState, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import { TrustBadge } from '@/components/shared/TrustBadge';
import { ProgressBlocks } from '@/components/shared/ProgressBlocks';
import { stubVaultState, stubTierUpgradeRequirements } from './stubData';

// ============================================================================
// Animations
// ============================================================================

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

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

// Cards Grid
const CardsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  margin-bottom: 24px;
`;

const Card = styled.div`
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const CardTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 16px 0;
`;

const CardValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes['2xl']};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};
`;

const CardUnit = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textDim};
  margin-left: 4px;
`;

const CardSubtext = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 8px;
`;

const ButtonsRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 16px;
`;

const PrimaryButton = styled.button`
  flex: 1;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.bgVoid};
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    filter: brightness(1.15);
  }
`;

const SecondaryButton = styled.button`
  flex: 1;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Cooldown Section
const CooldownSection = styled.div`
  margin-bottom: 24px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
`;

const CooldownCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const CooldownInfo = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const CooldownLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const CooldownTime = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.steelBright};
`;

const ProgressBarContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const ProgressPercent = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  min-width: 64px;
`;

// Limits Section
const LimitsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
`;

const LimitCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const LimitHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const LimitLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LimitValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

// Slashing Section
const SlashingCard = styled(Card)`
  grid-column: span 2;
  border-color: ${({ theme }) => theme.colors.borderMid};
`;

const SlashingRow = styled.div`
  display: flex;
  align-items: center;
  gap: 24px;
`;

const SlashingItem = styled.div`
  display: flex;
  flex-direction: column;
`;

const SlashingLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const SlashingValue = styled.span<{ $warning?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme, $warning }) =>
    $warning ? '#c9a227' : theme.colors.textBase};
`;

// Upgrade Section
const UpgradeCard = styled.div`
  margin-top: 24px;
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.goldDim};
  border-radius: 2px;
`;

const UpgradeHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const UpgradeTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const TierRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
`;

const RequirementsList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const RequirementItem = styled.li<{ $met: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const RequirementCheck = styled.span<{ $met: boolean }>`
  font-size: 14px;
  color: ${({ $met, theme }) =>
    $met ? '#2ecc71' : theme.colors.textMuted};
`;

const RequirementLabel = styled.span`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const RequirementProgress = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const UpgradeButton = styled.button`
  width: 100%;
  padding: 12px;
  margin-top: 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  cursor: not-allowed;
  opacity: 0.6;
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

type TabId = 'collateral' | 'staking' | 'limits';

interface VaultProps {
  id: string;
}

export function Vault({ id }: VaultProps) {
  const [activeTab, setActiveTab] = useState<TabId>('collateral');
  const vault = stubVaultState;

  const cooldownProgress = useMemo(() => {
    if (vault.pending_withdrawals.length === 0) return 0;
    const withdrawal = vault.pending_withdrawals[0];
    const start = new Date(withdrawal.requested_at).getTime();
    const end = new Date(withdrawal.available_at).getTime();
    const now = Date.now();
    return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  }, [vault.pending_withdrawals]);

  const cooldownRemaining = useMemo(() => {
    if (vault.pending_withdrawals.length === 0) return null;
    const withdrawal = vault.pending_withdrawals[0];
    const remaining = new Date(withdrawal.available_at).getTime() - Date.now();
    if (remaining <= 0) return 'Available now';
    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((remaining % (1000 * 60)) / 1000);
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, [vault.pending_withdrawals]);

  const runway = Math.round(vault.credits_balance / vault.burn_rate);

  const renderContent = () => {
    switch (activeTab) {
      case 'collateral':
        return (
          <>
            <CardsGrid>
              <Card>
                <CardTitle>Collateral Deposited</CardTitle>
                <CardValue>
                  ◈ {vault.collateral_deposited.toLocaleString()}
                </CardValue>
                <CardSubtext>
                  LOCKED: ◈ {vault.collateral_locked.toLocaleString()} ·
                  AVAILABLE: ◈ {vault.collateral_available.toLocaleString()}
                </CardSubtext>
                <ButtonsRow>
                  <PrimaryButton>DEPOSIT</PrimaryButton>
                  <SecondaryButton>WITHDRAW</SecondaryButton>
                </ButtonsRow>
              </Card>

              <Card>
                <CardTitle>Credits Balance</CardTitle>
                <CardValue>
                  ⬡ {vault.credits_balance.toLocaleString()}
                </CardValue>
                <CardSubtext>
                  BURN RATE: {vault.burn_rate}/day · RUNWAY: ~{runway} days
                </CardSubtext>
                <ButtonsRow>
                  <PrimaryButton>PURCHASE CREDITS</PrimaryButton>
                </ButtonsRow>
              </Card>
            </CardsGrid>

            {vault.pending_withdrawals.length > 0 && (
              <CooldownSection>
                <SectionTitle>Cooldown Status</SectionTitle>
                <CooldownCard>
                  <CooldownInfo>
                    <CooldownLabel>
                      WITHDRAW REQUEST: ◈ {vault.pending_withdrawals[0].amount}
                    </CooldownLabel>
                    <CooldownTime>Available in {cooldownRemaining}</CooldownTime>
                  </CooldownInfo>
                  <ProgressBarContainer>
                    <ProgressBlocks value={cooldownProgress} segments={30} />
                    <ProgressPercent>{Math.round(cooldownProgress)}% complete</ProgressPercent>
                  </ProgressBarContainer>
                </CooldownCard>
              </CooldownSection>
            )}
          </>
        );

      case 'staking':
        return (
          <UpgradeCard>
            <UpgradeHeader>
              <UpgradeTitle>Upgrade Trust Tier</UpgradeTitle>
              <TierRow>
                Current: <TrustBadge tier={vault.trust_tier} size="sm" />
                → Next: <TrustBadge tier="gold" size="sm" />
              </TierRow>
            </UpgradeHeader>

            <RequirementsList>
              {stubTierUpgradeRequirements.map((req, i) => (
                <RequirementItem key={i} $met={req.met}>
                  <RequirementCheck $met={req.met}>
                    {req.met ? '✓' : '○'}
                  </RequirementCheck>
                  <RequirementLabel>{req.label}</RequirementLabel>
                  <RequirementProgress>
                    {req.current}/{req.required}
                  </RequirementProgress>
                </RequirementItem>
              ))}
            </RequirementsList>

            <UpgradeButton disabled>UPGRADE TIER (stub)</UpgradeButton>
          </UpgradeCard>
        );

      case 'limits':
        return (
          <>
            <LimitsGrid>
              <LimitCard>
                <LimitHeader>
                  <LimitLabel>Risk Budget</LimitLabel>
                  <LimitValue>
                    ◈ {vault.current_exposure.toLocaleString()} / {vault.max_exposure.toLocaleString()}
                  </LimitValue>
                </LimitHeader>
                <ProgressBlocks
                  value={(vault.current_exposure / vault.max_exposure) * 100}
                  segments={10}
                />
              </LimitCard>

              <LimitCard>
                <LimitHeader>
                  <LimitLabel>Concurrency Caps</LimitLabel>
                  <LimitValue>
                    {vault.active_jobs} / {vault.max_parallel_jobs} slots
                  </LimitValue>
                </LimitHeader>
                <ProgressBlocks
                  value={(vault.active_jobs / vault.max_parallel_jobs) * 100}
                  segments={vault.max_parallel_jobs}
                />
              </LimitCard>

              <SlashingCard>
                <CardTitle>Slashing Exposure (read-only)</CardTitle>
                <SlashingRow>
                  <SlashingItem>
                    <SlashingLabel>At Risk</SlashingLabel>
                    <SlashingValue>
                      ◈ {vault.slashing_at_risk} ({((vault.slashing_at_risk / vault.collateral_deposited) * 100).toFixed(1)}% of collateral)
                    </SlashingValue>
                  </SlashingItem>
                  <SlashingItem>
                    <SlashingLabel>Policy Violations</SlashingLabel>
                    <SlashingValue>{vault.policy_violations}</SlashingValue>
                  </SlashingItem>
                  <SlashingItem>
                    <SlashingLabel>Disputes Pending</SlashingLabel>
                    <SlashingValue $warning={vault.disputes_pending > 0}>
                      {vault.disputes_pending}
                    </SlashingValue>
                  </SlashingItem>
                </SlashingRow>
              </SlashingCard>
            </LimitsGrid>
          </>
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
            <Icon>⬡</Icon>
            <Title>Vault</Title>
          </TitleRow>
          <TrustBadge tier={vault.trust_tier} />
        </HeaderTop>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'collateral'} onClick={() => setActiveTab('collateral')}>
          ⬡ Collateral
        </Tab>
        <Tab $active={activeTab === 'staking'} onClick={() => setActiveTab('staking')}>
          Staking
        </Tab>
        <Tab $active={activeTab === 'limits'} onClick={() => setActiveTab('limits')}>
          Limits
        </Tab>
      </TabBar>

      <ContentArea>{renderContent()}</ContentArea>

      <Footer>
        <FooterItem>⬡ VAULT v0.1.0</FooterItem>
        <FooterItem>TRUST TIER: {vault.trust_tier.toUpperCase()}</FooterItem>
        <FooterItem>INSTANCE: VLT-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}

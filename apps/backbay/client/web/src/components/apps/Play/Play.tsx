'use client';

import { useState, useMemo } from 'react';
import styled from 'styled-components';
import { StatusIndicator } from '@/components/shared/StatusIndicator';
import { navigateToDeepLink, deepLinks } from '@/lib/deepLink';
import type { Realm, Contract, ContractStatus, RealmStatus } from '@/types/entities';
import { stubRealms, stubContracts } from './stubData';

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
  overflow-y: auto;
  padding: 16px 20px;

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

// Realm Cards
const RealmGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const RealmCard = styled.div<{ $selected?: boolean }>`
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme, $selected }) =>
    $selected ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const RealmHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const RealmName = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const StatusBadge = styled.span<{ $status: RealmStatus }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 4px 8px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.05em;

  ${({ $status, theme }) => {
    switch ($status) {
      case 'active':
        return `
          background: rgba(46, 204, 113, 0.15);
          color: #2ecc71;
        `;
      case 'building':
        return `
          background: ${theme.colors.goldGlow};
          color: ${theme.colors.gold};
        `;
      case 'archived':
        return `
          background: rgba(136, 136, 136, 0.15);
          color: #888;
        `;
      default:
        return '';
    }
  }}
`;

const RealmStats = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 16px;
`;

const StatItem = styled.div`
  text-align: center;
`;

const StatLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 4px;
`;

const StatValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
`;

const RealmActions = styled.div`
  display: flex;
  gap: 8px;
`;

const ActionButton = styled.button`
  flex: 1;
  padding: 10px 16px;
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

const CreateRealmButton = styled.button`
  width: 100%;
  padding: 16px;
  margin-top: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    border-style: solid;
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Contracts Table
const SectionTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ContractsTable = styled.div`
  display: flex;
  flex-direction: column;
`;

const ContractRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 80px 100px 80px 60px 60px;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  align-items: center;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    margin: 0 -12px;
    padding-left: 12px;
    padding-right: 12px;
  }
`;

const ContractTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const ContractType = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;
  background: ${({ theme }) => theme.colors.goldGlow};
  color: ${({ theme }) => theme.colors.gold};
`;

const ContractReward = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBright};
`;

const ContractStatusBadge = styled.span<{ $status: ContractStatus }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;

  ${({ $status, theme }) => {
    switch ($status) {
      case 'open':
        return `
          background: rgba(46, 204, 113, 0.15);
          color: #2ecc71;
        `;
      case 'claimed':
        return `
          background: ${theme.colors.goldGlow};
          color: ${theme.colors.gold};
        `;
      case 'active':
        return `
          background: ${theme.colors.steelGlow};
          color: ${theme.colors.steelBright};
        `;
      case 'completed':
        return `
          background: rgba(136, 136, 136, 0.15);
          color: #888;
        `;
      default:
        return '';
    }
  }}
`;

const ContractDue = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ClaimButton = styled.button`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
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

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

// Mission Form
const MissionForm = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const FormLabel = styled.label`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const FormSelect = styled.select`
  padding: 10px 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const FormTextarea = styled.textarea`
  padding: 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBase};
  resize: vertical;
  min-height: 80px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const FormInput = styled.input`
  padding: 10px 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBase};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const FormRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 12px;
`;

const SubmitButton = styled.button`
  padding: 14px 24px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: ${({ theme }) => theme.colors.goldGlow};
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
  transition: all 0.15s ease;
  align-self: flex-start;

  &:hover {
    background: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.bgVoid};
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

type TabId = 'realms' | 'contracts' | 'missions';

interface PlayProps {
  id: string;
}

export function Play({ id }: PlayProps) {
  const [activeTab, setActiveTab] = useState<TabId>('realms');
  const [selectedRealm, setSelectedRealm] = useState<Realm | null>(null);

  const realmContracts = useMemo(() => {
    if (!selectedRealm) return stubContracts;
    return stubContracts.filter((c) => c.realm_id === selectedRealm.id);
  }, [selectedRealm]);

  const handleViewContracts = (realm: Realm) => {
    setSelectedRealm(realm);
    setActiveTab('contracts');
  };

  const handleLaunchMission = (realm: Realm) => {
    setSelectedRealm(realm);
    setActiveTab('missions');
  };

  const handleCreateWorkOrder = () => {
    // Would navigate to OPS
    navigateToDeepLink(deepLinks.ops.createJob());
  };

  return (
    <Container>
      <Header>
        <TitleRow>
          <Icon>▣</Icon>
          <Title>Play</Title>
        </TitleRow>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'realms'} onClick={() => setActiveTab('realms')}>
          ▣ Realms
        </Tab>
        <Tab $active={activeTab === 'contracts'} onClick={() => setActiveTab('contracts')}>
          Contracts
        </Tab>
        <Tab $active={activeTab === 'missions'} onClick={() => setActiveTab('missions')}>
          Missions
        </Tab>
      </TabBar>

      <ContentArea>
        {activeTab === 'realms' && (
          <>
            <SectionTitle>Your Realms</SectionTitle>
            <RealmGrid>
              {stubRealms.map((realm) => (
                <RealmCard
                  key={realm.id}
                  $selected={selectedRealm?.id === realm.id}
                  onClick={() => setSelectedRealm(realm)}
                >
                  <RealmHeader>
                    <RealmName>{realm.name}</RealmName>
                    <StatusBadge $status={realm.status}>
                      {realm.status}
                    </StatusBadge>
                  </RealmHeader>

                  <RealmStats>
                    <StatItem>
                      <StatLabel>Population</StatLabel>
                      <StatValue>{realm.population.toLocaleString()}</StatValue>
                    </StatItem>
                    <StatItem>
                      <StatLabel>Treasury</StatLabel>
                      <StatValue>◈ {realm.treasury.toLocaleString()}</StatValue>
                    </StatItem>
                    <StatItem>
                      <StatLabel>Contracts</StatLabel>
                      <StatValue>{realm.active_contracts}</StatValue>
                    </StatItem>
                  </RealmStats>

                  <RealmActions>
                    <ActionButton>Enter HQ</ActionButton>
                    <ActionButton onClick={(e) => { e.stopPropagation(); handleViewContracts(realm); }}>
                      View Contracts
                    </ActionButton>
                    <ActionButton onClick={(e) => { e.stopPropagation(); handleLaunchMission(realm); }}>
                      Launch Mission
                    </ActionButton>
                  </RealmActions>
                </RealmCard>
              ))}
            </RealmGrid>
            <CreateRealmButton>+ Create New Realm (stub)</CreateRealmButton>
          </>
        )}

        {activeTab === 'contracts' && (
          <>
            <SectionTitle>
              Contracts{selectedRealm ? `: ${selectedRealm.name}` : ''}
            </SectionTitle>
            <ContractsTable>
              {realmContracts.map((contract) => (
                <ContractRow key={contract.id}>
                  <ContractTitle>{contract.title}</ContractTitle>
                  <ContractType>{contract.type}</ContractType>
                  <ContractReward>
                    {contract.reward} {contract.reward_unit}
                  </ContractReward>
                  <ContractStatusBadge $status={contract.status}>
                    {contract.status}
                  </ContractStatusBadge>
                  <ContractDue>{contract.due_date || '—'}</ContractDue>
                  <ClaimButton disabled={contract.status !== 'open'}>
                    {contract.status === 'open' ? 'Claim' : '—'}
                  </ClaimButton>
                </ContractRow>
              ))}
            </ContractsTable>
          </>
        )}

        {activeTab === 'missions' && (
          <>
            <SectionTitle>Launch Mission</SectionTitle>
            <MissionForm>
              <FormGroup>
                <FormLabel>Mission Type</FormLabel>
                <FormSelect defaultValue="asset">
                  <option value="asset">Asset Production</option>
                  <option value="compute">Compute Task</option>
                  <option value="service">Service Contract</option>
                </FormSelect>
              </FormGroup>

              <FormGroup>
                <FormLabel>Description</FormLabel>
                <FormTextarea
                  placeholder="Generate 12 citadel wall segments with gate variants."
                />
              </FormGroup>

              <FormRow>
                <FormGroup>
                  <FormLabel>Budget</FormLabel>
                  <FormInput type="number" defaultValue={600} />
                </FormGroup>
                <FormGroup>
                  <FormLabel>Deadline (days)</FormLabel>
                  <FormInput type="number" defaultValue={7} />
                </FormGroup>
                <FormGroup>
                  <FormLabel>Quality Tier</FormLabel>
                  <FormSelect defaultValue="gold">
                    <option value="bronze">Bronze</option>
                    <option value="silver">Silver</option>
                    <option value="gold">Gold</option>
                  </FormSelect>
                </FormGroup>
              </FormRow>

              <SubmitButton onClick={handleCreateWorkOrder}>
                Create Work Order → Opens OPS
              </SubmitButton>
            </MissionForm>
          </>
        )}
      </ContentArea>

      <Footer>
        <FooterItem>▣ PLAY v0.1.0</FooterItem>
        <FooterItem>REALMS: {stubRealms.length}</FooterItem>
        <FooterItem>INSTANCE: PLY-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}

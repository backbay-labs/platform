'use client';

import { useState, useCallback } from 'react';
import styled from 'styled-components';
import type { CreatorSplit } from './types';
import { PLATFORM_BPS } from './types';

interface RoyaltySplitEditorProps {
  creatorSplits: CreatorSplit[];
  agentProviderBps: number;
  resaleRoyaltyBps: number;
  onCreatorSplitsChange: (splits: CreatorSplit[]) => void;
  onAgentProviderBpsChange: (bps: number) => void;
  onResaleRoyaltyBpsChange: (bps: number) => void;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Section = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  padding: 16px;
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 12px;
`;

const SectionDescription = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 12px;
`;

const SplitsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
`;

const SplitRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const SplitName = styled.div`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const SplitInput = styled.input`
  width: 60px;
  padding: 4px 8px;
  text-align: right;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const SplitPercent = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  width: 20px;
`;

const RemoveButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 12px;

  &:hover {
    color: ${({ theme }) => theme.colors.crimson};
  }
`;

const AddButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  padding: 8px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const SliderRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const SliderLabel = styled.div`
  width: 140px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const Slider = styled.input`
  flex: 1;
  height: 4px;
  appearance: none;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 2px;
  cursor: pointer;

  &::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    cursor: pointer;
    transition: transform 0.15s ease;
  }

  &::-webkit-slider-thumb:hover {
    transform: scale(1.1);
  }
`;

const SliderValue = styled.div`
  width: 50px;
  text-align: right;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.gold};
`;

const TotalRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  margin-top: 12px;
`;

const TotalLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const TotalValue = styled.div<{ $error?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme, $error }) => ($error ? theme.colors.crimson : theme.colors.gold)};
`;

const BreakdownRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

const BreakdownLabel = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
`;

const BreakdownValue = styled.span`
  color: ${({ theme }) => theme.colors.textDim};
`;

function bpsToPercent(bps: number): number {
  return bps / 100;
}

function percentToBps(percent: number): number {
  return Math.round(percent * 100);
}

export function RoyaltySplitEditor({
  creatorSplits,
  agentProviderBps,
  resaleRoyaltyBps,
  onCreatorSplitsChange,
  onAgentProviderBpsChange,
  onResaleRoyaltyBpsChange,
}: RoyaltySplitEditorProps) {
  const [newCollaboratorName, setNewCollaboratorName] = useState('');

  const creatorTotalBps = creatorSplits.reduce((sum, s) => sum + s.bps, 0);
  const platformBps = PLATFORM_BPS;
  const primarySaleTotalBps = creatorTotalBps + agentProviderBps + platformBps;
  const isValidPrimarySale = primarySaleTotalBps === 10000;

  const handleSplitChange = useCallback((index: number, newBps: number) => {
    const updated = [...creatorSplits];
    updated[index] = { ...updated[index], bps: Math.max(0, Math.min(10000, newBps)) };
    onCreatorSplitsChange(updated);
  }, [creatorSplits, onCreatorSplitsChange]);

  const handleRemoveSplit = useCallback((index: number) => {
    const updated = creatorSplits.filter((_, i) => i !== index);
    onCreatorSplitsChange(updated);
  }, [creatorSplits, onCreatorSplitsChange]);

  const handleAddCollaborator = useCallback(() => {
    const name = newCollaboratorName.trim() || 'Collaborator';
    const remaining = 10000 - primarySaleTotalBps;
    const newSplit: CreatorSplit = {
      user_id: `user-${Date.now()}`,
      name,
      bps: Math.max(0, remaining),
    };
    onCreatorSplitsChange([...creatorSplits, newSplit]);
    setNewCollaboratorName('');
  }, [newCollaboratorName, creatorSplits, primarySaleTotalBps, onCreatorSplitsChange]);

  return (
    <Container>
      <Section>
        <SectionTitle>Primary Sale Split</SectionTitle>
        <SectionDescription>
          Configure how revenue from the initial sale is distributed. Must total 100%.
        </SectionDescription>

        <SplitsList>
          {creatorSplits.map((split, index) => (
            <SplitRow key={split.user_id}>
              <SplitName>{split.name}</SplitName>
              <SplitInput
                type="number"
                min={0}
                max={10000}
                value={bpsToPercent(split.bps)}
                onChange={(e) => handleSplitChange(index, percentToBps(parseFloat(e.target.value) || 0))}
              />
              <SplitPercent>%</SplitPercent>
              {creatorSplits.length > 1 && (
                <RemoveButton onClick={() => handleRemoveSplit(index)}>✕</RemoveButton>
              )}
            </SplitRow>
          ))}
        </SplitsList>

        <AddButton onClick={handleAddCollaborator}>
          + Add Collaborator
        </AddButton>

        <div style={{ marginTop: '16px' }}>
          <SliderRow>
            <SliderLabel>Agent Provider</SliderLabel>
            <Slider
              type="range"
              min={0}
              max={2000}
              step={50}
              value={agentProviderBps}
              onChange={(e) => onAgentProviderBpsChange(parseInt(e.target.value, 10))}
            />
            <SliderValue>{bpsToPercent(agentProviderBps)}%</SliderValue>
          </SliderRow>
        </div>

        <TotalRow>
          <div>
            <TotalLabel>Total Split</TotalLabel>
            <div style={{ marginTop: '8px' }}>
              <BreakdownRow>
                <BreakdownLabel>Creators</BreakdownLabel>
                <BreakdownValue>{bpsToPercent(creatorTotalBps)}%</BreakdownValue>
              </BreakdownRow>
              <BreakdownRow>
                <BreakdownLabel>Agent Provider</BreakdownLabel>
                <BreakdownValue>{bpsToPercent(agentProviderBps)}%</BreakdownValue>
              </BreakdownRow>
              <BreakdownRow>
                <BreakdownLabel>Platform Fee</BreakdownLabel>
                <BreakdownValue>{bpsToPercent(platformBps)}%</BreakdownValue>
              </BreakdownRow>
            </div>
          </div>
          <TotalValue $error={!isValidPrimarySale}>
            {bpsToPercent(primarySaleTotalBps)}%
          </TotalValue>
        </TotalRow>
      </Section>

      <Section>
        <SectionTitle>Resale Royalty</SectionTitle>
        <SectionDescription>
          Percentage you receive when the asset is resold in secondary markets.
        </SectionDescription>

        <SliderRow>
          <SliderLabel>Resale Royalty</SliderLabel>
          <Slider
            type="range"
            min={0}
            max={2500}
            step={50}
            value={resaleRoyaltyBps}
            onChange={(e) => onResaleRoyaltyBpsChange(parseInt(e.target.value, 10))}
          />
          <SliderValue>{bpsToPercent(resaleRoyaltyBps)}%</SliderValue>
        </SliderRow>
      </Section>
    </Container>
  );
}

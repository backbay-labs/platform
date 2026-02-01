'use client';

import { useEffect, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { useMint } from './useMint';
import { VerificationBadge } from './VerificationBadge';
import { ProvenanceCard } from './ProvenanceCard';
import { RoyaltySplitEditor } from './RoyaltySplitEditor';
import { SafetyChecks } from './SafetyChecks';
import type { MintableArtifact, MintStep, ListingType, LicenseType, VerificationTier } from './types';
import {
  LISTING_TYPE_CONFIG,
  LICENSE_TYPE_CONFIG,
  VERIFICATION_TIER_CONFIG,
  DEFAULT_MINT_FORM,
} from './types';

interface MintModalProps {
  isOpen: boolean;
  onClose: () => void;
  artifacts: MintableArtifact[];
  onMintComplete?: (listingId: string) => void;
}

const Overlay = styled.div<{ $isOpen: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  opacity: ${({ $isOpen }) => ($isOpen ? 1 : 0)};
  pointer-events: ${({ $isOpen }) => ($isOpen ? 'auto' : 'none')};
  transition: opacity 0.2s ease;
`;

const Modal = styled.div`
  width: 90%;
  max-width: 800px;
  max-height: 90vh;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const CloseButton = styled.button`
  padding: 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 18px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const StepsBar = styled.div`
  display: flex;
  padding: 12px 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  gap: 4px;
`;

const StepIndicator = styled.div<{ $active: boolean; $completed: boolean }>`
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: ${({ theme, $active, $completed }) =>
    $completed ? theme.colors.gold : $active ? theme.colors.gold + '66' : theme.colors.bgVoid};
  transition: background 0.2s ease;
`;

const Content = styled.div`
  flex: 1;
  padding: 20px;
  overflow-y: auto;
`;

const StepTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 8px;
`;

const StepDescription = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 20px;
`;

const ArtifactsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
`;

const ArtifactItem = styled.div`
  display: flex;
  align-items: center;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const ArtifactIcon = styled.div`
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 8px;
  margin-right: 12px;
  font-size: 18px;
`;

const ArtifactInfo = styled.div`
  flex: 1;
`;

const ArtifactName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const ArtifactMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const FormGroup = styled.div`
  margin-bottom: 16px;
`;

const Label = styled.label`
  display: block;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 6px;
`;

const Input = styled.input`
  width: 100%;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 100px;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  resize: vertical;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const OptionsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
`;

const OptionCard = styled.button<{ $selected: boolean }>`
  padding: 12px;
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.gold + '15' : theme.colors.bgSurface};
  border: 2px solid ${({ theme, $selected }) =>
    $selected ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold}88;
  }
`;

const OptionIcon = styled.span`
  font-size: 20px;
  margin-bottom: 8px;
  display: block;
`;

const OptionLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 4px;
`;

const OptionDescription = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PriceRow = styled.div`
  display: flex;
  gap: 12px;
`;

const PriceInput = styled(Input)`
  flex: 1;
`;

const CurrencySelect = styled.select`
  width: 100px;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const TierGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
`;

const TierCard = styled.button<{ $selected: boolean; $color: string }>`
  padding: 16px 12px;
  background: ${({ $selected, $color }) =>
    $selected ? $color + '22' : 'transparent'};
  border: 2px solid ${({ $selected, $color, theme }) =>
    $selected ? $color : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  text-align: center;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ $color }) => $color}88;
  }
`;

const TierLabel = styled.div<{ $color: string }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ $color }) => $color};
  margin-top: 8px;
`;

const ConfirmSection = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  padding: 16px;
  margin-bottom: 16px;
`;

const ConfirmRow = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const ConfirmLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ConfirmValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const MintingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px;
  text-align: center;
`;

const Spinner = styled.div`
  width: 48px;
  height: 48px;
  border: 4px solid ${({ theme }) => theme.colors.borderSubtle};
  border-top-color: ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
  margin-bottom: 24px;
`;

const MintingText = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 8px;
`;

const MintingSubtext = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const SuccessContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px;
  text-align: center;
`;

const SuccessIcon = styled.div`
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.gold}22;
  border: 3px solid ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  font-size: 32px;
  margin-bottom: 24px;
`;

const SuccessTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};
  margin-bottom: 8px;
`;

const SuccessText = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 24px;
`;

const ListingId = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Button = styled.button<{ $variant?: 'primary' | 'secondary' }>`
  padding: 10px 20px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ theme, $variant }) =>
    $variant === 'primary'
      ? `
    background: ${theme.colors.gold};
    color: ${theme.colors.bgVoid};
    border: none;

    &:hover {
      box-shadow: ${theme.shadows.goldGlow};
    }

    &:disabled {
      background: ${theme.colors.bgRaised};
      color: ${theme.colors.textMuted};
      cursor: not-allowed;
      box-shadow: none;
    }
  `
      : `
    background: transparent;
    color: ${theme.colors.textDim};
    border: 1px solid ${theme.colors.borderSubtle};

    &:hover {
      border-color: ${theme.colors.borderMid};
      color: ${theme.colors.textBase};
    }
  `}
`;

const ErrorMessage = styled.div`
  padding: 12px;
  background: ${({ theme }) => theme.colors.crimson}22;
  border: 1px solid ${({ theme }) => theme.colors.crimson};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  color: ${({ theme }) => theme.colors.crimson};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  margin-bottom: 16px;
`;

const STEP_TITLES: Record<MintStep, string> = {
  select: 'Select Artifacts',
  configure: 'Configure Listing',
  royalties: 'Set Royalties',
  provenance: 'Review Provenance',
  safety: 'Safety Checks',
  confirm: 'Confirm & Mint',
  minting: 'Minting...',
  complete: 'Complete',
};

const STEP_DESCRIPTIONS: Record<MintStep, string> = {
  select: 'Choose the artifacts you want to mint and sell.',
  configure: 'Set up your listing details, type, and pricing.',
  royalties: 'Configure how revenue is split between creators.',
  provenance: 'Review the creation history and AI provenance.',
  safety: 'Running security scans on your artifacts.',
  confirm: 'Review everything before minting.',
  minting: 'Creating your listing and attestation...',
  complete: 'Your listing is now live!',
};

const VISIBLE_STEPS: MintStep[] = ['select', 'configure', 'royalties', 'provenance', 'safety', 'confirm'];

function getArtifactIcon(type: string): string {
  if (type.includes('image') || type.includes('png') || type.includes('jpg')) return '🖼️';
  if (type.includes('audio') || type.includes('mp3') || type.includes('wav')) return '🎵';
  if (type.includes('document') || type.includes('md') || type.includes('txt')) return '📄';
  if (type.includes('code') || type.includes('tsx') || type.includes('ts')) return '💻';
  return '📦';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MintModal({
  isOpen,
  onClose,
  artifacts,
  onMintComplete,
}: MintModalProps) {
  const [state, actions] = useMint();

  // Initialize with artifacts when modal opens
  useEffect(() => {
    if (isOpen && artifacts.length > 0) {
      actions.setArtifacts(artifacts);
      // Set default creator split for current user
      if (state.formData.creator_splits.length === 0) {
        actions.setCreatorSplits([{ user_id: 'current-user', name: 'You', bps: 9250 }]); // 92.5%
      }
    }
  }, [isOpen, artifacts]);

  // Load provenance when reaching that step
  useEffect(() => {
    if (state.step === 'provenance' && !state.provenance) {
      actions.loadProvenance();
    }
  }, [state.step, state.provenance]);

  // Run safety checks when reaching that step
  useEffect(() => {
    if (state.step === 'safety' && state.safetyChecks.length === 0) {
      actions.runSafetyChecks();
    }
  }, [state.step, state.safetyChecks.length]);

  const handleClose = useCallback(() => {
    actions.reset();
    onClose();
  }, [actions, onClose]);

  const handleComplete = useCallback(() => {
    if (state.listing && onMintComplete) {
      onMintComplete(state.listing.id);
    }
    handleClose();
  }, [state.listing, onMintComplete, handleClose]);

  const canProceed = (): boolean => {
    switch (state.step) {
      case 'select':
        return state.artifacts.length > 0;
      case 'configure':
        return (
          state.formData.title.trim() !== '' &&
          state.formData.description.trim() !== '' &&
          state.formData.price_amount > 0
        );
      case 'royalties':
        const total = state.formData.creator_splits.reduce((sum, s) => sum + s.bps, 0) +
          state.formData.agent_provider_bps + 250; // platform fee
        return total === 10000;
      case 'provenance':
        return !state.isLoading;
      case 'safety':
        return !state.isLoading && !state.safetyChecks.some(c => c.status === 'failed');
      case 'confirm':
        return true;
      default:
        return false;
    }
  };

  const currentStepIndex = VISIBLE_STEPS.indexOf(state.step);

  const renderStepContent = () => {
    switch (state.step) {
      case 'select':
        return (
          <>
            <ArtifactsList>
              {state.artifacts.map((artifact) => (
                <ArtifactItem key={artifact.id}>
                  <ArtifactIcon>{getArtifactIcon(artifact.type)}</ArtifactIcon>
                  <ArtifactInfo>
                    <ArtifactName>{artifact.name}</ArtifactName>
                    <ArtifactMeta>
                      {artifact.type} • {formatBytes(artifact.size_bytes)} • {artifact.creator_type === 'agent' ? `by ${artifact.creator_name}` : 'Manual'}
                    </ArtifactMeta>
                  </ArtifactInfo>
                </ArtifactItem>
              ))}
            </ArtifactsList>
          </>
        );

      case 'configure':
        return (
          <>
            <FormGroup>
              <Label>Title</Label>
              <Input
                value={state.formData.title}
                onChange={(e) => actions.updateFormData({ title: e.target.value })}
                placeholder="Give your listing a title..."
              />
            </FormGroup>

            <FormGroup>
              <Label>Description</Label>
              <TextArea
                value={state.formData.description}
                onChange={(e) => actions.updateFormData({ description: e.target.value })}
                placeholder="Describe what buyers will get..."
              />
            </FormGroup>

            <FormGroup>
              <Label>Listing Type</Label>
              <OptionsGrid>
                {(Object.entries(LISTING_TYPE_CONFIG) as [ListingType, typeof LISTING_TYPE_CONFIG[ListingType]][]).map(([type, config]) => (
                  <OptionCard
                    key={type}
                    $selected={state.formData.listing_type === type}
                    onClick={() => actions.updateFormData({ listing_type: type })}
                  >
                    <OptionIcon>{config.icon}</OptionIcon>
                    <OptionLabel>{config.label}</OptionLabel>
                    <OptionDescription>{config.description}</OptionDescription>
                  </OptionCard>
                ))}
              </OptionsGrid>
            </FormGroup>

            <FormGroup>
              <Label>License Type</Label>
              <OptionsGrid>
                {(Object.entries(LICENSE_TYPE_CONFIG) as [LicenseType, typeof LICENSE_TYPE_CONFIG[LicenseType]][]).slice(0, 4).map(([type, config]) => (
                  <OptionCard
                    key={type}
                    $selected={state.formData.license_type === type}
                    onClick={() => actions.updateFormData({ license_type: type })}
                  >
                    <OptionLabel>{config.label}</OptionLabel>
                    <OptionDescription>{config.description}</OptionDescription>
                  </OptionCard>
                ))}
              </OptionsGrid>
            </FormGroup>

            <FormGroup>
              <Label>Price</Label>
              <PriceRow>
                <PriceInput
                  type="number"
                  min={0}
                  step={0.01}
                  value={state.formData.price_amount / 100}
                  onChange={(e) => actions.updateFormData({ price_amount: Math.round(parseFloat(e.target.value || '0') * 100) })}
                  placeholder="0.00"
                />
                <CurrencySelect
                  value={state.formData.price_currency}
                  onChange={(e) => actions.updateFormData({ price_currency: e.target.value })}
                >
                  <option value="USD">USD</option>
                  <option value="ETH">ETH</option>
                  <option value="SOL">SOL</option>
                </CurrencySelect>
              </PriceRow>
            </FormGroup>
          </>
        );

      case 'royalties':
        return (
          <RoyaltySplitEditor
            creatorSplits={state.formData.creator_splits}
            agentProviderBps={state.formData.agent_provider_bps}
            resaleRoyaltyBps={state.formData.resale_royalty_bps}
            onCreatorSplitsChange={actions.setCreatorSplits}
            onAgentProviderBpsChange={actions.setAgentProviderBps}
            onResaleRoyaltyBpsChange={actions.setResaleRoyaltyBps}
          />
        );

      case 'provenance':
        return (
          <>
            {state.provenance && (
              <ProvenanceCard provenance={state.provenance} expanded />
            )}

            <FormGroup style={{ marginTop: '16px' }}>
              <Label>Provenance Summary (shown to buyers)</Label>
              <TextArea
                value={state.formData.provenance_summary}
                onChange={(e) => actions.updateFormData({ provenance_summary: e.target.value })}
                placeholder="Describe how this was created..."
              />
            </FormGroup>

            <FormGroup>
              <Label>Verification Tier</Label>
              <TierGrid>
                {(Object.entries(VERIFICATION_TIER_CONFIG) as [VerificationTier, typeof VERIFICATION_TIER_CONFIG[VerificationTier]][]).map(([tier, config]) => (
                  <TierCard
                    key={tier}
                    $selected={state.formData.verification_tier === tier}
                    $color={config.color}
                    onClick={() => actions.updateFormData({ verification_tier: tier })}
                  >
                    <VerificationBadge tier={tier} size="md" />
                    <TierLabel $color={config.color}>{config.label}</TierLabel>
                  </TierCard>
                ))}
              </TierGrid>
            </FormGroup>
          </>
        );

      case 'safety':
        return (
          <SafetyChecks checks={state.safetyChecks} isScanning={state.isLoading} />
        );

      case 'confirm':
        return (
          <>
            <ConfirmSection>
              <ConfirmRow>
                <ConfirmLabel>Title</ConfirmLabel>
                <ConfirmValue>{state.formData.title}</ConfirmValue>
              </ConfirmRow>
              <ConfirmRow>
                <ConfirmLabel>Type</ConfirmLabel>
                <ConfirmValue>{LISTING_TYPE_CONFIG[state.formData.listing_type].label}</ConfirmValue>
              </ConfirmRow>
              <ConfirmRow>
                <ConfirmLabel>License</ConfirmLabel>
                <ConfirmValue>{LICENSE_TYPE_CONFIG[state.formData.license_type].label}</ConfirmValue>
              </ConfirmRow>
              <ConfirmRow>
                <ConfirmLabel>Price</ConfirmLabel>
                <ConfirmValue>
                  {(state.formData.price_amount / 100).toFixed(2)} {state.formData.price_currency}
                </ConfirmValue>
              </ConfirmRow>
              <ConfirmRow>
                <ConfirmLabel>Artifacts</ConfirmLabel>
                <ConfirmValue>{state.artifacts.length} item(s)</ConfirmValue>
              </ConfirmRow>
              <ConfirmRow>
                <ConfirmLabel>Verification</ConfirmLabel>
                <ConfirmValue>
                  <VerificationBadge tier={state.formData.verification_tier} size="sm" showLabel />
                </ConfirmValue>
              </ConfirmRow>
            </ConfirmSection>

            {state.provenance && (
              <ProvenanceCard provenance={state.provenance} />
            )}
          </>
        );

      case 'minting':
        return (
          <MintingContainer>
            <Spinner />
            <MintingText>Creating Your Listing</MintingText>
            <MintingSubtext>
              Uploading artifacts and minting attestation...
            </MintingSubtext>
          </MintingContainer>
        );

      case 'complete':
        return (
          <SuccessContainer>
            <SuccessIcon>✓</SuccessIcon>
            <SuccessTitle>Listing Created!</SuccessTitle>
            <SuccessText>
              Your listing is now live on the marketplace.
            </SuccessText>
            {state.listing && (
              <ListingId>ID: {state.listing.id}</ListingId>
            )}
          </SuccessContainer>
        );
    }
  };

  return (
    <Overlay $isOpen={isOpen} onClick={handleClose}>
      <Modal onClick={(e) => e.stopPropagation()}>
        <Header>
          <Title>Mint & List</Title>
          <CloseButton onClick={handleClose}>✕</CloseButton>
        </Header>

        {state.step !== 'minting' && state.step !== 'complete' && (
          <StepsBar>
            {VISIBLE_STEPS.map((step, index) => (
              <StepIndicator
                key={step}
                $active={index === currentStepIndex}
                $completed={index < currentStepIndex}
              />
            ))}
          </StepsBar>
        )}

        <Content>
          {state.step !== 'minting' && state.step !== 'complete' && (
            <>
              <StepTitle>{STEP_TITLES[state.step]}</StepTitle>
              <StepDescription>{STEP_DESCRIPTIONS[state.step]}</StepDescription>
            </>
          )}

          {state.error && <ErrorMessage>{state.error}</ErrorMessage>}

          {renderStepContent()}
        </Content>

        {state.step !== 'minting' && (
          <Footer>
            {state.step === 'complete' ? (
              <>
                <div />
                <Button $variant="primary" onClick={handleComplete}>
                  Done
                </Button>
              </>
            ) : (
              <>
                <Button
                  $variant="secondary"
                  onClick={currentStepIndex > 0 ? actions.prevStep : handleClose}
                >
                  {currentStepIndex > 0 ? 'Back' : 'Cancel'}
                </Button>
                {state.step === 'confirm' ? (
                  <Button $variant="primary" onClick={actions.submitMint}>
                    Mint & List
                  </Button>
                ) : (
                  <Button
                    $variant="primary"
                    disabled={!canProceed()}
                    onClick={actions.nextStep}
                  >
                    Continue
                  </Button>
                )}
              </>
            )}
          </Footer>
        )}
      </Modal>
    </Overlay>
  );
}

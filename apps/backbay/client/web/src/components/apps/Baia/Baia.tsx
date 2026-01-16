'use client';

import { useState, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { SigilCanvas } from './SigilCanvas';
import { BurnAnimation } from './BurnAnimation';
import { useSigilGenerator } from './useSigilGenerator';
import { useGrimoire } from './useGrimoire';
import { RARITY_CONFIG, PALETTE_COLORS } from '@/lib/sigil/types';
import type { SigilStyle, SigilPalette, Sigil } from '@/lib/sigil/types';

interface BaiaProps {
  id: string;
}

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const Container = styled.div`
  display: flex;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
`;

const CanvasArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  position: relative;
  overflow: hidden;
`;

const IntentionBar = styled.div`
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgBase};
`;

const IntentionInput = styled.input`
  width: 100%;
  padding: 10px 14px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBase};
  transition: border-color 0.2s ease;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
    font-style: italic;
  }

  &:focus {
    border-color: ${({ theme }) => theme.colors.gold};
    outline: none;
    box-shadow: 0 0 0 1px ${({ theme }) => theme.colors.gold}33;
  }
`;

const CanvasWrapper = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const SigilInfo = styled.div`
  padding: 12px 16px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgBase};
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const SeedDisplay = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const RarityBadge = styled.span<{ $color: string }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.12em;
  color: ${props => props.$color};
  text-shadow: 0 0 8px ${props => props.$color}66;
`;

const Sidebar = styled.div`
  width: 200px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
`;

const Section = styled.div``;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
`;

const RadioGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const RadioLabel = styled.label<{ $isActive?: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme, $isActive }) => $isActive ? theme.colors.textBase : theme.colors.textDim};
  cursor: pointer;
  transition: color 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }

  input {
    accent-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Slider = styled.input`
  width: 100%;
  accent-color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
`;

const SliderValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-left: 8px;
`;

const TraitsSection = styled.div`
  margin-top: auto;
  padding-top: 16px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const TraitsList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

const TraitTag = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
`;

const Button = styled.button<{ $primary?: boolean; $disabled?: boolean }>`
  flex: 1;
  padding: 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  border: 1px solid
    ${({ theme, $primary }) =>
      $primary ? theme.colors.gold : theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: ${({ $disabled }) => $disabled ? 'not-allowed' : 'pointer'};
  opacity: ${({ $disabled }) => $disabled ? 0.5 : 1};
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    ${({ $primary, theme }) =>
      $primary
        ? `box-shadow: ${theme.shadows.goldGlow};`
        : `
      border-color: ${theme.colors.textDim};
      color: ${theme.colors.textBase};
    `}
  }
`;

const GeneratingOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgVoid}ee;
  z-index: 10;
`;

const GeneratingText = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.gold}44,
    ${({ theme }) => theme.colors.gold},
    ${({ theme }) => theme.colors.gold}44
  );
  background-size: 200% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: ${shimmer} 2s linear infinite;
`;

const activateGlow = keyframes`
  0%, 100% {
    box-shadow: 0 0 10px #e85d04, 0 0 20px #e85d04, 0 0 30px #dc2f02;
  }
  50% {
    box-shadow: 0 0 20px #e85d04, 0 0 40px #e85d04, 0 0 60px #dc2f02;
  }
`;

const ActivateButton = styled.button<{ $ready: boolean }>`
  width: 100%;
  padding: 12px;
  margin-top: 8px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  background: linear-gradient(135deg, #dc2f02 0%, #e85d04 50%, #f48c06 100%);
  color: white;
  border: none;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: ${({ $ready }) => $ready ? 'pointer' : 'not-allowed'};
  opacity: ${({ $ready }) => $ready ? 1 : 0.4};
  transition: all 0.2s ease;

  ${({ $ready }) => $ready && css`
    animation: ${activateGlow} 2s ease-in-out infinite;

    &:hover {
      transform: scale(1.02);
    }

    &:active {
      transform: scale(0.98);
    }
  `}
`;

const ActivatedMessage = styled.div`
  text-align: center;
  padding: 12px;
  margin-top: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  border: 1px dashed ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};

  span {
    display: block;
    margin-top: 4px;
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const STYLES: { value: SigilStyle; label: string }[] = [
  { value: 'gothic', label: 'Gothic' },
  { value: 'circuit', label: 'Circuit' },
  { value: 'runic', label: 'Runic' },
  { value: 'organic', label: 'Organic' },
];

const PALETTES: { value: SigilPalette; label: string }[] = [
  { value: 'gold', label: 'Gold' },
  { value: 'steel', label: 'Steel' },
  { value: 'mono', label: 'Mono' },
  { value: 'ember', label: 'Ember' },
  { value: 'void', label: 'Void' },
];

export function Baia({ id }: BaiaProps) {
  const [state, actions] = useSigilGenerator();
  const { addSigil, getActivatedSigils } = useGrimoire();
  const [isBurning, setIsBurning] = useState(false);
  const [isActivated, setIsActivated] = useState(false);
  const [spawnedCubeId, setSpawnedCubeId] = useState<string | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && state.intention.trim()) {
      actions.generate();
    }
  };

  const handleActivate = useCallback(() => {
    if (!state.sigil || isBurning || isActivated) return;
    setIsBurning(true);
  }, [state.sigil, isBurning, isActivated]);

  const handleOrbExit = useCallback((position: { x: number; y: number }) => {
    if (!state.sigil) return;

    // Save to grimoire
    addSigil(state.sigil);

    // Spawn cube on desktop (dispatch event for desktop to handle)
    const cubeId = `cube-${state.sigil.id}`;
    setSpawnedCubeId(cubeId);

    // Dispatch custom event for desktop integration with exit position
    window.dispatchEvent(new CustomEvent('sigil-activated', {
      detail: {
        sigil: state.sigil,
        cubeId,
        exitPosition: position,
      },
    }));

    setIsBurning(false);
    setIsActivated(true);
  }, [state.sigil, addSigil]);

  const handleBurnComplete = useCallback(() => {
    // Animation complete - cube spawn is handled by onOrbExit
  }, []);

  const handleNewSigil = useCallback(() => {
    setIsActivated(false);
    setSpawnedCubeId(null);
    actions.clear();
  }, [actions]);

  const rarityConfig = state.sigil ? RARITY_CONFIG[state.sigil.rarity] : null;
  const canActivate = state.sigil && !isBurning && !isActivated && !state.showAnimation;

  return (
    <Container>
      <CanvasArea>
        <IntentionBar>
          <IntentionInput
            type="text"
            placeholder="Enter your intention... (e.g., 'I am abundant and successful')"
            value={state.intention}
            onChange={(e) => actions.setIntention(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </IntentionBar>

        <CanvasWrapper>
          {!isBurning && (
            <SigilCanvas
              geometry={state.sigil?.geometry ?? null}
              palette={state.palette}
              isGenerating={state.isGenerating}
              showAnimation={state.showAnimation}
              onAnimationComplete={actions.onAnimationComplete}
            />
          )}

          {isBurning && state.sigil && (
            <BurnAnimation
              geometry={state.sigil.geometry}
              palette={state.palette}
              onComplete={handleBurnComplete}
              onOrbExit={handleOrbExit}
            />
          )}

          {state.isGenerating && (
            <GeneratingOverlay>
              <GeneratingText>Manifesting...</GeneratingText>
            </GeneratingOverlay>
          )}
        </CanvasWrapper>

        {state.sigil && (
          <SigilInfo>
            <SeedDisplay>
              SEED: {state.sigil.seed.toUpperCase()}
            </SeedDisplay>
            {rarityConfig && (
              <RarityBadge $color={rarityConfig.color}>
                {rarityConfig.label}
              </RarityBadge>
            )}
          </SigilInfo>
        )}
      </CanvasArea>

      <Sidebar>
        <Section>
          <SectionTitle>Style</SectionTitle>
          <RadioGroup>
            {STYLES.map(({ value, label }) => (
              <RadioLabel key={value} $isActive={state.style === value}>
                <input
                  type="radio"
                  name="style"
                  checked={state.style === value}
                  onChange={() => actions.setStyle(value)}
                />
                {label}
              </RadioLabel>
            ))}
          </RadioGroup>
        </Section>

        <Section>
          <SectionTitle>
            Complexity
            <SliderValue>{state.complexity}</SliderValue>
          </SectionTitle>
          <Slider
            type="range"
            min="1"
            max="10"
            value={state.complexity}
            onChange={(e) => actions.setComplexity(Number(e.target.value))}
          />
        </Section>

        <Section>
          <SectionTitle>Palette</SectionTitle>
          <RadioGroup>
            {PALETTES.map(({ value, label }) => (
              <RadioLabel key={value} $isActive={state.palette === value}>
                <input
                  type="radio"
                  name="palette"
                  checked={state.palette === value}
                  onChange={() => actions.setPalette(value)}
                />
                <span
                  style={{
                    display: 'inline-block',
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: PALETTE_COLORS[value].primary,
                    boxShadow: `0 0 4px ${PALETTE_COLORS[value].glow}`,
                  }}
                />
                {label}
              </RadioLabel>
            ))}
          </RadioGroup>
        </Section>

        {state.sigil && (
          <TraitsSection>
            <SectionTitle>Traits</SectionTitle>
            <TraitsList>
              {state.sigil.traits.symmetry !== 'none' && (
                <TraitTag>{state.sigil.traits.symmetry}</TraitTag>
              )}
              {state.sigil.traits.hasInnerCircle && <TraitTag>inner</TraitTag>}
              {state.sigil.traits.hasOuterRing && <TraitTag>ring</TraitTag>}
              {state.sigil.traits.hasRunicMarks && <TraitTag>runic</TraitTag>}
              {state.sigil.traits.hasConcentric && <TraitTag>concentric</TraitTag>}
              {state.sigil.traits.specialElement && (
                <TraitTag style={{ color: PALETTE_COLORS[state.palette].primary }}>
                  {state.sigil.traits.specialElement}
                </TraitTag>
              )}
              <TraitTag>{state.sigil.traits.glyphCount} glyphs</TraitTag>
              <TraitTag>{state.sigil.traits.nodeCount} nodes</TraitTag>
            </TraitsList>
          </TraitsSection>
        )}

        <ButtonRow>
          <Button
            $primary
            $disabled={!state.intention.trim() || isBurning || isActivated}
            onClick={actions.generate}
            disabled={!state.intention.trim() || isBurning || isActivated}
          >
            Generate
          </Button>
          <Button onClick={handleNewSigil} disabled={isBurning}>
            {isActivated ? 'New' : 'Clear'}
          </Button>
        </ButtonRow>

        {state.sigil && !isActivated && (
          <ActivateButton
            $ready={canActivate ?? false}
            onClick={handleActivate}
            disabled={!canActivate}
          >
            {isBurning ? 'Activating...' : 'Activate Sigil'}
          </ActivateButton>
        )}

        {isActivated && (
          <ActivatedMessage>
            Sigil activated and released.
            <span>Check your desktop for the Sigil Cube.</span>
          </ActivatedMessage>
        )}
      </Sidebar>
    </Container>
  );
}

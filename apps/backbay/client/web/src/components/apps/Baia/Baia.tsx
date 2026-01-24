'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { SigilCanvas } from './SigilCanvas';
import { BurnAnimation } from './BurnAnimation';
import { useSigilGenerator } from './useSigilGenerator';
import type { BaiaMode } from './useSigilGenerator';
import { useGrimoire } from './useGrimoire';
import { DrawCanvas, DrawToolbar, useDrawingState } from './DrawCanvas';
import { IntentionSuggestions } from './IntentionSuggestions';
import { FileUpload, FilePreview, useFileProcessor } from './FileUpload';
import { RARITY_CONFIG, PALETTE_COLORS } from '@/lib/sigil/types';
import type { SigilStyle, SigilPalette, Sigil } from '@/lib/sigil/types';
import { strokesToUserSketchGeometry, analyzeSketch, normalizeStrokes } from '@/lib/sigil/drawing';
import type { IntentionSuggestion } from '@/lib/sigil/drawing/types';
import type { ProcessedFile } from '@/lib/sigil/upload/types';

// Epoch Engine integration
import { EpochThemeProvider } from '@/lib/epoch';
import { EpochIndicator } from './EpochIndicator';
import { AtmosphereControls } from './AtmosphereControls';
import { useSigilAudio } from './hooks/useSigilAudio';

// Atmosphere components (Phase A: Ambient Foundation)
import { EpochParticles } from './atmosphere';

interface BaiaProps {
  id: string;
}

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

/**
 * Container breathing animation - subtle scale pulse synced to epoch tempo
 * Uses CSS custom property --epoch-beat-duration for timing
 */
const breathe = keyframes`
  0%, 100% {
    transform: scale(0.998);
    box-shadow: inset 0 0 80px rgba(var(--epoch-primary-rgb, 123, 44, 191), 0.02);
  }
  50% {
    transform: scale(1.002);
    box-shadow: inset 0 0 120px rgba(var(--epoch-primary-rgb, 123, 44, 191), 0.04);
  }
`;

const Container = styled.div`
  display: flex;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  position: relative;
  overflow: hidden;
  animation: ${breathe} var(--epoch-beat-duration, 1000ms) ease-in-out infinite;
`;

const CanvasArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  position: relative;
  overflow: hidden;
  z-index: 1;
`;

const ModeBar = styled.div`
  display: flex;
  padding: 8px 16px;
  gap: 4px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgBase};
`;

const ModeButton = styled.button<{ $active?: boolean }>`
  flex: 1;
  padding: 8px 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold}88;
    color: ${({ theme }) => theme.colors.textBase};
  }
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

/**
 * Glass morphism sidebar with epoch-themed styling
 * - Frosted glass effect with backdrop-filter
 * - Semi-transparent background
 * - Subtle glow border
 * - Custom epoch-themed scrollbar
 */
const Sidebar = styled.div`
  width: 200px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
  z-index: 1;

  /* Glass morphism effect */
  background: ${({ theme }) => theme.colors.bgBase}dd;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);

  /* Glow border on left edge */
  border-left: 1px solid var(--epoch-primary, ${({ theme }) => theme.colors.gold})22;
  box-shadow:
    -20px 0 60px rgba(0, 0, 0, 0.3),
    inset 1px 0 0 rgba(255, 255, 255, 0.03);

  /* Custom scrollbar - epoch-themed */
  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--epoch-primary, ${({ theme }) => theme.colors.gold});
    border-radius: 2px;
    box-shadow: 0 0 4px var(--epoch-glow, ${({ theme }) => theme.colors.gold}66);
  }

  &::-webkit-scrollbar-thumb:hover {
    background: var(--epoch-secondary, ${({ theme }) => theme.colors.textBase});
  }

  /* Firefox scrollbar */
  scrollbar-width: thin;
  scrollbar-color: var(--epoch-primary, ${({ theme }) => theme.colors.gold}) transparent;
`;

/**
 * Section with gradient dividers for glass panel
 */
const Section = styled.div`
  &:not(:first-child) {
    position: relative;
    padding-top: 16px;

    &::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 1px;
      background: linear-gradient(
        90deg,
        transparent,
        var(--epoch-primary, ${({ theme }) => theme.colors.gold})44,
        transparent
      );
    }
  }
`;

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

const UploadArea = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 500px;
  padding: 24px;
`;

const UploadedFilesArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const UploadMoreRow = styled.div`
  opacity: 0.7;
  transition: opacity 0.2s ease;

  &:hover {
    opacity: 1;
  }

  /* Make the upload zone more compact */
  & > div {
    min-height: 80px;
    padding: 12px;
  }
`;

const FileListRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 200px;
  overflow-y: auto;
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

const MODES: { value: BaiaMode; label: string }[] = [
  { value: 'generate', label: 'Generate' },
  { value: 'draw', label: 'Draw' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'upload', label: 'Upload' },
];

function BaiaContent({ id }: BaiaProps) {
  const [state, actions] = useSigilGenerator();
  const { addSigil, getActivatedSigils } = useGrimoire();
  const [isBurning, setIsBurning] = useState(false);
  const [isActivated, setIsActivated] = useState(false);
  const [spawnedCubeId, setSpawnedCubeId] = useState<string | null>(null);

  // Drawing state
  const drawing = useDrawingState();
  const [suggestions, setSuggestions] = useState<IntentionSuggestion[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const analyzeTimerRef = useRef<NodeJS.Timeout | null>(null);

  // File upload state
  const fileProcessor = useFileProcessor();

  // Sigil audio - plays unique tone when sigil is generated
  const { state: audioState, actions: audioActions } = useSigilAudio(state.sigil);

  const colors = PALETTE_COLORS[state.palette];

  // Auto-play sigil audio when a new sigil is generated
  useEffect(() => {
    if (state.sigil && !state.isGenerating && !state.showAnimation) {
      // Small delay to let the visual animation settle
      const timer = setTimeout(() => {
        audioActions.play();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [state.sigil?.id, state.isGenerating, state.showAnimation]);

  // Analyze strokes when they change (debounced)
  useEffect(() => {
    if (state.mode !== 'draw' && state.mode !== 'hybrid') return;
    if (drawing.strokeCount === 0) {
      setSuggestions([]);
      return;
    }

    setIsAnalyzing(true);

    if (analyzeTimerRef.current) {
      clearTimeout(analyzeTimerRef.current);
    }

    analyzeTimerRef.current = setTimeout(() => {
      const normalized = normalizeStrokes(drawing.state.strokes);
      const analysis = analyzeSketch(normalized);
      setSuggestions(analysis.intentions);
      setIsAnalyzing(false);
    }, 300);

    return () => {
      if (analyzeTimerRef.current) {
        clearTimeout(analyzeTimerRef.current);
      }
    };
  }, [drawing.state.strokes, drawing.strokeCount, state.mode]);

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
    drawing.clear();
    setSuggestions([]);
    actions.clear();
  }, [actions, drawing]);

  const handleSuggestionSelect = useCallback((theme: string) => {
    const currentIntention = state.intention.trim();
    if (currentIntention) {
      // Append if not already included
      if (!currentIntention.toLowerCase().includes(theme.toLowerCase())) {
        actions.setIntention(`${currentIntention}, ${theme}`);
      }
    } else {
      // Set as new intention
      actions.setIntention(theme.charAt(0).toUpperCase() + theme.slice(1));
    }
  }, [state.intention, actions]);

  const handleEnhanceSketch = useCallback(() => {
    if (drawing.strokeCount === 0) return;

    const normalized = normalizeStrokes(drawing.state.strokes);
    const sketchGeometry = strokesToUserSketchGeometry(normalized);
    actions.generateFromSketch(sketchGeometry);
  }, [drawing.state.strokes, drawing.strokeCount, actions]);

  const handleModeChange = useCallback((newMode: BaiaMode) => {
    actions.setMode(newMode);
    // Clear drawing when switching away from draw mode
    if (newMode === 'generate') {
      drawing.clear();
      setSuggestions([]);
    }
    // Clear files when switching away from upload mode
    if (newMode !== 'upload') {
      fileProcessor.clearFiles();
    }
  }, [actions, drawing, fileProcessor]);

  const handleFileSelect = useCallback(() => {
    // File selection will auto-generate when file is processed
  }, []);

  const handleGenerateFromFile = useCallback(() => {
    const activeFile = fileProcessor.getActiveFile();
    if (activeFile && activeFile.analysis && !activeFile.isProcessing) {
      actions.generateFromFile(activeFile);
    }
  }, [fileProcessor, actions]);

  const rarityConfig = state.sigil ? RARITY_CONFIG[state.sigil.rarity] : null;
  const canActivate = state.sigil && !isBurning && !isActivated && !state.showAnimation;
  const showDrawCanvas = state.mode === 'draw' || (state.mode === 'hybrid' && !state.sigil);
  const showSigilCanvas = state.mode === 'generate' || (state.mode === 'hybrid' && state.sigil) || (state.mode === 'upload' && state.sigil);
  const showUploadArea = state.mode === 'upload' && !state.sigil;
  const activeFile = fileProcessor.getActiveFile();
  const canGenerateFromFile = activeFile && activeFile.analysis && !activeFile.isProcessing && !state.isGenerating;

  return (
    <Container>
      {/* Ambient particle layer - behind all UI */}
      <EpochParticles />

      <CanvasArea>
        <ModeBar>
          {MODES.map(({ value, label }) => (
            <ModeButton
              key={value}
              $active={state.mode === value}
              onClick={() => handleModeChange(value)}
            >
              {label}
            </ModeButton>
          ))}
        </ModeBar>

        {state.mode === 'generate' && (
          <IntentionBar>
            <IntentionInput
              type="text"
              placeholder="Enter your intention... (e.g., 'I am abundant and successful')"
              value={state.intention}
              onChange={(e) => actions.setIntention(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </IntentionBar>
        )}

        <CanvasWrapper>
          {showDrawCanvas && !isBurning && (
            <DrawCanvas
              state={drawing.state}
              onStart={drawing.startStroke}
              onMove={drawing.continueStroke}
              onEnd={drawing.endStroke}
              primaryColor={colors.primary}
              secondaryColor={colors.secondary}
            />
          )}

          {showUploadArea && !isBurning && (
            <UploadArea>
              {fileProcessor.state.files.length === 0 ? (
                <FileUpload
                  processor={fileProcessor}
                  onFileSelect={handleFileSelect}
                />
              ) : (
                <UploadedFilesArea>
                  {activeFile && (
                    <FilePreview
                      file={activeFile}
                      isActive
                      onRemove={() => fileProcessor.removeFile(activeFile.file.id)}
                    />
                  )}
                  <UploadMoreRow>
                    <FileUpload
                      processor={fileProcessor}
                      onFileSelect={handleFileSelect}
                    />
                  </UploadMoreRow>
                </UploadedFilesArea>
              )}
            </UploadArea>
          )}

          {showSigilCanvas && !isBurning && (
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

        {(state.mode === 'draw' || state.mode === 'hybrid') && drawing.strokeCount > 0 && (
          <IntentionSuggestions
            suggestions={suggestions}
            isAnalyzing={isAnalyzing}
            onSelect={handleSuggestionSelect}
            selectedIntention={state.intention}
          />
        )}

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
        {/* Epoch Indicator - shows current epoch name, day, mood */}
        <Section data-testid="epoch-indicator">
          <EpochIndicator mode="compact" />
        </Section>

        {/* Atmosphere Controls - epoch-based ambient audio */}
        <Section data-testid="atmosphere-controls">
          <AtmosphereControls mode="compact" />
        </Section>

        {/* Draw toolbar when in draw mode */}
        {state.mode === 'draw' && (
          <DrawToolbar
            tool={drawing.state.tool}
            showGrid={drawing.state.showGrid}
            snapToGrid={drawing.state.snapToGrid}
            canUndo={drawing.canUndo}
            strokeCount={drawing.strokeCount}
            onToolChange={drawing.setTool}
            onToggleGrid={drawing.toggleGrid}
            onToggleSnap={drawing.toggleSnap}
            onUndo={drawing.undo}
            onClear={drawing.clear}
            onEnhance={handleEnhanceSketch}
            canEnhance={drawing.strokeCount > 0 && !state.isGenerating}
          />
        )}

        {/* Style/Palette controls - always visible */}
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

        {/* Generate/Clear buttons - only in generate mode */}
        {state.mode === 'generate' && (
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
        )}

        {/* Hybrid mode buttons */}
        {state.mode === 'hybrid' && state.sigil && (
          <ButtonRow>
            <Button onClick={handleNewSigil} disabled={isBurning}>
              {isActivated ? 'New' : 'Reset'}
            </Button>
          </ButtonRow>
        )}

        {/* Upload mode buttons */}
        {state.mode === 'upload' && (
          <ButtonRow>
            {!state.sigil ? (
              <Button
                $primary
                $disabled={!canGenerateFromFile}
                onClick={handleGenerateFromFile}
                disabled={!canGenerateFromFile}
              >
                {activeFile?.isProcessing ? 'Analyzing...' : 'Generate'}
              </Button>
            ) : (
              <Button onClick={handleNewSigil} disabled={isBurning}>
                {isActivated ? 'New' : 'Reset'}
              </Button>
            )}
          </ButtonRow>
        )}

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

/**
 * Baia (Sigil Forge) - Main exported component
 * Wraps BaiaContent with EpochThemeProvider for epoch-based theming
 */
export function Baia({ id }: BaiaProps) {
  return (
    <EpochThemeProvider autoApply>
      <BaiaContent id={id} />
    </EpochThemeProvider>
  );
}
